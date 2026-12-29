-- SK-018. The transaction replaces the previous slot and its reminder together.
begin;
create table booking.reminders (
  slot_id uuid primary key references booking.slots on delete cascade,
  version int not null,
  kind text not null check(kind in ('pickup','return')),
  remind_at timestamptz not null
);
alter table booking.reminders enable row level security;
create function booking.reschedule_notice() returns trigger language plpgsql set search_path='' as $$
begin
  delete from booking.reminders where slot_id=new.id;
  if new.state in ('reserved','out') then
    insert into booking.reminders values(new.id,new.version,
      case when new.state='out' then 'return' else 'pickup' end,
      case when new.state='out' then upper(new.period) else lower(new.period) end - interval '30 minutes');
  end if;
  return new;
end $$;
create trigger update_notice after insert or update of state, period, version on booking.slots
  for each row execute function booking.reschedule_notice();
insert into booking.reminders
  select id,version,case when state='out' then 'return' else 'pickup' end,
    case when state='out' then upper(period) else lower(period) end - interval '30 minutes'
    from booking.slots where state='out' or (state='reserved' and upper(period)>now());

create function booking.change_visit(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare s booking.slots; desired tstzrange; reason text; moving boolean:=p->>'op'='move';
begin
  if not booking.shape(p,case when moving then '{op,key,tag,id,version,date,start,end}'::text[]
         else '{op,key,tag,id,version}'::text[] end)
    or jsonb_typeof(p->'version')<>'number' or p->>'version' !~ '^[1-9][0-9]*$'
    then return '{"error":"invalid"}'; end if;
  select * into s from booking.slots where space_id=u.space_id and tag=u.tag and owner_id=actor
    and id=(p->>'id')::uuid and state='reserved' and version=(p->>'version')::int for update;
  if not found then return '{"error":"stale"}'; end if;
  t:=clock_timestamp();
  if lower(s.period)<=t then return '{"error":"started"}'; end if;
  if moving then
    if s.weekend then return '{"error":"invalid"}'; end if;
    desired:=booking.requested(u.space_id,p,u.daily,t);
    if desired is null or desired=s.period then return '{"error":"invalid"}'; end if;
    reason:=booking.restriction(u,actor,upper(desired));
    if reason is not null then return jsonb_build_object('error',reason); end if;
    if booking.used(u.space_id,actor,t)>3 then return '{"error":"limit"}'; end if;
    update booking.slots set period=desired,version=version+1 where id=s.id;
  else
    update booking.slots set state='cancelled',version=version+1 where id=s.id;
  end if;
  return jsonb_build_object('id',s.id,'version',s.version+1);
exception when exclusion_violation then return '{"error":"conflict"}';
end $$;
create or replace function booking.dispatch(u booking.units, actor uuid,p jsonb,t timestamptz)
returns jsonb language sql volatile set search_path='' as $$
  select case when p->>'op' in ('train','untrain','verify','withdraw') then booking.qualify(u,actor,p,t)
    when p->>'op'='check' then booking.pickup_check(u,actor,p,t)
    when p->>'op' in ('move','cancel') then booking.change_visit(u,actor,p,t)
    else booking.schedule(u,actor,p,t) end
$$;
revoke all on all functions in schema booking from public, anon, authenticated;
commit;
