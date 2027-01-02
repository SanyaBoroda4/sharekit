-- Protected rehearsal only, after workshop.sql. Never apply to an operational database.
begin;
-- Jordan covers the fictional training desk during staffed hours. Suggestions
-- hold nothing. A manual offer takes precedence. Only the learner can choose.
create function review.suggestions(r booking.requests,t timestamptz)
returns setof tstzrange language sql stable set search_path='' as $$
  with candidates as (
    select ((d->>'date')::date+make_time(h,0,0)) at time zone 'America/New_York' as start_time
    from jsonb_array_elements(booking.calendar(r.space_id,t)->'days') d
    cross join lateral generate_series((d->>'first')::int,17) h
  ), spans as (
    select tstzrange(start_time,start_time+interval '1 hour','[)') as period
    from candidates where start_time>t and start_time+interval '1 hour'<=lower(r.preferred)
  )
  select s.period from spans s
    join review.rooms room on room.space_id=r.space_id and room.expires_at>t
    join booking.units u on u.space_id=r.space_id and u.tag=r.tag
    where r.status='waiting' and u.model_revision=r.revision and not u.held and not u.retired
      and booking.staff(r.space_id,room.admin_id)
      and booking.lesson_free(r,room.admin_id,s.period)
      and not exists(select from booking.slots b where b.space_id=r.space_id
        and b.state in ('reserved','out','maintenance') and b.protected && s.period
        and (b.tag=r.tag or b.owner_id in (r.member_id,room.admin_id)))
    order by lower(s.period) desc limit 3
$$;
revoke all on function review.suggestions(booking.requests,timestamptz) from public;

create or replace function booking.request_list(w uuid,who uuid,desk boolean)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(j||jsonb_build_object('autoBook',r.auto_book)||
    case when r.status='waiting' then jsonb_build_object('suggestions',coalesce(
      (select jsonb_agg(booking.window_info(span) order by lower(span) desc)
       from review.suggestions(r,now()) span),'[]'::jsonb))
    else '{}'::jsonb end order by r.updated desc),'[]')
    from jsonb_array_elements(booking.training_requests(w,who,desk)) j
    join booking.requests r on r.space_id=w and r.id=(j->>'id')::uuid
$$;

alter function booking.dispatch(booking.units,uuid,jsonb,timestamptz) rename to dispatch_before_desk;
create function booking.dispatch(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare r booking.requests; span tstzrange; teacher uuid;
begin
  if p ? 'prior' then
    -- The receipt retains the distinction between a completed lesson and a
    -- staff verification of equivalent prior training for this specific model.
    if p->'prior'<>'true'::jsonb or p->>'op'<>'train' or not booking.staff(u.space_id,actor)
      or not booking.shape(p,'{key,op,tag,member,revision,request,prior}')
      then return '{"error":"denied"}'; end if;
    return booking.dispatch_before_desk(u,actor,p-'prior',t);
  end if;
  if not (p ? 'suggested') then return booking.dispatch_before_desk(u,actor,p,t); end if;
  if p->>'op'<>'pick_session' or p->'suggested'<>'true'::jsonb
    or not booking.shape(p,'{op,key,id,tag,date,start,end,suggested}')
    then return '{"error":"invalid"}'; end if;
  select * into r from booking.requests where space_id=u.space_id and tag=u.tag
    and id=(p->>'id')::uuid and member_id=actor and status='waiting' and revision=u.model_revision for update;
  if not found then return '{"error":"stale"}'; end if;
  span:=booking.requested(u.space_id,p,false,t);
  if span is null or not exists(select from review.suggestions(r,t) option where option=span)
    then return '{"error":"session_busy"}'; end if;
  select admin_id into teacher from review.rooms where space_id=r.space_id;
  update booking.requests set trainer=teacher,status='scheduled',lesson=span,updated=t where id=r.id;
  return '{"ok":true}';
exception when exclusion_violation then return '{"error":"session_busy"}';
end $$;
revoke all on function booking.dispatch(booking.units,uuid,jsonb,timestamptz) from public;

-- Licence checks remain visible in every reservation and mandatory in
-- booking.pickup_check. Only fictional van reservation and move rules change.
create function review.reservation_block(u booking.units,who uuid,due timestamptz)
returns text language sql stable set search_path='' as $$
  select case when reason='licence' and u.van and exists(
    select from review.rooms where space_id=u.space_id and expires_at>now()
  ) then null else reason end
  from (select booking.restriction(u,who,due) as reason) reasons
$$;
revoke all on function review.reservation_block(booking.units,uuid,timestamptz) from public;

create or replace function booking.schedule(u booking.units, actor uuid, p jsonb, t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare op text:=p->>'op'; w uuid:=u.space_id; span tstzrange; reason text;
begin
  if op in ('hold','clear') and booking.shape(p,'{op,key,tag}')
     or op='release' and booking.shape(p,'{op,key,tag,id}') then
    return booking.maintenance(w,actor,u.tag,op,(p->>'id')::uuid);
  end if;
  if op not in ('reserve','block') or not booking.shape(p,'{op,tag,date,start,end,key}')
    then return '{"error":"invalid"}'; end if;
  span:=booking.requested(w,p,u.daily and op='reserve',t);
  if span is null then return '{"error":"invalid"}'; end if;
  if op='reserve' then
    reason:=review.reservation_block(u,actor,upper(span));
    if reason is not null then return jsonb_build_object('error',reason); end if;
    if booking.used(w,actor,t)>=3 then return '{"error":"limit"}'; end if;
  end if;
  return booking.allocate(w,actor,u.tag,span,op='block');
end $$;

create or replace function booking.change_visit(u booking.units,actor uuid,p jsonb,t timestamptz)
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
    reason:=review.reservation_block(u,actor,upper(desired));
    if reason is not null then return jsonb_build_object('error',reason); end if;
    if booking.used(u.space_id,actor,t)>3 then return '{"error":"limit"}'; end if;
    update booking.slots set period=desired,version=version+1 where id=s.id;
  else
    update booking.slots set state='cancelled',version=version+1 where id=s.id;
  end if;
  return jsonb_build_object('id',s.id,'version',s.version+1);
exception when exclusion_violation then return '{"error":"conflict"}';
end $$;
commit;
