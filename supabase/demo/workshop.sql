-- Optional rehearsal data for an empty, disposable PostgreSQL cluster only.
-- This file lives outside migrations. It must never be applied to an operational project.
begin;
do $$
begin
  if current_setting('sharekit.test_run', true) is distinct from 'empty access test'
    or exists (select from auth.users) or exists (select from sharekit.spaces)
  then raise exception 'A fresh isolated demo database is required'; end if;
end $$;

create role review_gateway nologin;
create schema review;
revoke all on schema review from public;
grant usage on schema review to review_gateway;

create table review.inventory(tag text primary key,daily boolean,training boolean,van boolean);
create function review.equip(w uuid,d date) returns void language plpgsql set search_path='' as $$
begin
  insert into booking.units(space_id,tag,daily,training,van)
    select w,tag,daily,training,van from review.inventory;
  insert into booking.slots(space_id,tag,period,state)
    values(w,'CAM-002',booking.period(w,d,10,12,false,clock_timestamp()),'maintenance');
end $$;
revoke all on function review.equip(uuid,date) from public;

-- Browser workspaces are isolated. Only an explicit two-member rehearsal adds a peer.
create table review.rooms (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  revision uuid not null default gen_random_uuid(),
  space_id uuid unique not null references sharekit.spaces,
  member_id uuid not null,
  admin_id uuid not null,
  actor_id uuid check (actor_id in (member_id, admin_id)),
  pickup date not null,
  peer_id uuid,
  notice text check (notice in ('reserved','cancelled')),
  expires_at timestamptz not null default now() + interval '1 day',
  foreign key (space_id, member_id) references sharekit.members,
  foreign key (space_id, peer_id) references sharekit.members,
  foreign key (space_id, admin_id) references sharekit.members
);
alter table review.rooms enable row level security;
create index on review.rooms (expires_at);

