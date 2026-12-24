-- SK-012 / REQ-018. Run only in the empty stand-in cluster, before demo setup.
begin;
set local plpgsql.check_asserts = on;
insert into sharekit.spaces(id) values (md5('roster a')::uuid), (md5('roster b')::uuid);
insert into auth.users(id,email_confirmed_at)
  select md5(n)::uuid,now() from unnest(array['clerk','reader','other']) n;
insert into sharekit.members(space_id,auth_id,display_name,contact,role,membership)
  values (md5('roster a')::uuid,md5('clerk')::uuid,'Desk','desk@example.org','staff','active'),
         (md5('roster a')::uuid,md5('reader')::uuid,'Ada Baker','ada@example.org','member','active'),
         (md5('roster b')::uuid,md5('other')::uuid,'Other','sky@example.org','admin','active');
set local role authenticated;
do $$
declare
  sample jsonb := '[["Sky Reed","SKY@example.org"],["Ada Baker","ada@example.org"]]';
  bad jsonb;
  preview jsonb;
  result jsonb;
begin
  perform set_config('request.jwt.claim.sub',md5('reader')::uuid::text,true);
  begin
    perform public.import_members(sample,null);
    raise exception 'Member could preview the roster';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',md5('clerk')::uuid::text,true);
  for bad in select value from jsonb_array_elements('[
    [["A","a@example.org"],["B"," A@EXAMPLE.ORG "]],
    [["Sky Reed","sky@example.org"],["Another name","ada@example.org"]],
    [["A","a@example.org","staff"]], [{"role":"admin"}],
    [["","a@example.org"]], [["A","bad"]], [[false,"a@example.org"]], [["A","a@.org"]]
  ]') loop
    result := public.import_members(bad,'forged');
    assert jsonb_array_length(result->'errors') > 0 and not result ? 'token';
    assert result::text not like '%@%';
  end loop;
  preview := public.import_members(sample,null);
  assert preview->>'ready' = '1' and preview->>'unchanged' = '1' and preview ? 'token';
  assert public.import_members('[["Changed","sky@example.org"]]',preview->>'token') ? 'stale';
  perform set_config('sharekit.preview',preview->>'token',true);
end $$;
reset role;
do $$ begin
  assert (select count(*)=3 from sharekit.members);
  assert not has_function_privilege('anon','public.import_members(jsonb,text)','EXECUTE');
  assert not has_function_privilege('authenticated','sharekit.roster(uuid,uuid,jsonb,text)','EXECUTE');
end $$;
update sharekit.members set role='member' where contact='desk@example.org';
set local role authenticated;
do $$ begin
  begin
    perform public.import_members('[["Sky Reed","SKY@example.org"],["Ada Baker","ada@example.org"]]',current_setting('sharekit.preview'));
    raise exception 'Revoked staff could import';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update sharekit.members set role='staff' where contact='desk@example.org';
set local role authenticated;
do $$
declare
  sample jsonb := '[["Sky Reed","SKY@example.org"],["Ada Baker","ada@example.org"]]';
  result jsonb;
begin
  result := public.import_members(sample,current_setting('sharekit.preview'));
  assert result->>'added'='1';
  assert public.import_members(sample,current_setting('sharekit.preview')) ? 'stale';
  result := public.import_members(sample,null);
  assert result->>'unchanged'='2' and result->>'ready'='0';
  assert public.import_members(sample,result->>'token')->>'added'='0';
end $$;
reset role;
do $$ begin
  assert (select count(*)=4 from sharekit.members);
  assert exists (select from sharekit.members where contact='sky@example.org'
    and display_name='Sky Reed' and membership='pending' and role='member' and auth_id is null
    and space_id=md5('roster a')::uuid);
  assert (select count(*)=3 from auth.users);
  assert exists (select from sharekit.members where contact='ada@example.org' and membership='active');
end $$;
rollback;
