-- Protected rehearsal only, after desk.sql. Keep changes inside the fictional room.
begin;

-- The live appointment remains on booking.requests, protected by all three
-- exclusion constraints. Keep a private history of changes until room reset.
create table review.lesson_changes(
  id bigint generated always as identity primary key,
  space_id uuid not null references sharekit.spaces on delete cascade,
  request_id uuid not null,
  trainer uuid not null,
  previous tstzrange,
  lesson tstzrange,
  changed_at timestamptz not null default clock_timestamp()
);
alter table review.lesson_changes enable row level security;
revoke all on review.lesson_changes from public,anon,authenticated;
create function review.track_lesson() returns trigger language plpgsql set search_path='' as $$
begin
  insert into review.lesson_changes(space_id,request_id,trainer,previous,lesson)
    values(new.space_id,new.id,coalesce(new.trainer,old.trainer),
      case when old.status='scheduled' then old.lesson end,
      case when new.status='scheduled' then new.lesson end);
  return null;
end $$;
revoke all on function review.track_lesson() from public;
create trigger track_lesson after update on booking.requests for each row
  when ((old.status='scheduled' or new.status='scheduled')
    and (old.status,old.trainer,old.lesson) is distinct from (new.status,new.trainer,new.lesson))
  execute function review.track_lesson();

-- A suggestion is never a hold. The same eligibility check runs again on save.
create function review.lesson_openings(r booking.requests,t timestamptz)
returns setof tstzrange language sql stable set search_path='' as $$
  with candidates as (
    select ((d->>'date')::date+make_time(h,0,0)) at time zone 'America/New_York' as start_time
    from jsonb_array_elements(booking.calendar(r.space_id,t)->'days') d
    cross join lateral generate_series((d->>'first')::int,17) h
  ), spans as (
    select tstzrange(start_time,start_time+interval '1 hour','[)') as period
    from candidates where start_time>t and start_time+interval '1 hour'<=lower(r.preferred)
  ), instructor as (
    select coalesce(r.trainer,admin_id) as teacher from review.rooms
    where space_id=r.space_id and expires_at>t
  )
  select s.period from spans s cross join instructor i
    join booking.units u on u.space_id=r.space_id and u.tag=r.tag
    where r.status in ('waiting','offered','scheduled')
      and (r.lesson is null or lower(r.lesson)>t)
      and u.model_revision=r.revision and not u.held and not u.retired
      and booking.staff(r.space_id,i.teacher)
      and booking.lesson_free(r,i.teacher,s.period)
      and not exists(select from booking.slots b where b.space_id=r.space_id
        and b.state in ('reserved','out','maintenance') and b.protected && s.period
        and (b.tag=r.tag or b.owner_id in (r.member_id,i.teacher)))
$$;
revoke all on function review.lesson_openings(booking.requests,timestamptz) from public;

create or replace function review.suggestions(r booking.requests,t timestamptz)
returns setof tstzrange language sql stable set search_path='' as $$
  -- Offer a spread of times, including the last possible hour before pickup.
  select span from (
    select span,row_number() over(order by lower(span)) as pos,count(*) over() as total
    from review.lesson_openings(r,t) span where r.status='waiting'
  ) ranked where pos in (1,(total+1)/2,total) order by pos desc
$$;

-- Members receive free hours only, never other learners' identities or assignments.
-- Keep the small desk projection and the three shortcuts for older clients.
alter function booking.request_list(uuid,uuid,boolean) rename to request_list_before_calendar;
create function booking.request_list(w uuid,who uuid,desk boolean)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(j||case when not desk and r.member_id=who and
      r.status in ('waiting','offered','scheduled') and (r.lesson is null or lower(r.lesson)>now())
    then jsonb_build_object('today',(now() at time zone 'America/New_York')::date,
      'daily',u.daily,'calendarVersion',extract(epoch from r.updated)::text,
      'openings',coalesce((select jsonb_agg(booking.window_info(span) order by lower(span))
        from review.lesson_openings(r,now()) span),'[]'::jsonb),
      'blocks',coalesce((select jsonb_agg(booking.window_info(b.protected))
        from booking.slots b where b.space_id=w and b.tag=r.tag
          and b.state in ('reserved','out','maintenance') and upper(b.protected)>now()
          and lower(b.protected)<now()+interval '16 days'),'[]'::jsonb))
    else '{}'::jsonb end order by r.updated desc),'[]')
  from jsonb_array_elements(booking.request_list_before_calendar(w,who,desk)) j
    join booking.requests r on r.space_id=w and r.id=(j->>'id')::uuid
    join booking.units u on u.space_id=w and u.tag=r.tag
$$;
revoke all on function booking.request_list(uuid,uuid,boolean) from public;

alter function booking.dispatch(booking.units,uuid,jsonb,timestamptz) rename to dispatch_before_calendar;
create function booking.dispatch(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare r booking.requests; span tstzrange; teacher uuid; equipment boolean:=p ? 'equipment';
begin
  if not (p ? 'calendarVersion') then
    -- Older pages can still accept staff offers. Enforce the same cutoff.
    if p->>'op'='pick_session' and not (p ? 'suggested') then
      select * into r from booking.requests where space_id=u.space_id and tag=u.tag
        and id=(p->>'id')::uuid and member_id=actor and status='offered' for update;
      if found and exists(select from review.rooms where space_id=u.space_id) then
        span:=booking.requested(u.space_id,p,false,t);
        if not exists(select from review.lesson_openings(r,t) s where s=span)
          then return '{"error":"session_busy"}'; end if;
      end if;
    end if;
    return booking.dispatch_before_calendar(u,actor,p,t);
  end if;
  if p->>'op'<>'pick_session' or (equipment and p->'equipment'<>'true'::jsonb)
    or not booking.shape(p-'equipment','{op,key,id,tag,date,start,end,calendarVersion}')
    then return '{"error":"invalid"}'; end if;

  -- booking.write already holds the unit and member locks. Replace in place
  -- so a lost race cannot release the original hour, even across unit tags.
  select * into r from booking.requests where space_id=u.space_id and tag=u.tag
    and id=(p->>'id')::uuid and member_id=actor and status in ('waiting','offered','scheduled')
    and revision=u.model_revision for update;
  if not found or u.held or u.retired then return '{"error":"stale"}'; end if;
  if extract(epoch from r.updated)::text<>p->>'calendarVersion' or lower(r.lesson)<=t
    then return '{"error":"lesson_changed"}'; end if;
  select coalesce(r.trainer,admin_id) into teacher from review.rooms
    where space_id=r.space_id and expires_at>t;
  if not found then return '{"error":"stale"}'; end if;
  span:=booking.requested(u.space_id,p,equipment and u.daily,t);
  if equipment then
    if span is null or span=r.preferred then return '{"error":"invalid"}'; end if;
    if upper(r.lesson)>lower(span) then return '{"error":"lesson_order"}'; end if;
    if exists(select from booking.slots b where b.space_id=r.space_id and b.tag=r.tag
      and b.state in ('reserved','out','maintenance') and b.protected && span)
      then return '{"error":"conflict"}'; end if;
    update booking.requests set preferred=span,updated=t where id=r.id;
  else
    if span is null or not exists(select from review.lesson_openings(r,t) s where s=span)
      then return '{"error":"session_busy"}'; end if;
    update booking.requests set trainer=teacher,status='scheduled',lesson=span,
      offers=null,updated=t where id=r.id;
  end if;
  return '{"ok":true}';
exception when exclusion_violation then return '{"error":"session_busy"}';
end $$;
revoke all on function booking.dispatch(booking.units,uuid,jsonb,timestamptz) from public;
commit;
