-- SK-017 / REQ-003. Polling is advisory. Selections never hold an item.
begin;
create table booking.viewers(
  space_id uuid, member_id uuid, client uuid,
  tag text not null, span tstzrange not null, expires_at timestamptz not null,
  primary key(space_id,member_id,client),
  foreign key(space_id,member_id) references sharekit.members on delete cascade,
  foreign key(space_id,tag) references booking.units on delete cascade
);
alter table booking.viewers enable row level security;
create index on booking.viewers(space_id,tag,expires_at);

create function booking.window_info(span tstzrange)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'date',first_at::date,'until',last_at::date,
    'start',extract(hour from first_at)::int,'end',extract(hour from last_at)::int)
  from (select lower(span) at time zone 'America/New_York' as first_at,
               upper(span) at time zone 'America/New_York' as last_at) local_range
$$;

create function booking.entries(w uuid, who uuid, desk boolean, t timestamptz)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(booking.window_info(s.period) ||
    jsonb_build_object('id',s.id,'version',s.version,'tag',s.tag,'state',s.state,'van',u.van,
       'future',lower(s.period)>t,'warning',case when s.owner_id is not null then
         booking.restriction(u,s.owner_id,upper(s.period)) end) ||
    case when desk then jsonb_build_object('member',m.id,'name',m.display_name)
         else '{}'::jsonb end order by lower(s.period),s.tag),'[]')
  from booking.slots s join booking.units u using(space_id,tag)
  left join sharekit.members m on m.space_id=s.space_id and m.id=s.owner_id
  where s.space_id=w and (desk or s.owner_id=who)
    and (s.state='out' or (s.state in ('reserved','maintenance') and upper(s.period)>t))
$$;

create function booking.view_schedule(w uuid, who uuid, p jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  u booking.units; me sharekit.members; cid uuid; desk boolean; result jsonb;
  t timestamptz:=clock_timestamp(); selection tstzrange; looking boolean:=false;
begin
  select * into me from sharekit.members where space_id=w and id=who and membership='active';
  if not found then return '{"error":"denied"}'; end if;
  desk:=me.role in ('staff','admin');
  if not (booking.shape(p,'{op,client,tag}') or booking.shape(p,'{op,client,tag,date,start,end}'))
    then return '{"error":"invalid"}'; end if;
  cid:=(p->>'client')::uuid;
  select * into u from booking.units where space_id=w and tag=p->>'tag' and not retired;
  if not found then return '{"error":"missing"}'; end if;
  delete from booking.viewers where space_id=w and expires_at<=t;
  if not desk and not u.held then selection:=booking.requested(w,p,u.daily,t); end if;
  if selection is not null and not exists(select from booking.slots s where s.space_id=w
    and s.tag=u.tag and s.state in ('reserved','maintenance','out') and s.protected && selection) then
    insert into booking.viewers values (w,who,cid,u.tag,selection,t+interval '6 seconds')
      on conflict(space_id,member_id,client) do update
      set tag=excluded.tag,span=excluded.span,expires_at=excluded.expires_at;
    select exists(select from booking.viewers v where v.space_id=w and v.tag=u.tag
      and v.member_id<>who and v.span && selection and v.expires_at>t) into looking;
  else
    delete from booking.viewers where space_id=w and member_id=who and client=cid;
  end if;
  result:=jsonb_build_object(
    'name',me.display_name,'desk',desk,'calendar',booking.calendar(w,t),
    'tag',u.tag,'held',u.held,'daily',u.daily,'training',u.training,'van',u.van,
    'used',booking.used(w,who,t),'looking',looking,
    'warning',case when not desk then booking.restriction(u,who,upper(selection)) end,
    'entries',booking.entries(w,who,desk,t),
    'busy',coalesce((select jsonb_agg(booking.window_info(s.protected) ||
        jsonb_build_object('state',s.state) ||
        case when desk or s.owner_id=who then jsonb_build_object('id',s.id) else '{}' end
        order by lower(s.protected))
      from booking.slots s where s.space_id=w and s.tag=u.tag and s.state in ('maintenance','out','reserved')
        and upper(s.protected)>t),'[]')
  );
  if desk then
    result:=result||jsonb_build_object('members',coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'name',m.display_name,
        'trained',coalesce(g.granted,false),'through',l.valid_through) order by m.display_name)
      from sharekit.members m
      left join booking.clearance g on g.space_id=m.space_id and g.member_id=m.id and g.tag=u.tag and g.kind='training'
      left join booking.clearance l on l.space_id=m.space_id and l.member_id=m.id and l.tag=u.tag and l.kind='licence'
      where m.space_id=w and m.membership='active' and m.role='member'),'[]'));
  end if;
  return result;
exception when invalid_text_representation then return '{"error":"invalid"}';
end $$;

-- Common entry point for a verified identity and the disposable demo gateway.
create function booking.service(w uuid, who uuid, p jsonb)
returns jsonb language plpgsql set search_path='' as $$
begin
  if p is null or jsonb_typeof(p)<>'object' or pg_column_size(p)>2048 then return '{"error":"invalid"}'; end if;
  if p->>'op'='view' then return booking.view_schedule(w,who,p); end if;
  return booking.write(w,who,p);
end $$;
create function public.workshop_booking(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me sharekit.members;
begin
  select * into me from sharekit.actor();
  if not found then return '{"error":"denied"}'; end if;
  return booking.service(me.space_id,me.id,p);
end $$;
revoke all on all functions in schema booking from public, anon, authenticated;
revoke all on function public.workshop_booking(jsonb) from public,anon;
grant execute on function public.workshop_booking(jsonb) to authenticated;
commit;
