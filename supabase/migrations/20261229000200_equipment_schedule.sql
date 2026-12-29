-- SK-014 / REQ-005, REQ-012. A single physical schedule per tag.
begin;
create extension if not exists btree_gist;
create table booking.units(
  space_id uuid references sharekit.spaces on delete cascade,
  tag text,
  daily boolean not null default false,
  training boolean not null default false,
  van boolean not null default false check (not van or (training and daily)),
  retired boolean not null default false,
  held boolean not null default false,
  primary key(space_id,tag)
);
create table booking.slots(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  tag text not null,
  owner_id uuid,
  state text not null check (state in ('reserved','out','returned','cancelled','maintenance','released')),
  period tstzrange not null,
  protected tstzrange not null,
  weekend boolean not null default false,
  version int not null default 1,
  foreign key(space_id,tag) references booking.units on delete restrict,
  foreign key(space_id,owner_id) references sharekit.members,
  check ((state in ('maintenance','released')) = (owner_id is null)),
  check (not isempty(period) and lower_inc(period) and not upper_inc(period)
         and not upper_inf(period) and isfinite(lower(period)) and isfinite(upper(period))),
  constraint no_overlap exclude using gist
    (space_id with =, tag with =, protected with &&)
    where (state in ('reserved','out','maintenance'))
);
alter table booking.units enable row level security;
alter table booking.slots enable row level security;
create index on booking.slots(space_id, owner_id, state);
create unique index one_holder on booking.slots(space_id,tag) where state='out';

-- Never rely on a caller to include the additional van inspection hour.
create function booking.protect() returns trigger language plpgsql set search_path='' as $$
begin
  new.protected:=new.period;
  if new.weekend and exists(select from booking.units
    where space_id=new.space_id and tag=new.tag and van) then
    new.protected:=tstzrange(lower(new.period),upper(new.period)+interval '1 hour','[)');
  end if;
  return new;
end $$;
create trigger protect_slot before insert or update on booking.slots
  for each row execute function booking.protect();

-- Internal primitives. The entry point validates the workshop, time and member limits.
create function booking.staff(w uuid, actor uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from sharekit.members where space_id=w and id=actor
    and role in ('admin','staff') and membership='active')
$$;
create function booking.allocate(w uuid, actor uuid, unit text, span tstzrange, block boolean)
returns jsonb language plpgsql set search_path='' as $$
declare equipment booking.units; saved uuid;
begin
  if block and not booking.staff(w,actor) then return '{"error":"denied"}'; end if;
  select * into equipment from booking.units where space_id=w and tag=unit for update;
  if not found or equipment.retired then return '{"error":"missing"}'; end if;
  if equipment.held and not block then return '{"error":"hold"}'; end if;
  begin
    insert into booking.slots(space_id,tag,owner_id,state,period)
      values(w,unit,case when not block then actor end,
        case when block then 'maintenance' else 'reserved' end,span)
      returning id into saved;
    return jsonb_build_object('id',saved,'version',1);
  exception when exclusion_violation then
    if not block then return '{"error":"conflict"}'; end if;
    return jsonb_build_object('error','conflict','conflicts',(
      select jsonb_agg(jsonb_build_object('id',id,'state',state,
        'start',lower(protected),'end',upper(protected)) order by lower(protected))
      from booking.slots where space_id=w and tag=unit and protected && span
        and state in ('maintenance','out','reserved')
    ));
  end;
end $$;

create function booking.maintenance(w uuid, actor uuid, unit text, op text, target uuid)
returns jsonb language plpgsql set search_path='' as $$
begin
  if not booking.staff(w,actor) then return '{"error":"denied"}'; end if;
  perform 1 from booking.units where space_id=w and tag=unit for update;
  if not found then return '{"error":"missing"}'; end if;
  if op='release' then
    update booking.slots set state='released',version=version+1
     where id=target and space_id=w and tag=unit and state='maintenance';
    if not found then return '{"error":"stale"}'; end if;
    return '{"ok":true}';
  elsif op in ('hold','clear') then
    update booking.units set held=(op='hold') where space_id=w and tag=unit;
    return jsonb_build_object('ok',true,'affected',(
      select count(*) from booking.slots where space_id=w and tag=unit and state='reserved'
        and upper(period)>clock_timestamp()
    ));
  end if;
  return '{"error":"invalid"}';
end $$;
revoke all on all functions in schema booking from public, anon, authenticated;
commit;
