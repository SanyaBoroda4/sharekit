-- Against an isolated test database only. No service key, passwords or real contacts.
begin;
set local plpgsql.check_asserts = on;
create function pg_temp.id(n integer) returns uuid language sql immutable as $$
  select lpad(n::text, 32, '0')::uuid
$$;
insert into auth.users(id, email_confirmed_at, is_anonymous, banned_until)
select pg_temp.id(n), case when n <> 6 then now() end, n = 7,
       case when n = 8 then now() + interval '1 day' end
from generate_series(1, 10) n;
insert into sharekit.spaces(id) values (pg_temp.id(101)), (pg_temp.id(102));
insert into sharekit.members(space_id, id, auth_id, display_name, contact, membership, role)
select pg_temp.id(case when n = 9 then 102 else 101 end), pg_temp.id(n + 10), pg_temp.id(n),
       'Test member ' || n, 'fictional contact ' || n,
       case n when 4 then 'pending' when 5 then 'disabled' else 'active' end,
       case n when 3 then 'admin' when 9 then 'staff' else 'member' end
from generate_series(1, 9) n;

-- A closed case, an open loan, an outstanding follow-up, a recent return and a second space.
insert into sharekit.loan_history(space_id, borrower_id, tag, checked_out_at, returned_at, follow_up_open)
values
  (pg_temp.id(101), pg_temp.id(11), 'CAM-001', '2020-01-02Z', '2020-01-03Z', false),
  (pg_temp.id(101), pg_temp.id(11), 'CAM-002', '2020-01-03Z', null, false),
  (pg_temp.id(101), pg_temp.id(12), 'CAM-003', '2020-01-03Z', '2020-01-05Z', true),
  (pg_temp.id(101), pg_temp.id(12), 'CAM-004', '2024-01-02Z', '2024-01-03Z', false),
  (pg_temp.id(102), pg_temp.id(19), 'CAM-005', '2020-01-02Z', null, false);
do $$
begin
  begin
    insert into sharekit.loan_history(space_id, borrower_id, tag, checked_out_at)
    values (pg_temp.id(101), pg_temp.id(19), 'CAM-006', now());
    raise exception 'Cross-workshop borrower accepted';
  exception when foreign_key_violation then null; end;
end $$;

set local role anon;
do $$
begin
  begin
    perform public.my_account();
    raise exception 'Anonymous account access';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
do $$
declare n int;
begin
  -- Missing identity, pending, disabled, unconfirmed, anonymous Auth, banned and unlinked.
  assert public.my_account() is null;
  foreach n in array array[4,5,6,7,8,10] loop
    perform set_config('request.jwt.claim.sub', pg_temp.id(n)::text, true);
    assert public.my_account() is null, 'Inactive or unlinked account';
    assert not exists(select from sharekit.members);
    assert not exists(select from sharekit.loan_history);
    assert not sharekit.can_reserve();
  end loop;
  perform set_config('request.jwt.claim.sub', pg_temp.id(1)::text, true);
  assert sharekit.can_reserve();
  assert (select count(*) = 1 from sharekit.members);
  assert (public.my_account()->>'contact') = 'fictional contact 1';
  assert jsonb_array_length(public.my_account()->'history') = 2;
  assert not exists(select from sharekit.loan_history where borrower_id <> pg_temp.id(11));
  begin
    update sharekit.members set role = 'admin' where id = pg_temp.id(11);
    raise exception 'Self-promotion accepted';
  exception when insufficient_privilege then null; end;
  begin
    delete from sharekit.loan_history where borrower_id = pg_temp.id(12);
    raise exception 'Member could remove history';
  exception when insufficient_privilege then null; end;
  begin
    perform sharekit.detach_history('2023-01-01Z');
    raise exception 'Member could run retention';
  exception when insufficient_privilege then null; end;
  begin
    perform public.set_staff_access(pg_temp.id(11), true);
    raise exception 'Member granted access';
  exception when insufficient_privilege then null; end;
  begin
    perform public.desk_loans();
    raise exception 'Member reached desk';
  exception when insufficient_privilege then null; end;
end $$;

-- Leave the same volunteer signed in while the admin changes the stored permission.
do $$
begin
  perform set_config('request.jwt.claim.sub', pg_temp.id(3)::text, true);
  begin
    perform public.set_staff_access(pg_temp.id(19), false);
    raise exception 'Admin changed another workshop';
  exception when insufficient_privilege then null; end;
  perform public.set_staff_access(pg_temp.id(12), true);
  perform set_config('request.jwt.claim.sub', pg_temp.id(2)::text, true);
  assert (select count(*) = 2 from public.desk_loans());
  assert not exists(select from public.desk_loans() where tag = 'CAM-005');
  assert (select count(*) = 1 from sharekit.members);
  assert (public.my_account()->>'role') = 'staff';
  begin
    perform public.set_staff_access(pg_temp.id(11), true);
    raise exception 'Staff granted access';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub', pg_temp.id(3)::text, true);
  perform public.set_staff_access(pg_temp.id(12), false);
  perform set_config('request.jwt.claim.sub', pg_temp.id(2)::text, true);
  begin
    perform public.desk_loans();
    raise exception 'Revoked session retained desk access';
  exception when insufficient_privilege then null; end;
  assert (public.my_account()->>'role') = 'member';
  assert (public.my_account()->>'contact') = 'fictional contact 2';
  assert sharekit.can_reserve();
end $$;

reset role;
do $$
declare before_counts jsonb;
begin
  assert (select count(*) = 2 from sharekit.staff_changes
          where actor_id = pg_temp.id(13) and target_id = pg_temp.id(12) and changed_at is not null);
  select jsonb_agg(t) into before_counts from (
    select space_id, date_trunc('month', checked_out_at), count(*) from sharekit.loan_history
    group by 1,2 order by 1,2
  ) t;
  assert sharekit.detach_history('2023-01-01Z') = 1;
  assert sharekit.detach_history('2023-01-01Z') = 0;
  assert (select borrower_id is null from sharekit.loan_history where tag = 'CAM-001');
  assert (select count(*) = 4 from sharekit.loan_history where borrower_id is not null);
  assert before_counts = (select jsonb_agg(t) from (
    select space_id, date_trunc('month', checked_out_at), count(*) from sharekit.loan_history
    group by 1,2 order by 1,2
  ) t);
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', pg_temp.id(1)::text, true);
do $$
begin
  assert jsonb_array_length(public.my_account()->'history') = 1;
  assert public.my_account()->'history'->0->>'tag' = 'CAM-002';
end $$;
rollback;
