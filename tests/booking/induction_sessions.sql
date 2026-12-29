begin;
do $$
declare w uuid; a uuid; b uuid; x uuid; d text; p jsonb; q jsonb; r jsonb; v jsonb;
begin
  insert into sharekit.spaces default values returning id into w;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Ada','active') returning id into a;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Sam','active') returning id into x;
  insert into sharekit.members(space_id,display_name,membership,role) values(w,'Lee','active','staff') returning id into b;
  insert into booking.units(space_id,tag,training) values(w,'LSR-001',true),(w,'JIG-001',true);
  d:=booking.calendar(w,now())->'days'->1->>'date';
  p:=jsonb_build_object('op','induct','key',gen_random_uuid(),'tag','LSR-001','revision',1,'date',d,'start',10,'end',17);
  r:=booking.write(w,a,p);
  q:=jsonb_build_object('op','offer','key',gen_random_uuid(),'tag','LSR-001','member',a,'id',r->>'id',
    'times',jsonb_build_array(jsonb_build_object('date',d,'start',9,'end',10),jsonb_build_object('date',d,'start',15,'end',16)));
  assert booking.write(w,x,q)->>'error'='denied';
  assert booking.write(w,b,q) ? 'ok';
  v:=jsonb_build_object('op','view','client',gen_random_uuid(),'tag','LSR-001');
  assert jsonb_array_length(booking.service(w,a,v)->'requests'->0->'offers')=2;
  q:=jsonb_build_object('op','pick_session','key',gen_random_uuid(),'tag','LSR-001','id',r->>'id','date',d,'start',9,'end',10);
  assert booking.write(w,x,q)->>'error'='stale';
  assert booking.write(w,a,q||'{"start":12,"end":13}')->>'error'='stale';
  assert booking.write(w,a,q) ? 'ok';
  assert booking.service(w,b,v)->'requests'->0->'lesson'->>'start'='9';
  assert booking.used(w,a,now())=0;
  assert booking.write(w,a,(p-'revision')||jsonb_build_object('op','reserve','key',gen_random_uuid()))->>'error'='training';
  r:=booking.write(w,x,p||jsonb_build_object('tag','JIG-001','key',gen_random_uuid()));
  q:=jsonb_build_object('op','offer','key',gen_random_uuid(),'tag','JIG-001','member',x,'id',r->>'id',
     'times',jsonb_build_array(jsonb_build_object('date',d,'start',9,'end',10)));
  assert booking.write(w,b,q)->>'error'='session_busy';
  assert booking.write(w,a,jsonb_build_object('op','cancel_induction','tag','LSR-001','id',
    booking.service(w,a,v)->'requests'->0->>'id','key',gen_random_uuid())) ? 'ok';
  assert booking.write(w,b,q) ? 'ok';
end $$;
rollback;
