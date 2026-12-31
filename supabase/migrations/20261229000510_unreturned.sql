-- A historical open loan has no promised return hour. Keep that tag unavailable
-- until it is returned. A current mapped checkout already has a protected slot.
begin;
create index outstanding_tag on sharekit.loan_history(space_id,tag) where returned_at is null;

create function booking.unreturned(w uuid, unit text)
returns boolean language sql stable set search_path='' as $$
  select exists(select from sharekit.loan_history h
    where h.space_id=w and h.tag=unit and h.returned_at is null and not exists(
      select from booking.slots s where s.space_id=w and s.tag=unit
        and s.owner_id=h.borrower_id and s.state='out' and upper(s.protected)>now()))
    or exists(select from booking.slots s where s.space_id=w and s.tag=unit
      and s.state='out' and upper(s.protected)<=now())
$$;

-- booking.write locks the physical unit before checking a reservation, move
-- or pickup. Keep authentication, existing receipts and cancellation intact.
alter function booking.restriction(booking.units,uuid,timestamptz) rename to clearance_reason;
create function booking.restriction(u booking.units, who uuid, due timestamptz)
returns text language sql stable set search_path='' as $$
  select case when booking.unreturned(u.space_id,u.tag) then 'awaiting_return'
              else booking.clearance_reason(u,who,due) end
$$;

create or replace function booking.service(w uuid, who uuid, p jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare result jsonb;
begin
  if p is null or jsonb_typeof(p)<>'object' or pg_column_size(p)>2048 then return '{"error":"invalid"}'; end if;
  if p->>'op'='view' then
    result:=booking.view_schedule(w,who,p);
    if not (result ? 'error') and booking.unreturned(w,p->>'tag') then
      delete from booking.viewers where space_id=w and tag=p->>'tag';
      return result||'{"warning":"awaiting_return","looking":false}'::jsonb;
    end if;
    return result;
  end if;
  return booking.write(w,who,p);
end $$;
revoke all on all functions in schema booking from public, anon, authenticated;
commit;
