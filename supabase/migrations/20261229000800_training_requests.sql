-- SK-058. Interest is private and never creates a reservation.
begin;
create table booking.requests(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null, tag text not null, member_id uuid not null,
  revision int not null, preferred tstzrange not null,
  status text not null default 'waiting' check(status in ('waiting','offered','scheduled','declined','ready','changed','closed')),
  reason text, updated timestamptz not null default clock_timestamp(),
  foreign key(space_id,tag) references booking.units on delete cascade,
  foreign key(space_id,member_id) references sharekit.members on delete cascade,
  unique(space_id,tag,member_id)
);
alter table booking.requests enable row level security;

-- Keep the existing authenticated identity, lock order and retry receipts.
create or replace function booking.write(w uuid, actor uuid, p jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare u booking.units; me sharekit.members; prior booking.receipts;
  k uuid; target uuid; result jsonb; op text:=p->>'op';
begin
  if p is null or jsonb_typeof(p)<>'object' or pg_column_size(p)>2048
     or op is null or p->>'key' is null or p->>'tag' is null then return '{"error":"invalid"}'; end if;
  k:=(p->>'key')::uuid;
  target:=(p->>'member')::uuid;
  -- Lock order is physical tag, affected people in ID order, then existing slot.
  select * into u from booking.units where space_id=w and tag=p->>'tag' for update;
  if not found then return '{"error":"missing"}'; end if;
  perform 1 from sharekit.members where space_id=w and id in (actor,target) order by id for update;
  select * into me from sharekit.members where space_id=w and id=actor and membership='active';
  if not found or (me.auth_id is not null and not exists(select from sharekit.actor() a where a.id=actor and a.space_id=w))
     or (op not in ('reserve','move','cancel','induct','pick_session','cancel_induction') and me.role not in ('admin','staff'))
    then return '{"error":"denied"}'; end if;
  select * into prior from booking.receipts where space_id=w and actor_id=actor and nonce=k;
  if found then
    if prior.request<>p then return '{"error":"key_reused"}'; end if;
    return prior.result;
  end if;
  -- READ COMMITTED gives this next statement a fresh view after waiting.
  result:=booking.dispatch(u,actor,p,clock_timestamp());
  -- Never cache a read-only pickup decision. Staff must see any revocation immediately.
  if op<>'check' and not (result ? 'error') then
    insert into booking.receipts(space_id,actor_id,nonce,request,result) values(w,actor,k,p,result);
  end if;
  return result;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format
  or numeric_value_out_of_range then return '{"error":"invalid"}';
end $$;

alter function booking.dispatch(booking.units,uuid,jsonb,timestamptz) rename to dispatch_policy;
create function booking.dispatch(u booking.units, actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare op text:=p->>'op'; w uuid:=u.space_id; desired tstzrange; ret jsonb; rid uuid;
begin
  if op='induct' then
    if not booking.shape(p,'{key,op,tag,date,start,end,revision}') then return '{"error":"invalid"}'; end if;
    desired:=booking.requested(w,p,u.daily,t);
    if desired is null or not u.training or u.retired or u.held or booking.staff(w,actor)
       or booking.training_state(u,actor,upper(desired)) not in ('missing','expired','changed')
       or p->>'revision'<>u.model_revision::text then return '{"error":"stale"}'; end if;
    insert into booking.requests(space_id,tag,member_id,revision,preferred)
      values(w,u.tag,actor,u.model_revision,desired)
      on conflict(space_id,tag,member_id) do update set
        preferred=excluded.preferred,revision=excluded.revision,id=excluded.id,
        status='waiting',reason=null,updated=t
      where booking.requests.status not in ('waiting','offered','scheduled')
      returning id into rid;
    if rid is null then return '{"error":"pending"}'; end if;
    return jsonb_build_object('id',rid);
  elsif op='cancel_induction' then
    if not booking.shape(p,'{key,op,tag,id}') then return '{"error":"invalid"}'; end if;
    update booking.requests set status='closed',updated=t where space_id=w and tag=u.tag
      and member_id=actor and id=(p->>'id')::uuid and status in ('waiting','offered','scheduled','declined','ready','changed');
    if not found then return '{"error":"stale"}'; end if;
    return '{"ok":true}';
  elsif op='decline' then
    if not booking.staff(w,actor) or not booking.shape(p,'{key,op,tag,member,id,reason}')
      or p->>'reason' not in ('contact','capacity','prerequisite') then return '{"error":"invalid"}'; end if;
    update booking.requests set status='declined',reason=p->>'reason',updated=t
      where space_id=w and tag=u.tag and member_id=(p->>'member')::uuid and id=(p->>'id')::uuid
        and status in ('waiting','offered','scheduled');
    if not found then return '{"error":"stale"}'; end if;
    return '{"ok":true}';
  end if;
  if op='train' and p ? 'request' then
    if not exists(select from booking.requests where space_id=w and tag=u.tag
       and id=(p->>'request')::uuid and member_id=(p->>'member')::uuid
       and status in ('waiting','offered','scheduled')) then return '{"error":"stale"}'; end if;
    p:=p-'request';
  end if;
  ret:=booking.dispatch_policy(u,actor,p,t);
  if ret ? 'error' then return ret; end if;
  if op='model' then
    update booking.requests set status='changed',updated=t where space_id=w and tag=u.tag
      and status in ('ready','scheduled','offered','waiting');
  elsif op in ('train','untrain') then
    update booking.requests set status=case when op='train' then 'ready' else 'closed' end,updated=t,reason=null
      where space_id=w and tag=u.tag and member_id=(p->>'member')::uuid and status<>'closed';
  elsif op='reserve' then
    update booking.requests set status='closed',updated=t where space_id=w and tag=u.tag
      and member_id=actor and status='ready' and preferred=booking.requested(w,p,u.daily,t);
  end if;
  return ret;
end $$;

create function booking.request_list(w uuid,who uuid,desk boolean)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(booking.window_info(r.preferred)||
    jsonb_build_object('tag',r.tag,'status',r.status,'reason',r.reason,'id',r.id,
      'revision',u.model_revision,'model',u.model_label)||
    case when desk then jsonb_build_object('member',m.id,'name',m.display_name)
      else '{}'::jsonb end order by r.updated desc),'[]')
  from booking.requests r join booking.units u using(space_id,tag)
    join sharekit.members m on m.space_id=r.space_id and m.id=r.member_id
  where r.space_id=w and m.membership='active' and not u.retired and
    case when desk then r.status in ('waiting','scheduled','offered')
      else r.member_id=who and r.status<>'closed' end
$$;
alter function booking.view_schedule(uuid,uuid,jsonb) rename to training_view;
create function booking.view_schedule(w uuid,who uuid,p jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare r jsonb:=booking.training_view(w,who,p);
begin
  if r ? 'error' then return r; end if;
  return r||jsonb_build_object('requests',booking.request_list(w,who,(r->>'desk')::boolean));
end $$;
revoke all on all functions in schema booking from public,anon,authenticated;
commit;
