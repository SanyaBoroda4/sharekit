-- Only for the fictional workshop, after lesson_calendar.sql.
begin;
alter function booking.change_visit(booking.units,uuid,jsonb,timestamptz)
  rename to change_visit_before_renewal;
create function booking.change_visit(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare lesson_end timestamptz; desired tstzrange;
begin
  -- booking.write already holds the equipment and learner locks. Staff
  -- verification and changing a lesson take the same locks. No stale client
  -- can move a reservation ahead of a pending renewal for the same model.
  if p->>'op'='move' then
    select upper(r.lesson) into lesson_end from booking.requests r
    where r.space_id=u.space_id and r.member_id=actor and r.tag=u.tag
      and r.revision=u.model_revision and r.status='scheduled';
    if found then
      desired:=booking.requested(u.space_id,p,u.daily,t);
      if lower(desired)<lesson_end then return '{"error":"lesson_order"}'; end if;
    end if;
  end if;
  return booking.change_visit_before_renewal(u,actor,p,t);
end $$;
revoke all on function booking.change_visit(booking.units,uuid,jsonb,timestamptz) from public;
commit;
