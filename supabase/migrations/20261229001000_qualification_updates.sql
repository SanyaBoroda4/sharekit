-- SK-060. Only the member sees their training history.
begin;
create table booking.training_history(
  space_id uuid not null, tag text not null, member_id uuid not null, revision int not null,
  granted boolean not null, happened timestamptz not null, checked_by uuid not null,
  foreign key(space_id,tag) references booking.units on delete cascade,
  foreign key(space_id,member_id) references sharekit.members on delete cascade
);
alter table booking.training_history enable row level security;
create index on booking.training_history(space_id,member_id,happened desc);
insert into booking.training_history select space_id,tag,member_id,trained_revision,granted,checked_at,checked_by
  from booking.clearance where kind='training';
create function booking.training_event() returns trigger language plpgsql set search_path='' as $$
begin
  insert into booking.training_history values(new.space_id,new.tag,new.member_id,new.trained_revision,
    new.granted,new.checked_at,new.checked_by);
  return new;
end $$;
-- qualify stamps the revision once after recording the grant or withdrawal.
create trigger record_training after update of trained_revision on booking.clearance
  for each row when (new.kind='training') execute function booking.training_event();

create function booking.qualifications(w uuid,who uuid) returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('tag',c.tag,'state',s,'expires',c.training_until,
    'model',u.model_label,'revision',c.trained_revision,'soon',coalesce(s='valid' and c.training_until<=
       (now() at time zone 'America/New_York')::date+30,false)) order by c.training_until,c.tag),'[]')
  from booking.clearance c join booking.units u using(space_id,tag)
    cross join lateral booking.training_state(u,who,now()) as state(s)
  where c.space_id=w and c.kind='training' and c.member_id=who and not u.retired
$$;

-- The same model family comes first. A different tool is suggested only for a named task.
create function booking.similar(w uuid,who uuid,asset text,desired tstzrange)
returns text language sql stable set search_path='' as $$
  select u.tag from booking.units u
    where u.space_id=w and u.tag<>asset and desired is not null and not u.daily
      and (split_part(u.tag,'-',1)=split_part(asset,'-',1)
        or (split_part(asset,'-',1)='LSR' and split_part(u.tag,'-',1)='VIN'))
      and booking.restriction(u,who,upper(desired)) is null
      and not exists(select from booking.slots b where b.space_id=w and b.tag=u.tag
        and b.state in ('reserved','out','maintenance') and b.protected && desired)
    order by (split_part(u.tag,'-',1)=split_part(asset,'-',1)) desc, u.tag limit 1
$$;
alter function booking.view_schedule(uuid,uuid,jsonb) rename to request_view;
create function booking.view_schedule(w uuid,who uuid,p jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare r jsonb:=booking.request_view(w,who,p);
begin
  if r ? 'error' or r->>'desk'='true' then return r; end if;
  return r||jsonb_build_object('qualifications',booking.qualifications(w,who),
    'similar',case when r->>'warning'='training' and r->>'daily'='false' then
      booking.similar(w,who,p->>'tag',booking.requested(w,p,false,now())) end,
    'history',coalesce((select jsonb_agg(jsonb_build_object('tag',tag,'revision',revision,
      'granted',granted,'date',(happened at time zone 'America/New_York')::date) order by happened desc)
      from booking.training_history where space_id=w and member_id=who),'[]'));
end $$;
-- A member may ask for renewal while the current induction is still valid.
-- Finishing a reservation at a different opening also clears the saved prompt.
alter function booking.dispatch(booking.units,uuid,jsonb,timestamptz) rename to dispatch_lesson;
create function booking.dispatch(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare ret jsonb; desired tstzrange; rid uuid;
begin
  if p->>'op'='induct' and u.training and not u.retired and not u.held
      and not booking.staff(u.space_id,actor)
      and booking.shape(p,'{key,op,tag,date,start,end,revision}')
      and p->>'revision'=u.model_revision::text
      and booking.training_state(u,actor,t)='valid'
      and exists(select from booking.clearance where space_id=u.space_id and member_id=actor
        and tag=u.tag and kind='training' and training_until<=(t at time zone 'America/New_York')::date+30) then
    desired:=booking.requested(u.space_id,p,u.daily,t);
    if desired is null then return '{"error":"invalid"}'; end if;
    insert into booking.requests(space_id,tag,member_id,revision,preferred)
      values(u.space_id,u.tag,actor,u.model_revision,desired)
      on conflict(space_id,tag,member_id) do update set
        preferred=excluded.preferred,revision=excluded.revision,id=excluded.id,
        status='waiting',reason=null,updated=t,trainer=null,offers=null,lesson=null
      where booking.requests.status not in ('waiting','scheduled','offered')
      returning id into rid;
    if rid is null then return '{"error":"pending"}'; end if;
    return jsonb_build_object('id',rid);
  end if;
  ret:=booking.dispatch_lesson(u,actor,p,t);
  if p->>'op'='reserve' and ret ? 'id' then
    update booking.requests set status='closed',updated=t where space_id=u.space_id
      and member_id=actor and tag=u.tag and status='ready';
  end if;
  return ret;
end $$;
revoke all on all functions in schema booking from public,anon,authenticated;
commit;
