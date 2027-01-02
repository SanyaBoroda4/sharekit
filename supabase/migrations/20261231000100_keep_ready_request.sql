-- SK-060. A renewal must not replace a completed request while the member
-- is deciding whether to use its original hours. Dismissal or a successful
-- reservation still closes the request. dispatch_training is the name given
-- to the prior dispatcher by the automatic booking migration.
begin;
create or replace function booking.dispatch_training(u booking.units,actor uuid,p jsonb,t timestamptz)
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
      where booking.requests.status not in ('waiting','scheduled','offered','ready')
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
revoke all on function booking.dispatch_training(booking.units,uuid,jsonb,timestamptz)
  from public,anon,authenticated;
commit;
