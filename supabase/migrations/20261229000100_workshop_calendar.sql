-- SK-013 / REQ-004, REQ-007. Northfield's approved demo hours (A2).
begin;
create schema booking;
revoke all on schema booking from public, anon, authenticated;
alter default privileges in schema booking revoke execute on functions from public;
create table booking.closures (
  space_id uuid references sharekit.spaces on delete cascade,
  closed_on date,
  primary key(space_id, closed_on)
);
alter table booking.closures enable row level security;

-- Civil dates, not 24-hour increments. This workshop opens after the clock change.
-- Only internal callers can supply the reference time. No public clock override.
create function booking.calendar(w uuid, instant timestamptz)
returns jsonb language sql stable set search_path='' as $$
  with clock as (select instant at time zone 'America/New_York' as local_time),
  dates as (
    select local_time::date + offset_days as d, local_time
    from clock cross join generate_series(0,14) offset_days
  ), staffed as (
    select d, case when d=local_time::date
      then greatest(9,ceil(extract(epoch from local_time::time) / 3600)::int)
      else 9 end as first_hour
    from dates
    where extract(isodow from d) <= 6 and not exists (
      select from booking.closures where space_id=w and closed_on=d
    )
  )
  select jsonb_build_object('zone','America/New_York','last',max(d),
    'days',coalesce(jsonb_agg(jsonb_build_object('date',d,'first',first_hour) order by d),'[]'))
  from staffed where first_hour < 18
$$;

create function booking.period(w uuid, d date, h int, until_hour int, daily boolean, instant timestamptz)
returns tstzrange language sql stable strict set search_path='' as $$
  select case when h >= 9 and until_hour <= 18 and h < until_hour
    and (not daily or (h=9 and until_hour=18))
    and exists (select from jsonb_array_elements(booking.calendar(w,instant)->'days') x
                where x->>'date' = to_char(d,'YYYY-MM-DD') and (x->>'first')::int <= h)
  then tstzrange(
    (d + make_time(h,0,0)) at time zone 'America/New_York',
    (d + make_time(until_hour,0,0)) at time zone 'America/New_York','[)')
  end
$$;
revoke all on all functions in schema booking from public, anon, authenticated;
commit;
