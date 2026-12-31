-- SK-059. Staff-led orientation takes place at the training desk.
begin;
alter table booking.requests
  add column trainer uuid,
  add column offers tstzrange[],
  add column lesson tstzrange,
  add constraint trainer_fk foreign key(space_id,trainer) references sharekit.members,
  add constraint booked_session check(status<>'scheduled' or (trainer is not null and lesson is not null)),
  add exclude using gist(space_id with =,trainer with =,lesson with &&) where(status='scheduled'),
  add exclude using gist(space_id with =,tag with =,lesson with &&) where(status='scheduled'),
  add exclude using gist(space_id with =,member_id with =,lesson with &&) where(status='scheduled');

create function booking.lesson_free(r booking.requests, teacher uuid, span tstzrange)
returns boolean language sql stable set search_path='' as $$
  select not exists(select from booking.requests x where x.space_id=r.space_id and x.status='scheduled'
    and (x.trainer=teacher or x.member_id=r.member_id or x.tag=r.tag) and x.lesson && span)
$$;

alter function booking.dispatch(booking.units,uuid,jsonb,timestamptz) rename to dispatch_request;
create function booking.dispatch(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare r booking.requests; span tstzrange; choice jsonb; choices tstzrange[]:='{}'; offering boolean:=p->>'op'='offer';
begin
  if p->>'op' not in ('offer','pick_session') then return booking.dispatch_request(u,actor,p,t); end if;
  if offering then
    if not booking.staff(u.space_id,actor) then return '{"error":"denied"}'; end if;
    if not booking.shape(p,'{key,op,id,tag,member,times}') or jsonb_typeof(p->'times')<>'array' then return '{"error":"invalid"}'; end if;
    if jsonb_array_length(p->'times') not between 1 and 3 then return '{"error":"invalid"}'; end if;
  elsif not booking.shape(p,'{key,op,id,tag,date,start,end}') then return '{"error":"invalid"}'; end if;
  select * into r from booking.requests where space_id=u.space_id and tag=u.tag and id=(p->>'id')::uuid
    and member_id=case when offering then (p->>'member')::uuid else actor end
    and revision=u.model_revision and status in ('waiting','offered') for update;
  if not found or u.held or u.retired or not exists(select from sharekit.members where space_id=u.space_id
    and id=r.member_id and membership='active') then return '{"error":"stale"}'; end if;
  if offering then
    for choice in select value from jsonb_array_elements(p->'times') loop
      if not booking.shape(choice,'{date,start,end}') then return '{"error":"invalid"}'; end if;
      span:=booking.requested(u.space_id,choice,false,t);
      if span is null or upper(span)-lower(span)<>interval '1 hour' or span=any(choices) then return '{"error":"invalid"}'; end if;
      if not booking.lesson_free(r,actor,span) then return '{"error":"session_busy"}'; end if;
      choices:=array_append(choices,span);
    end loop;
    update booking.requests set trainer=actor,offers=choices,lesson=null,status='offered',updated=t where id=r.id;
  else
    span:=booking.requested(u.space_id,p,false,t);
    if r.status<>'offered' or span is null or not (span=any(r.offers))
      or not booking.staff(u.space_id,r.trainer) then return '{"error":"stale"}'; end if;
    update booking.requests set lesson=span,status='scheduled',updated=t where id=r.id;
  end if;
  return '{"ok":true}';
exception when exclusion_violation then return '{"error":"session_busy"}';
end $$;

alter function booking.request_list(uuid,uuid,boolean) rename to request_summary;
create function booking.request_list(w uuid,who uuid,desk boolean)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(j||case
    when r.status='scheduled' then jsonb_build_object('lesson',booking.window_info(r.lesson))
    when r.status='offered' then jsonb_build_object('offers',coalesce((
      select jsonb_agg(booking.window_info(s) order by lower(s)) from unnest(r.offers) s
        where lower(s)>now() and booking.staff(w,r.trainer) and booking.lesson_free(r,r.trainer,s)),'[]'))
    else '{}'::jsonb end order by r.updated desc),'[]')
  from jsonb_array_elements(booking.request_summary(w,who,desk)) j
    join booking.requests r on r.space_id=w and r.id=(j->>'id')::uuid
$$;
revoke all on all functions in schema booking from public,anon,authenticated;
commit;