-- Each command takes the digest of the server-issued cookie and no workshop or person ID.
-- A revision belongs to one room. It changes after every successful write.
create or replace function review.step(key_hash text, expected uuid, action text, requested_hour int,
  batch jsonb default null, proof text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  room review.rooms;
  actor sharekit.members;
  borrower sharekit.members;
  day_after date := (now() at time zone 'America/New_York')::date + 1;
  discarded uuid;
  result jsonb;
  report jsonb;
  quick booking.slots;
  start_hour int;
  bookings jsonb;
  training jsonb;
begin
  if action = 'new' then
    -- Serialize cleanup, the capacity check and creation across first visits.
    perform pg_advisory_xact_lock(730019);
  else
    select * into room from review.rooms where digest = key_hash and expires_at > now() for update;
    if not found then return '{"error":"expired"}'; end if;
    if action <> 'read' and room.revision is distinct from expected then return '{"error":"stale"}'; end if;
  end if;

  if action in ('new','reset') then
    -- Reset only the locked browser's fictional room. Rebuild it atomically with
    -- the same defaults as a first visit, without extending the cookie lifetime.
    if action='reset' and exists(select from sharekit.members
      where space_id=room.space_id and auth_id is not null) then return '{"error":"denied"}'; end if;
    for discarded in delete from review.rooms
      where (action='new' and expires_at<=now())
         or (action='reset' and digest=key_hash and space_id=room.space_id)
      returning space_id loop
      delete from booking.slots where space_id=discarded;
      delete from booking.units where space_id=discarded;
      delete from sharekit.loan_history where space_id=discarded;
      delete from sharekit.staff_changes where space_id=discarded;
      delete from sharekit.members where space_id=discarded;
      delete from sharekit.spaces where id=discarded;
    end loop;
    if action='new' and (select count(*) from review.rooms) >= 512 then return '{"error":"full"}'; end if;
    if extract(isodow from day_after) = 7 then day_after := day_after + 1; end if;
    insert into sharekit.spaces default values returning id into room.space_id;
    perform review.equip(room.space_id,day_after);
    insert into sharekit.members(space_id, display_name, membership, contact)
      values (room.space_id, 'Ada Baker', 'active','ada.baker@example.org') returning id into room.member_id;
    insert into sharekit.members(space_id, display_name, membership, role, contact)
      values (room.space_id, 'Jordan Reyes', 'active', 'admin','jordan.reyes@example.org') returning id into room.admin_id;
    insert into review.rooms(digest, space_id, member_id, admin_id, pickup, expires_at)
      values (key_hash, room.space_id, room.member_id, room.admin_id, day_after,
        coalesce(room.expires_at,now()+interval '1 day')) returning * into room;
    return jsonb_build_object('revision',room.revision,'view','choose');
  end if;

  if action in ('member','admin') and room.actor_id is null then
    room.actor_id := case action when 'member' then room.member_id else room.admin_id end;
  elsif action='leave' then
    delete from booking.viewers where space_id=room.space_id;
    room.actor_id := null;
  elsif action not in ('read','reserve','cancel','preview','import','directory') or action is null then
    return '{"error":"denied"}';
  end if;

  select * into borrower from sharekit.members
    where space_id = room.space_id and id = room.member_id;
  if room.actor_id is not null then
    select * into actor from sharekit.members
      where space_id = room.space_id and id = room.actor_id and membership = 'active'
        and auth_id is null
        and role = case when room.actor_id = room.member_id then 'member' else 'admin' end;
    if not found then return '{"error":"denied"}'; end if;
  end if;

  -- The original quick camera shortcut uses exactly the same physical schedule.
  select * into quick from booking.slots s where space_id=room.space_id and tag='CAM-001'
    and owner_id=room.member_id and state='reserved' and upper(period)>clock_timestamp()
    and (lower(period) at time zone 'America/New_York')::date=room.pickup
    and upper(period)-lower(period)=interval '2 hours'
    and extract(hour from lower(period) at time zone 'America/New_York') in (12,14,16)
    order by lower(period) limit 1;
  start_hour:=extract(hour from lower(quick.period) at time zone 'America/New_York')::int;
  if action in ('reserve','cancel') then
    if actor.role is distinct from 'member' then return '{"error":"denied"}'; end if;
    if action = 'reserve' and start_hour is null and requested_hour in (12,14,16) then
      result:=booking.write(room.space_id,actor.id,jsonb_build_object('op','reserve','key',expected,
        'tag','CAM-001','date',room.pickup,'start',requested_hour,'end',requested_hour+2));
      if result->>'error' in ('conflict','limit','hold','awaiting_return') then return result; end if;
      if result ? 'error' then return '{"error":"stale"}'; end if;
      start_hour := requested_hour;
      quick.id:=(result->>'id')::uuid;
      quick.version:=(result->>'version')::int;
      room.notice := 'reserved';
    elsif action = 'cancel' and start_hour is not null then
      if proof is distinct from (quick.id::text||'/'||quick.version::text) then return '{"error":"stale"}'; end if;
      result:=booking.write(room.space_id,actor.id,jsonb_build_object('op','cancel','key',expected,
        'tag','CAM-001','id',quick.id,'version',quick.version));
      if result ? 'error' then return '{"error":"stale"}'; end if;
      start_hour := null;
      room.notice := 'cancelled';
    else
      return '{"error":"denied"}';
    end if;
  end if;

  if action in ('preview','import') then
    if actor.role is distinct from 'admin' or (action='import') <> (proof is not null)
      or (action='import' and batch is null) then return '{"error":"denied"}'; end if;
    if batch is not null then
      report := sharekit.roster(room.space_id,actor.id,batch,proof);
      if report ? 'stale' then return '{"error":"stale"}'; end if;
    end if;
  end if;

  if action='directory' and actor.role is distinct from 'admin' then
    return '{"error":"denied"}';
  end if;
  if action not in ('read','preview','directory') and (action<>'import' or report ? 'added') then
    update review.rooms set actor_id = room.actor_id, pickup=room.pickup,
      notice = room.notice, revision = gen_random_uuid()
    where digest = key_hash returning * into room;
  end if;

  result := jsonb_build_object('revision',room.revision,'view',coalesce(actor.role,'choose'));
  if room.actor_id is null then return result; end if;
  training:=booking.request_list(room.space_id,actor.id,actor.role='admin');
  result:=result||jsonb_build_object('requests',jsonb_array_length(training));
  if actor.role='member' then
    result:=result||jsonb_build_object('renewals',(select count(*) from
      jsonb_array_elements(booking.qualifications(room.space_id,actor.id)) q
      where q->>'soon'='true' or q->>'state' in ('expired','changed')));
  end if;
  bookings:=booking.entries(room.space_id,actor.id,actor.role='admin',clock_timestamp());
  result := result || jsonb_build_object('name',actor.display_name,'date',room.pickup,
    'hour',start_hour,'bookings',(select coalesce(jsonb_agg(e),'[]') from jsonb_array_elements(bookings) e where e->>'state'<>'maintenance'));
  if actor.role = 'member' then
    result := result || jsonb_build_object('notice',case when start_hour is not null then 'reserved' when room.notice='cancelled' then 'cancelled' end,
      'quickTimes',(select coalesce(jsonb_agg(h order by h),'[]'::jsonb)
        from unnest(array[12,14,16]) h
        cross join lateral (select booking.period(room.space_id,room.pickup,h,h+2,false,clock_timestamp()) as span) candidate
        where candidate.span is not null and booking.used(room.space_id,actor.id,clock_timestamp())<3
        and exists(select from booking.units u where space_id=room.space_id and tag='CAM-001'
          and booking.restriction(u,actor.id,upper(candidate.span)) is null)
        and not exists(select from booking.slots where space_id=room.space_id and tag='CAM-001'
          and state in ('reserved','out','maintenance') and protected && candidate.span)),
      'quickToken',case when start_hour is not null then quick.id::text||'/'||quick.version::text end);
  elsif start_hour is not null then
    result := result || jsonb_build_object('borrower',borrower.display_name);
  end if;
  if actor.role='admin' then
    result := result || jsonb_build_object('agenda',jsonb_build_object(
      'today',(now() at time zone 'America/New_York')::date,
      'days',booking.calendar(room.space_id,now())->'days','training',training),
      'pending',(select count(*) from sharekit.members
      where space_id=room.space_id and membership='pending'));
    if report is not null then result := result || jsonb_build_object('roster',report); end if;
    -- Only an explicit directory request returns the fictional profiles. Never return auth
    -- identifiers, session keys or a history.
    if action='directory' then
      result := result || jsonb_build_object('people',(
        select jsonb_agg(jsonb_build_object(
          'id',m.id,'name',m.display_name,'email',m.contact,'role',m.role,'status',m.membership,
          'booked',exists(select from booking.slots s where s.space_id=room.space_id and s.owner_id=m.id
            and s.state='reserved' and upper(s.period)>clock_timestamp())
        ) order by (m.membership='active') desc,lower(m.display_name),m.id)
        from sharekit.members m where m.space_id=room.space_id and m.auth_id is null
      ));
    end if;
  end if;
  return result;
end $$;

revoke all on function review.step(text,uuid,text,int,jsonb,text) from public;
create function review.book(key_hash text,expected uuid,p jsonb,peer boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare room review.rooms; who uuid;
begin
  select * into room from review.rooms where digest=key_hash and expires_at>clock_timestamp() for update;
  if not found or room.revision is distinct from expected then return '{"error":"stale_session"}'; end if;
  if not exists(select from sharekit.members where space_id=room.space_id and id=room.actor_id and auth_id is null
    and membership='active' and role=case when room.actor_id=room.member_id then 'member' else 'admin' end)
    then return '{"error":"denied"}'; end if;
  who:=room.actor_id;
  if peer then
    if who<>room.member_id then return '{"error":"denied"}'; end if;
    if room.peer_id is null then
      insert into sharekit.members(space_id,display_name,membership,contact)
        values(room.space_id,'Sam Ellis','active','sam.ellis@example.org') returning id into room.peer_id;
      update review.rooms set peer_id=room.peer_id where digest=key_hash;
    end if;
    who:=room.peer_id;
  end if;
  return booking.service(room.space_id,who,p);
end $$;
revoke all on function review.book(text,uuid,jsonb,boolean) from public;
grant execute on function review.book(text,uuid,jsonb,boolean) to review_gateway;
grant execute on function review.step(text,uuid,text,int,jsonb,text) to review_gateway;

-- A catalogue may see busy times in this browser's workshop, never a borrower,
-- reservation key, contact detail, or another browser's room.
create function review.catalogue(key_hash text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'pickup', r.pickup, 'days', booking.calendar(r.space_id, now())->'days',
    'role', case when r.actor_id=r.admin_id then 'admin'
                 when r.actor_id=r.member_id then 'member' else 'choose' end,
    'units', (select jsonb_object_agg(u.tag, jsonb_build_object(
      'held', u.held, 'awaiting', booking.unreturned(u.space_id,u.tag), 'busy', coalesce((
        select jsonb_agg(booking.window_info(s.protected) || jsonb_build_object('state',s.state))
        from booking.slots s where s.space_id=u.space_id and s.tag=u.tag
          and s.state in ('reserved','out','maintenance') and upper(s.protected)>now()
      ),'[]'))) from booking.units u where u.space_id=r.space_id and not u.retired))
  from review.rooms r where r.digest=key_hash and r.expires_at>now()
$$;
revoke all on function review.catalogue(text) from public;
grant execute on function review.catalogue(text) to review_gateway;
commit;
