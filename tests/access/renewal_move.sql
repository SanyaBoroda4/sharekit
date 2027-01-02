-- Rehearse a single isolated room. Caller rolls back the entire fixture.
begin;
set local plpgsql.check_asserts=on;
do $$
declare k text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  r review.rooms; d date; other uuid; p jsonb; answer jsonb; v jsonb; reservation jsonb; moving jsonb;
  early date;
begin
  -- Use a temporary room without triggering cleanup of any other room.
  insert into sharekit.spaces default values returning id into r.space_id;
  d:=(booking.calendar(r.space_id,now())->'days'->8->>'date')::date;
  perform review.equip(r.space_id,d);
  insert into sharekit.members(space_id,display_name,membership) values(r.space_id,'Learner','active') returning id into r.member_id;
  insert into sharekit.members(space_id,display_name,membership) values(r.space_id,'Second','active') returning id into other;
  insert into sharekit.members(space_id,display_name,membership,role) values(r.space_id,'Desk','active','admin') returning id into r.admin_id;
  insert into review.rooms(digest,space_id,member_id,admin_id,pickup)
    values(k,r.space_id,r.member_id,r.admin_id,d) returning * into r;
  -- A previously trained driver has a real reservation and schedules a renewal.
  p:=jsonb_build_object('tag','VAN-001','key',gen_random_uuid(),'op','train','member',r.member_id);
  assert booking.write(r.space_id,r.admin_id,p) ? 'ok';
  update booking.clearance set training_until=(now() at time zone 'America/New_York')::date+20
    where space_id=r.space_id and member_id=r.member_id and kind='training';
  p:=jsonb_build_object('op','reserve','tag','VAN-001','date',d,'start',9,'end',18,'key',gen_random_uuid());
  reservation:=booking.write(r.space_id,r.member_id,p);
  assert reservation ? 'id',reservation;
  answer:=booking.write(r.space_id,r.member_id,p||jsonb_build_object('op','induct','revision',1,'key',gen_random_uuid()));
  assert answer ? 'id',answer;
  v:=booking.request_list(r.space_id,r.member_id,false)->0;
  early:=(booking.calendar(r.space_id,now())->'days'->3->>'date')::date;
  assert booking.write(r.space_id,r.member_id,jsonb_build_object('op','pick_session','tag','VAN-001',
    'id',answer->>'id','calendarVersion',v->>'calendarVersion','key',gen_random_uuid(),
    'date',early,'start',10,'end',11)) ? 'ok';
  moving:=p||jsonb_build_object('key',gen_random_uuid(),'op','move','version',1,'id',reservation->>'id',
    'date',booking.calendar(r.space_id,now())->'days'->2->>'date');
  assert booking.write(r.space_id,r.member_id,moving)->>'error'='lesson_order','Move crossed a pending induction';
  assert booking.write(r.space_id,r.member_id,moving||jsonb_build_object('date',early))->>'error'='lesson_order';
  assert booking.entries(r.space_id,r.member_id,false,now())->0->>'date'=d::text;
  -- Explicit staff verification releases the time restriction, never the licence check.
  assert booking.write(r.space_id,r.admin_id,jsonb_build_object('op','train','prior',true,
    'member',r.member_id,'tag','VAN-001','request',answer->>'id','revision',1,'key',gen_random_uuid())) ? 'ok';
  assert booking.write(r.space_id,r.member_id,moving)->>'version'='2';
  assert booking.write(r.space_id,r.member_id,moving)->>'version'='2';
  v:=booking.entries(r.space_id,r.member_id,false,now())->0;
  assert v->>'date'=moving->>'date' and v->>'warning'='licence';
end $$;
rollback;
