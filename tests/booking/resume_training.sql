begin;
do $$
declare w uuid; m uuid; staff uuid; d date; request jsonb; r jsonb; original booking.requests;
begin
  insert into sharekit.spaces default values returning id into w;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Ada','active') returning id into m;
  insert into sharekit.members(space_id,display_name,membership,role)
    values(w,'Jordan','active','staff') returning id into staff;
  insert into booking.units(space_id,tag,training) values(w,'LAS-001',true);
  d:=(booking.calendar(w,now())->'days'->1->>'date')::date;
  request:=jsonb_build_object('op','induct','tag','LAS-001','revision',1,'date',d,'start',10,'end',11);
  assert booking.write(w,m,request||jsonb_build_object('key',gen_random_uuid())) ? 'id';
  assert booking.write(w,staff,jsonb_build_object('op','train','tag','LAS-001','member',m,'key',gen_random_uuid())) ? 'ok';
  select * into strict original from booking.requests where space_id=w and member_id=m;
  assert original.status='ready';
  update booking.clearance set training_until=(now() at time zone 'America/New_York')::date+30
    where space_id=w and member_id=m and tag='LAS-001' and kind='training';
  r:=booking.write(w,m,request||jsonb_build_object('key',gen_random_uuid(),'start',13,'end',14));
  assert r->>'error'='pending','renewal replaced the saved booking';
  assert exists(select from booking.requests where id=original.id and status='ready'
    and preferred=original.preferred and member_id=m);
  assert booking.write(w,m,jsonb_build_object('op','cancel_induction','tag','LAS-001',
    'id',original.id,'key',gen_random_uuid())) ? 'ok';
  assert booking.write(w,m,request||jsonb_build_object('key',gen_random_uuid())) ? 'id';
  assert booking.used(w,m,now())=0;
end $$;
rollback;
