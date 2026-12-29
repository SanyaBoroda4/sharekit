begin;
do $$
declare w uuid; a uuid; b uuid; d text; p jsonb; q jsonb; r jsonb; k uuid:=gen_random_uuid();
begin
  insert into sharekit.spaces default values returning id into w;
  insert into auth.users(id,email_confirmed_at) values(gen_random_uuid(),now()) returning id into a;
  insert into auth.users(id,email_confirmed_at) values(gen_random_uuid(),now()) returning id into b;
  insert into sharekit.members(space_id,id,auth_id,display_name,membership)
    values(w,a,a,'Person one','active'),(w,b,b,'Person two','active');
  insert into booking.units(space_id,tag) values(w,'A'),(w,'B');
  d:=booking.calendar(w,now())->'days'->1->>'date';
  p:=jsonb_build_object('op','view','client',k,'tag','A','date',d,'start',10,'end',12);
  q:=p||jsonb_build_object('client',gen_random_uuid(),'start',11,'end',13);
  assert public.workshop_booking(p)->>'error'='denied';
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert public.workshop_booking(p)->>'looking'='false';
  assert public.workshop_booking(q)->>'looking'='false';
  perform set_config('request.jwt.claim.sub',b::text,true);
  q:=q||jsonb_build_object('client',gen_random_uuid());
  assert public.workshop_booking(q||'{"tag":"B"}')->>'looking'='false';
  assert public.workshop_booking(q||'{"start":13,"end":14}')->>'looking'='false';
  r:=public.workshop_booking(q);
  assert r->>'looking'='true';
  assert position(a::text in r::text)=0 and position('Person one' in r::text)=0;
  assert r->'busy'='[]'::jsonb;
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert public.workshop_booking(p)->>'looking'='true';
  update booking.viewers set expires_at=now()-interval '1 second' where member_id=b;
  assert public.workshop_booking(p)->>'looking'='false';
  assert public.workshop_booking((p-'client')||jsonb_build_object('op','reserve','key',gen_random_uuid())) ? 'id';
  perform set_config('request.jwt.claim.sub',b::text,true);
  r:=public.workshop_booking(q);
  assert r->>'looking'='false' and r->'busy'->0->>'state'='reserved';
  assert r->'entries'='[]' and position(a::text in r::text)=0;
  assert public.workshop_booking((q-'client')||jsonb_build_object('op','reserve','key',gen_random_uuid())) = '{"error":"conflict"}'::jsonb;
  assert public.workshop_booking(q||jsonb_build_object('member',a))->>'error'='invalid';
end $$;
select set_config('request.jwt.claim.sub','',true);
set local role authenticated;
do $$ begin
  assert public.workshop_booking('{}')->>'error'='denied';
  begin
    perform 1 from booking.slots;
    raise exception 'unexpected table access';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
