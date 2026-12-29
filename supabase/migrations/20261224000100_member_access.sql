-- SK-009 / REQ-001, REQ-019. Supabase owns auth.users and verifies the session.
-- Keep sharekit outside the exposed API schemas. Only the small public RPCs are web entry points.
begin;
create schema sharekit;
revoke all on schema sharekit from public, anon, authenticated;
grant usage on schema sharekit to authenticated;

create table sharekit.spaces (
  id uuid primary key default gen_random_uuid()
);

-- One linked identity belongs to one workshop. An imported row may be unlinked.
-- Only trusted provisioning assigns an identity, activates membership or creates an admin.
create table sharekit.members (
  space_id uuid not null references sharekit.spaces,
  id uuid not null default gen_random_uuid(),
  auth_id uuid unique references auth.users(id),
  display_name text not null,
  contact text,
  membership text not null default 'pending' check (membership in ('pending', 'active', 'disabled')),
  role text not null default 'member' check (role in ('member', 'staff', 'admin')),
  primary key (space_id, id)
);

create table sharekit.staff_changes (
  id bigint generated always as identity primary key,
  space_id uuid not null,
  actor_id uuid not null,
  target_id uuid not null,
  enabled boolean not null,
  changed_at timestamptz not null default clock_timestamp(),
  foreign key (space_id, actor_id) references sharekit.members,
  foreign key (space_id, target_id) references sharekit.members,
  check (actor_id <> target_id)
);

-- Minimal checkout facts for history and reporting. Keep personal details on the profile only.
create table sharekit.loan_history (
  space_id uuid not null references sharekit.spaces,
  id uuid not null default gen_random_uuid(),
  borrower_id uuid,
  tag text not null,
  checked_out_at timestamptz not null,
  returned_at timestamptz check (returned_at >= checked_out_at),
  follow_up_open boolean not null default false,
  primary key (space_id, id),
  foreign key (space_id, borrower_id) references sharekit.members,
  check (borrower_id is not null or (returned_at is not null and not follow_up_open))
);
create index on sharekit.loan_history (space_id, borrower_id, checked_out_at);

alter table sharekit.spaces enable row level security;
alter table sharekit.members enable row level security;
alter table sharekit.staff_changes enable row level security;
alter table sharekit.loan_history enable row level security;
revoke all on all tables in schema sharekit from public, anon, authenticated;
grant select on sharekit.members, sharekit.loan_history to authenticated;

-- Resolve from the provider's identity, never a caller's email, space, role or metadata.
-- This narrowly scoped helper needs access to Auth and must not recurse into member policies.
create function sharekit.actor()
returns setof sharekit.members language sql stable security definer set search_path = '' as $$
  select m.*
  from sharekit.members m join auth.users u on u.id = m.auth_id
  where m.auth_id = auth.uid() and m.membership = 'active'
    and u.email_confirmed_at is not null and u.is_anonymous is false
    and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
$$;

create policy own_profile on sharekit.members for select to authenticated
  using ((space_id, id) in (select a.space_id, a.id from sharekit.actor() a));
create policy own_history on sharekit.loan_history for select to authenticated
  using ((space_id, borrower_id) in (select a.space_id, a.id from sharekit.actor() a));

-- Membership prerequisite only. Booking commands must also check the equipment and loan limits.
create function sharekit.can_reserve()
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select from sharekit.actor())
$$;

create function public.my_account()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'name', m.display_name, 'contact', m.contact, 'role', m.role,
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tag', h.tag, 'out', h.checked_out_at, 'returned', h.returned_at
      ) order by h.checked_out_at desc, h.id)
      from sharekit.loan_history h where h.space_id = m.space_id and h.borrower_id = m.id
    ), '[]'::jsonb)
  )
  from sharekit.members m
$$;

-- Only the actionable desk queue crosses the owner boundary. No profile or contact data.
create function sharekit.desk_loans()
returns table (loan_id uuid, tag text, follow_up_open boolean)
language plpgsql stable security definer set search_path = '' as $$
declare who sharekit.members;
begin
  select * into who from sharekit.actor();
  if who.role is null or who.role not in ('staff', 'admin') then
    raise insufficient_privilege using message = 'Desk access required';
  end if;
  return query
    select h.id, h.tag, h.follow_up_open from sharekit.loan_history h
    where h.space_id = who.space_id and (h.returned_at is null or h.follow_up_open);
end $$;

create function public.desk_loans()
returns table (loan_id uuid, tag text, follow_up_open boolean)
language sql stable security invoker set search_path = '' as $$
  select * from sharekit.desk_loans()
$$;

-- An admin can switch active members between desk and ordinary access only.
-- Changes and attribution commit together. An existing session needs no refresh.
create function sharekit.set_staff_access(target uuid, enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare who sharekit.members;
begin
  select * into who from sharekit.actor();
  if who.role is distinct from 'admin' or target = who.id or enabled is null then
    raise insufficient_privilege using message = 'Access change denied';
  end if;
  update sharekit.members m set role = case when enabled then 'staff' else 'member' end
  where m.space_id = who.space_id and m.id = target and m.membership = 'active'
    and m.auth_id is not null and m.role = case when enabled then 'member' else 'staff' end;
  if not found then
    raise insufficient_privilege using message = 'Access change denied';
  end if;
  insert into sharekit.staff_changes(space_id, actor_id, target_id, enabled)
  values (who.space_id, who.id, target, enabled);
end $$;

create function public.set_staff_access(target uuid, enabled boolean)
returns void language sql security invoker set search_path = '' as $$
  select sharekit.set_staff_access(target, enabled)
$$;

-- Maintenance only. The operator supplies the approved cutoff after reconciling reports.
-- Preserve the same checkout facts and dates. Never detach open loans or follow-ups.
create function sharekit.detach_history(cutoff timestamptz)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare detached bigint;
begin
  if cutoff is null or cutoff > now() then
    raise invalid_parameter_value using message = 'A past cutoff is required';
  end if;
  update sharekit.loan_history set borrower_id = null
  where returned_at < cutoff and not follow_up_open and borrower_id is not null;
  get diagnostics detached = row_count;
  return detached;
end $$;

revoke execute on all functions in schema sharekit from public, anon, authenticated;
revoke execute on function public.my_account(), public.desk_loans(),
  public.set_staff_access(uuid, boolean) from public, anon, authenticated;
grant execute on function sharekit.actor(), sharekit.can_reserve(), sharekit.desk_loans(),
  sharekit.set_staff_access(uuid, boolean), public.my_account(), public.desk_loans(),
  public.set_staff_access(uuid, boolean) to authenticated;
commit;
