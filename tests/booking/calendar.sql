-- SK-013. Deliberately run with a database date different from the workshop's.
begin;
set local timezone='Pacific/Auckland';
do $$
declare w uuid; t timestamptz := '2027-03-01 14:15+00'; slot tstzrange;
begin
  insert into sharekit.spaces default values returning id into w;
  slot := booking.period(w,'2027-03-15',10,12,false,t);
  assert lower(slot)='2027-03-15 14:00+00' and upper(slot)='2027-03-15 16:00+00';
  assert booking.period(w,'2027-03-16',10,12,false,t) is null;
  assert booking.period(w,'2027-03-14',10,12,false,t) is null;
  assert booking.period(w,'2027-03-01',9,10,false,t) is null;
  assert booking.period(w,'2027-03-01',10,10,false,t) is null;
  assert booking.period(w,'2027-03-01',10,9,false,t) is null;
  assert booking.period(w,'2027-03-01',10,19,false,t) is null;
  assert booking.period(w,'2027-03-01',10,12,true,t) is null;
  assert booking.period(w,'2027-03-02',8,12,false,t) is null;
  assert booking.period(w,'2027-03-02',9,18,true,t) is not null;
  assert booking.period(w,'2027-11-08',9,18,true,'2027-10-25 08:00-04') =
    tstzrange('2027-11-08 14:00+00','2027-11-08 23:00+00','[)');
  assert booking.period(w,'2027-03-16',9,18,true,'2027-03-02 04:59+00') is null;
  insert into booking.closures values(w,'2027-03-15');
  assert booking.period(w,'2027-03-15',10,12,false,t) is null;
  assert booking.calendar(w,t)->>'last' = '2027-03-13';
  assert booking.calendar(w,t)->'days'->0->>'first' = '10';
  assert booking.calendar(w,t)->>'zone' = 'America/New_York';
end $$;
rollback;
