-- Test harness only, after permissions.sql rolls back all its fixtures.
-- Refuse a populated workshop or a database without the disposable sentinel.
begin;
do $$
begin
  if current_setting('sharekit.test_run', true) is distinct from 'empty access test'
    or exists (select from sharekit.spaces) or exists (select from auth.users)
  then raise exception 'Requires the empty disposable access test database'; end if;
end $$;
-- Only this empty sentinel cluster can reach here. Keep the host's btree_gist extension.
drop function if exists public.workshop_booking(jsonb);
drop schema if exists booking cascade;
drop function if exists public.import_members(jsonb,text), sharekit.roster(uuid,uuid,jsonb,text);
drop function public.my_account(), public.desk_loans(), public.set_staff_access(uuid, boolean);
drop policy own_profile on sharekit.members;
drop policy own_history on sharekit.loan_history;
drop function sharekit.set_staff_access(uuid, boolean), sharekit.desk_loans(),
  sharekit.can_reserve(), sharekit.detach_history(timestamptz);
drop function sharekit.actor();
drop table sharekit.loan_history, sharekit.staff_changes, sharekit.members, sharekit.spaces;
drop schema sharekit;
commit;
