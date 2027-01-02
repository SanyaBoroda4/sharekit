-- Rehearse a single isolated room. Caller rolls back the entire fixture.
begin;
set local plpgsql.check_asserts=on;
do $$
declare k text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  r review.rooms; d date; other uuid; p jsonb; answer jsonb; v jsonb; first_choice jsonb;
  choices jsonb; pickup jsonb; second jsonb; slot uuid;
begin
  -- Use a temporary room without triggering cleanup of any other room.
  insert into sharekit.spaces default values returning id into r.space_id;
  d:=(booking.calendar(r.space_id,now())->'days'->2->>'date')::date;
  perform review.equip(r.space_id,d);
  insert into sharekit.members(space_id,display_name,membership) values(r.space_id,'Learner','active') returning id into r.member_id;
  insert into sharekit.members(space_id,display_name,membership) values(r.space_id,'Second','active') returning id into other;
  insert into sharekit.members(space_id,display_name,membership,role) values(r.space_id,'Desk','active','admin') returning id into r.admin_id;
  insert into review.rooms(digest,space_id,member_id,admin_id,pickup)
    values(k,r.space_id,r.member_id,r.admin_id,d) returning * into r;
  p:=jsonb_build_object('op','induct','tag','LSR-001','revision',1,'date',d,'start',15,'end',17,'key',gen_random_uuid(),'autoBook',true);
  answer:=booking.write(r.space_id,r.member_id,p);
  assert answer ? 'id';
  choices:=booking.request_list(r.space_id,r.member_id,false)->0->'suggestions';
  assert jsonb_array_length(choices)=3 and choices->0->>'start'='14','Missing adjacent session';
  assert booking.request_list(r.space_id,other,false)='[]';
  first_choice:=((choices->0)-'until')||jsonb_build_object('op','pick_session','tag','LSR-001',
    'key',gen_random_uuid(),'suggested',true,'id',answer->>'id');
  assert booking.write(r.space_id,other,first_choice)->>'error'='stale';
  assert booking.write(r.space_id,r.member_id,first_choice||'{"start":15,"end":16}')->>'error'='session_busy';
  insert into booking.closures values(r.space_id,d);
  assert booking.write(r.space_id,r.member_id,first_choice)->>'error'='session_busy';
  delete from booking.closures where space_id=r.space_id;
  update sharekit.members set membership='disabled' where space_id=r.space_id and id=r.admin_id;
  assert booking.request_list(r.space_id,r.member_id,false)->0->'suggestions'='[]';
  assert booking.write(r.space_id,r.member_id,first_choice)->>'error'='session_busy';
  update sharekit.members set membership='active' where space_id=r.space_id and id=r.admin_id;
  assert booking.write(r.space_id,r.member_id,first_choice) ? 'ok';
  assert booking.write(r.space_id,r.member_id,first_choice) ? 'ok';
  assert booking.used(r.space_id,r.member_id,now())=0;
  assert not exists(select from booking.clearance where space_id=r.space_id);
  v:=review.step(k,r.revision,'member',null);
  assert not (v ? 'agenda');
  v:=review.step(k,(v->>'revision')::uuid,'leave',null);
  v:=review.step(k,(v->>'revision')::uuid,'admin',null);
  assert v->'agenda'->'training'->0->'lesson'->>'start'='14';
  p:=p||jsonb_build_object('tag','VAN-001','start',9,'end',18,'key',gen_random_uuid());
  answer:=booking.write(r.space_id,r.member_id,p);
  assert answer ? 'id';
  p:=jsonb_build_object('op','train','prior',true,'member',r.member_id,'tag','VAN-001',
    'key',gen_random_uuid(),'request',answer->>'id','revision',1);
  assert booking.write(r.space_id,r.member_id,p)->>'error'='denied';
  answer:=booking.write(r.space_id,r.admin_id,p);
  assert answer ? 'booking',answer;
  assert booking.write(r.space_id,r.admin_id,p)=answer;
  slot:=(answer->>'booking')::uuid;
  assert booking.entries(r.space_id,r.member_id,false,now())->0->>'warning'='licence';
  pickup:=jsonb_build_object('op','check','tag','VAN-001','key',gen_random_uuid(),'member',r.member_id,
    'id',slot,'matched',true);
  assert booking.write(r.space_id,r.admin_id,pickup)->>'error'='licence';
  assert booking.write(r.space_id,r.admin_id,pickup||'{"matched":false}')->>'error'='identity';
  p:=jsonb_build_object('op','verify','tag','VAN-001','key',gen_random_uuid(),'member',r.member_id,'through',d);
  assert booking.write(r.space_id,r.admin_id,p) ? 'ok';
  assert booking.write(r.space_id,r.admin_id,pickup) ? 'eligible';
  second:=jsonb_build_object('op','move','version',1,'tag','VAN-001','key',gen_random_uuid(),'id',slot,
    'date',booking.calendar(r.space_id,now())->'days'->3->>'date','start',9,'end',18);
  assert booking.write(r.space_id,r.member_id,second) ? 'version';
  assert booking.write(r.space_id,r.admin_id,pickup)->>'error'='licence';
  assert booking.used(r.space_id,r.member_id,now())=1;
end $$;
rollback;
