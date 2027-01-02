-- Rehearse a single isolated room. Caller rolls back the entire fixture.
begin;
set local plpgsql.check_asserts=on;
do $$
declare k text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  r review.rooms; d date; other uuid; p jsonb; answer jsonb; v jsonb; first_choice jsonb;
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
  p:=jsonb_build_object('op','induct','tag','LSR-001','revision',1,'date',d,'start',15,'end',17,'key',gen_random_uuid(),'autoBook',true);
  answer:=booking.write(r.space_id,r.member_id,p);
  assert answer ? 'id';
  v:=booking.request_list(r.space_id,r.member_id,false)->0;
  assert jsonb_array_length(v->'openings')>40;
  assert v->'suggestions'->2=v->'openings'->0;
  assert v->'suggestions'->0=v->'openings'->-1;
  assert booking.request_list(r.space_id,other,false)='[]';
  assert not (booking.request_list(r.space_id,r.admin_id,true)->0 ? 'openings');
  early:=(booking.calendar(r.space_id,now())->'days'->1->>'date')::date;
  p:=jsonb_build_object('op','pick_session','id',v->>'id','key',gen_random_uuid(),
    'tag','LSR-001','calendarVersion',v->>'calendarVersion','date',early,'start',10,'end',11);
  assert booking.write(r.space_id,other,p)->>'error'='stale';
  assert booking.write(r.space_id,r.member_id,p||jsonb_build_object('date',d,'start',15,'end',16))->>'error'='session_busy';
  assert booking.write(r.space_id,r.member_id,p||'{"end":12}')->>'error'='session_busy';
  insert into booking.closures values(r.space_id,early);
  assert booking.write(r.space_id,r.member_id,p)->>'error'='session_busy';
  delete from booking.closures where space_id=r.space_id;
  assert booking.write(r.space_id,r.member_id,p) ? 'ok';
  assert booking.write(r.space_id,r.member_id,p) ? 'ok';
  assert booking.write(r.space_id,r.member_id,p||jsonb_build_object('key',gen_random_uuid()))->>'error'='lesson_changed';
  v:=booking.request_list(r.space_id,r.member_id,false)->0;
  assert v->'lesson'->>'start'='10';
  assert not exists(select from jsonb_array_elements(v->'openings') o where o=v->'lesson');
  p:=p||jsonb_build_object('key',gen_random_uuid(),'calendarVersion',v->>'calendarVersion','equipment',true);
  assert booking.write(r.space_id,r.member_id,p)->>'error'='lesson_order';
  assert booking.write(r.space_id,r.member_id,p||'{"start":11,"end":13}') ? 'ok';
  v:=booking.request_list(r.space_id,r.member_id,false)->0;
  assert v->>'start'='11' and v->'lesson'->>'start'='10';
  assert booking.used(r.space_id,r.member_id,now())=0;
  assert not exists(select from booking.clearance where space_id=r.space_id);
  assert (select count(*)=1 from review.lesson_changes where space_id=r.space_id);
  -- The updated preference is the only equipment interval eligible for auto-booking.
  answer:=booking.write(r.space_id,r.admin_id,jsonb_build_object('op','train','prior',true,
    'member',r.member_id,'tag','LSR-001','key',gen_random_uuid(),'request',v->>'id','revision',1));
  assert answer ? 'booking',answer;
  v:=booking.entries(r.space_id,r.member_id,false,now())->0;
  assert v @> '{"start":11,"end":13,"tag":"LSR-001","afterTraining":true}' and v->>'date'=early::text;
  assert (select count(*)=2 from review.lesson_changes where space_id=r.space_id);
end $$;
rollback;
