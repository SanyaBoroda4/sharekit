begin;
do $$
declare w uuid; a uuid; b uuid; d text; p jsonb; r jsonb; s jsonb; c jsonb;
begin
  insert into sharekit.spaces default values returning id into w;
  insert into sharekit.members(space_id,display_name,membership) values(w,'A','active') returning id into a;
  insert into sharekit.members(space_id,display_name,membership,role) values(w,'B','active','staff') returning id into b;
  insert into booking.units(space_id,tag,training,van,daily) values(w,'V',true,true,true),
    (w,'L1',true,false,false),(w,'L2',true,false,false);
  d:=booking.calendar(w,clock_timestamp())->'days'->1->>'date';
  p:=jsonb_build_object('op','reserve','key',gen_random_uuid(),'tag','V','date',d,'start',9,'end',18);
  c:=jsonb_build_object('op','train','key',gen_random_uuid(),'tag','V','member',a);
  assert booking.write(w,a,p)->>'error'='training';
  assert booking.write(w,a,c)->>'error'='denied';
  assert booking.write(w,b,c) ? 'ok';
  assert booking.write(w,a,p)->>'error'='licence';
  assert booking.write(w,b,c||jsonb_build_object('op','verify','key',gen_random_uuid(),'through',d,'number','never')) ->>'error'='invalid';
  assert booking.write(w,b,c||jsonb_build_object('op','verify','key',gen_random_uuid(),'through',d::date-1)) ? 'ok';
  assert booking.write(w,a,p)->>'error'='licence';
  assert booking.write(w,b,c||jsonb_build_object('op','verify','key',gen_random_uuid(),'through',d)) ? 'ok';
  r:=booking.write(w,a,p);
  assert r ? 'id';
  s:=jsonb_build_object('op','check','key',gen_random_uuid(),'tag','V','id',r->>'id','member',a,'matched',false);
  assert booking.write(w,b,s)->>'error'='identity';
  s:=s||'{"matched":true}';
  assert booking.write(w,b,s) ? 'eligible';
  assert booking.write(w,b,c||jsonb_build_object('op','withdraw','key',gen_random_uuid())) ? 'ok';
  assert booking.write(w,b,s)->>'error'='licence';
  assert booking.write(w,b,c||jsonb_build_object('op','untrain','key',gen_random_uuid())) ? 'ok';
  assert booking.write(w,b,s)->>'error'='training';
  assert exists(select from booking.slots where id=(r->>'id')::uuid and state='reserved');
  assert booking.write(w,b,c||jsonb_build_object('tag','L1','key',gen_random_uuid())) ? 'ok';
  assert booking.write(w,a,p||jsonb_build_object('tag','L2','key',gen_random_uuid()))->>'error'='training';
  assert booking.write(w,a,p||jsonb_build_object('tag','L1','key',gen_random_uuid())) ? 'id';
end $$;
rollback;
