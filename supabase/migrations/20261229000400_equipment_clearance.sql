-- SK-016 / REQ-008, REQ-009. No scan or licence number.
begin;
create table booking.clearance(
  space_id uuid, tag text, member_id uuid,
  kind text check(kind in ('training','licence')),
  granted boolean not null,
  checked_by uuid not null,
  checked_at timestamptz not null,
  valid_through date,
  primary key(space_id,tag,member_id,kind),
  foreign key(space_id,tag) references booking.units on delete cascade,
  foreign key(space_id,member_id) references sharekit.members,
  foreign key(space_id,checked_by) references sharekit.members,
  check ((kind='licence' and granted)=(valid_through is not null))
);
alter table booking.clearance enable row level security;

create or replace function booking.restriction(u booking.units, who uuid, due timestamptz)
returns text language sql stable set search_path='' as $$
  select case when u.retired then 'missing' when u.held then 'hold'
    when not exists(select from sharekit.members where space_id=u.space_id and id=who and membership='active')
      then 'inactive'
    when u.training and not exists(select from booking.clearance
      where space_id=u.space_id and tag=u.tag and member_id=who and kind='training' and granted)
      then 'training'
    when u.van and not exists(select from booking.clearance
      where space_id=u.space_id and tag=u.tag and member_id=who and kind='licence' and granted
        and valid_through >= (due at time zone 'America/New_York')::date)
      then 'licence' end
$$;

-- This is a fresh desk check, never a transferable authorisation to release keys.
create function booking.pickup_check(u booking.units, actor uuid, p jsonb, t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare s booking.slots; reason text;
begin
  if not booking.staff(u.space_id,actor) then return '{"error":"denied"}'; end if;
  if not booking.shape(p,'{op,tag,key,id,member,matched}') then return '{"error":"invalid"}'; end if;
  select * into s from booking.slots where id=(p->>'id')::uuid and space_id=u.space_id
    and tag=u.tag and owner_id=(p->>'member')::uuid and state='reserved' for update;
  if not found or upper(s.period)<=t then return '{"error":"stale"}'; end if;
  if u.van and p->'matched' is distinct from 'true'::jsonb then return '{"error":"identity"}'; end if;
  reason:=booking.restriction(u,s.owner_id,upper(s.period));
  if reason is not null then return jsonb_build_object('error',reason); end if;
  return '{"eligible":true}';
end $$;

create function booking.qualify(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare op text:=p->>'op'; target uuid:=(p->>'member')::uuid; expiry date;
begin
  if not booking.staff(u.space_id,actor) or target=actor or not exists(
    select from sharekit.members where space_id=u.space_id and id=target and membership='active'
  ) then return '{"error":"denied"}'; end if;
  if op='verify' and u.van and booking.shape(p,'{op,key,tag,member,through}')
    and p->>'through' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    expiry:=(p->>'through')::date;
  elsif not (booking.shape(p,'{op,key,tag,member}') and
    ((op in ('train','untrain') and u.training) or (op='withdraw' and u.van))) then
    return '{"error":"invalid"}';
  end if;
  insert into booking.clearance(space_id,tag,member_id,kind,granted,checked_by,checked_at,valid_through)
    values (u.space_id,u.tag,target,case when op in ('train','untrain') then 'training' else 'licence' end,
      op in ('train','verify'),actor,t,expiry)
    on conflict(space_id,tag,member_id,kind) do update set
      granted=excluded.granted,checked_by=actor,checked_at=t,valid_through=expiry;
  return '{"ok":true}';
end $$;

create or replace function booking.dispatch(u booking.units, actor uuid,p jsonb,t timestamptz)
returns jsonb language sql volatile set search_path='' as $$
  select case when p->>'op' in ('train','untrain','verify','withdraw') then booking.qualify(u,actor,p,t)
    when p->>'op'='check' then booking.pickup_check(u,actor,p,t)
    else booking.schedule(u,actor,p,t) end
$$;
revoke all on all functions in schema booking from public, anon, authenticated;
commit;
