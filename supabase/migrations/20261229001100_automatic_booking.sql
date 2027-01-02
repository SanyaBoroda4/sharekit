-- SK-060. Only a member's new, explicit request can authorise booking on completion.
begin;
alter table booking.requests add column auto_book boolean not null default false;
alter table booking.slots add column after_training boolean not null default false;

alter function booking.dispatch(booking.units,uuid,jsonb,timestamptz) rename to dispatch_training;
create function booking.dispatch(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare r booking.requests; result jsonb; saved jsonb; attempt jsonb;
begin
  -- booking.write has locked the tag and both people. Receipts cover the whole operation.
  if p->>'op'='induct' then
    if p ? 'autoBook' and p->'autoBook'<>'true'::jsonb then return '{"error":"invalid"}'; end if;
    result:=booking.dispatch_training(u,actor,p-'autoBook',t);
    if result ? 'id' then
      update booking.requests set auto_book=p ? 'autoBook',trainer=null,offers=null,lesson=null
        where space_id=u.space_id and member_id=actor and id=(result->>'id')::uuid;
    end if;
    return result;
  end if;
  if p->>'op'='train' then
    select * into r from booking.requests where space_id=u.space_id and tag=u.tag
      and member_id=(p->>'member')::uuid and revision=u.model_revision and auto_book
      and status in ('waiting','offered','scheduled') for update;
  end if;
  result:=booking.dispatch_training(u,actor,p,t);
  if r.id is null or not (result ? 'ok') then return result; end if;

  -- Staff cannot substitute a different interval. Check the very same local hours,
  -- limits, holds, licence and conflicts as a normal member reservation.
  attempt:=(booking.window_info(r.preferred)-'until')||
    jsonb_build_object('op','reserve','tag',u.tag,'key',p->'key');
  if booking.requested(u.space_id,attempt,u.daily,t) is distinct from r.preferred then
    saved:='{"error":"invalid"}';
  else
    saved:=booking.schedule(u,r.member_id,attempt,t);
  end if;
  if saved ? 'id' then
    update booking.slots set after_training=true where id=(saved->>'id')::uuid;
    update booking.requests set status='closed' where id=r.id;
    return result||jsonb_build_object('booking',saved->'id');
  end if;
  -- Retain the qualification and exact preference. Only the member can pick an alternative.
  update booking.requests set reason=saved->>'error' where id=r.id;
  return result||jsonb_build_object('bookingError',saved->'error');
end $$;

alter function booking.request_list(uuid,uuid,boolean) rename to training_requests;
create function booking.request_list(w uuid,who uuid,desk boolean)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(j||jsonb_build_object('autoBook',r.auto_book) order by r.updated desc),'[]')
    from jsonb_array_elements(booking.training_requests(w,who,desk)) j
    join booking.requests r on r.space_id=w and r.id=(j->>'id')::uuid
$$;

-- The member's notification follows the real reservation, including moves and cancellation.
create or replace function booking.entries(w uuid, who uuid, desk boolean, t timestamptz)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(booking.window_info(s.period) ||
    jsonb_build_object('id',s.id,'version',s.version,'tag',s.tag,'state',s.state,'van',u.van,
       'future',lower(s.period)>t,'warning',case when s.owner_id is not null then
         booking.restriction(u,s.owner_id,upper(s.period)) end) ||
    case when desk then jsonb_build_object('member',m.id,'name',m.display_name)
         when s.after_training and s.state='reserved' then '{"afterTraining":true}'::jsonb
         else '{}'::jsonb end order by lower(s.period),s.tag),'[]')
  from booking.slots s join booking.units u using(space_id,tag)
  left join sharekit.members m on m.space_id=s.space_id and m.id=s.owner_id
  where s.space_id=w and (desk or s.owner_id=who)
    and (s.state='out' or (s.state in ('reserved','maintenance') and upper(s.period)>t))
$$;
revoke all on all functions in schema booking from public,anon,authenticated;
commit;
