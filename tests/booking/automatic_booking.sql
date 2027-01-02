begin;
do $$
declare w uuid; a uuid; b uuid; x uuid; d text; p jsonb; q jsonb; r jsonb; v jsonb; saved uuid;
begin
  insert into sharekit.spaces default values returning id into w;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Ada','active') returning id into a;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Sam','active') returning id into x;
  insert into sharekit.members(space_id,display_name,membership,role) values(w,'Desk','active','staff') returning id into b;
  insert into booking.units(space_id,tag,training) select w,'LSR-'||n,true from generate_series(1,10) n;
  insert into booking.units(space_id,tag,training,daily,van) values(w,'VAN-1',true,true,true);
  d:=booking.calendar(w,now())->'days'->1->>'date';
  p:=jsonb_build_object('op','induct','key',gen_random_uuid(),'tag','LSR-1','revision',1,'date',d,'start',10,'end',14,'autoBook',true);
  r:=booking.write(w,a,p);
  assert r ? 'id',r;
  assert booking.used(w,a,now())=0;
  v:=jsonb_build_object('op','view','client',gen_random_uuid(),'tag','LSR-1');
  assert booking.service(w,a,v)->'requests'->0->>'autoBook'='true';
  q:=jsonb_build_object('op','train','tag','LSR-1','key',gen_random_uuid(),'member',a,'revision',1);
  assert booking.write(w,x,q)->>'error'='denied';
  assert booking.write(w,b,q||jsonb_build_object('request',gen_random_uuid()))->>'error'='stale';
  r:=booking.write(w,b,q);
  assert r ? 'booking',r;
  saved:=(r->>'booking')::uuid;
  assert booking.write(w,b,q)=r;
  assert booking.write(w,b,q||jsonb_build_object('key',gen_random_uuid())) ? 'ok';
  assert booking.used(w,a,now())=1;
  assert exists(select from booking.reminders where slot_id=saved and kind='pickup');
  assert exists(select from booking.slots where id=saved and owner_id=a and period=booking.requested(w,p,false,now()));
  assert booking.service(w,a,v)->'requests'='[]';
  assert booking.service(w,a,v)->'entries'->0->>'afterTraining'='true';
  assert booking.service(w,x,v)->'entries'='[]';
  assert booking.write(w,a,jsonb_build_object('op','cancel','key',gen_random_uuid(),'tag','LSR-1','id',saved,'version',1)) ? 'id';
  assert booking.service(w,a,v)->'entries'='[]';
  assert booking.write(w,b,q)=r and booking.used(w,a,now())=0;

  -- Older preferences and cancelled requests give no permission to reserve.
  assert booking.write(w,a,(p-'autoBook')||jsonb_build_object('tag','LSR-2','key',gen_random_uuid())) ? 'id';
  assert booking.write(w,b,q||jsonb_build_object('tag','LSR-2','key',gen_random_uuid())) ? 'ok';
  r:=booking.write(w,a,p||jsonb_build_object('tag','LSR-3','key',gen_random_uuid()));
  assert booking.write(w,a,jsonb_build_object('tag','LSR-3','op','cancel_induction','key',gen_random_uuid(),'id',r->>'id')) ? 'ok';
  assert booking.write(w,b,q||jsonb_build_object('tag','LSR-3','key',gen_random_uuid())) ? 'ok';
  assert booking.used(w,a,now())=0;

  -- A grant still stands when an independent booking rule prevents a reservation.
  assert booking.write(w,a,p||jsonb_build_object('tag','VAN-1','start',9,'end',18,'key',gen_random_uuid())) ? 'id';
  assert booking.write(w,b,q||jsonb_build_object('tag','VAN-1','key',gen_random_uuid()))->>'bookingError'='licence';
  assert booking.write(w,a,p||jsonb_build_object('tag','LSR-4','key',gen_random_uuid())) ? 'id';
  update booking.requests set preferred=tstzrange(now()-interval '4 hours',now()-interval '1 hour') where space_id=w and tag='LSR-4';
  assert booking.write(w,b,q||jsonb_build_object('tag','LSR-4','key',gen_random_uuid()))->>'bookingError'='invalid';
  assert booking.write(w,a,p||jsonb_build_object('tag','LSR-5','key',gen_random_uuid())) ? 'id';
  update booking.units set held=true where space_id=w and tag='LSR-5';
  assert booking.write(w,b,q||jsonb_build_object('tag','LSR-5','key',gen_random_uuid()))->>'bookingError'='hold';
  assert booking.used(w,a,now())=0;
  for i in 6..9 loop
    assert booking.write(w,a,p||jsonb_build_object('tag','LSR-'||i,'key',gen_random_uuid())) ? 'id';
    r:=booking.write(w,b,q||jsonb_build_object('tag','LSR-'||i,'key',gen_random_uuid()));
    assert r ? 'ok';
  end loop;
  assert r->>'bookingError'='limit';
  assert booking.used(w,a,now())=3;
  assert exists(select from booking.requests where space_id=w and tag='LSR-9' and status='ready' and preferred=booking.requested(w,p,false,now()));
end $$;
rollback;
