-- Verify dates and equipment revisions independently of the browser.
begin;
do $$
declare w uuid; a uuid; b uuid; d date; p jsonb; r jsonb; c jsonb; f jsonb; u booking.units;
begin
  insert into sharekit.spaces default values returning id into w;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Ada','active') returning id into a;
  insert into sharekit.members(space_id,display_name,membership,role) values(w,'Lee','active','staff') returning id into b;
  insert into booking.units(space_id,tag,training) values(w,'LSR-001',true),(w,'LSR-002',true);
  d:=(booking.calendar(w,clock_timestamp())->'days'->1->>'date')::date;
  p:=jsonb_build_object('op','reserve','key',gen_random_uuid(),'tag','LSR-001','date',d,'start',10,'end',17);
  c:=jsonb_build_object('op','train','key',gen_random_uuid(),'tag','LSR-001','member',a);
  assert booking.write(w,b,c) ? 'ok';
  assert (select training_until is not null from booking.clearance where space_id=w);
  update booking.clearance set training_until=d-1 where space_id=w;
  assert booking.write(w,a,p)->>'error'='training';
  update booking.clearance set training_until=d where space_id=w;
  r:=booking.write(w,a,p);
  assert r ? 'id';
  f:=jsonb_build_object('op','model','key',gen_random_uuid(),'tag','LSR-001','revision',1,'model','Nova 40');
  assert booking.write(w,a,f)->>'error'='denied';
  assert booking.write(w,b,f) ? 'ok';
  assert booking.write(w,b,f||jsonb_build_object('key',gen_random_uuid()))->>'error'='stale';
  assert booking.entries(w,b,true,now())->0->>'warning'='training';
  assert booking.write(w,b,c||jsonb_build_object('op','check','matched',false,'id',r->>'id','key',gen_random_uuid()))->>'error'='training';
  f:=jsonb_build_object('op','renewal','tag','LSR-001','months',0,'key',gen_random_uuid());
  assert booking.write(w,b,f) ? 'ok';
  assert booking.training_months(w,'LSR-002')=0;
  assert booking.write(w,b,c||jsonb_build_object('key',gen_random_uuid(),'revision',2)) ? 'ok';
  select * into u from booking.units where space_id=w and tag='LSR-001';
  assert booking.restriction(u,a,now()+interval '30 years') is null;
end $$;
rollback;
