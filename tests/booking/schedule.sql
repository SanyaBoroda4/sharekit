begin;
do $$
declare w uuid; a uuid; b uuid; t tstzrange; result jsonb; id1 uuid;
begin
  insert into sharekit.spaces default values returning id into w;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Ada','active') returning id into a;
  insert into sharekit.members(space_id,display_name,membership,role) values(w,'Jo','active','staff') returning id into b;
  insert into booking.units(space_id,tag) values(w,'A'),(w,'B');
  t:='[2030-01-07 10:00-05,2030-01-07 12:00-05)';
  result:=booking.allocate(w,a,'A',t,false);
  id1:=(result->>'id')::uuid;
  assert id1 is not null;
  begin
    delete from booking.units where space_id=w and tag='A';
    raise exception 'Deletion discarded a visit. Retire equipment instead.';
  exception when foreign_key_violation then null; end;
  assert booking.allocate(w,b,'A',t,false)='{"error":"conflict"}'::jsonb;
  assert booking.allocate(w,a,'A',t,true)->>'error'='denied';
  assert booking.allocate(w,b,'A',t,true)->'conflicts'->0->>'id'=id1::text;
  assert booking.allocate(w,b,'A','[2030-01-07 12:00-05,2030-01-07 13:00-05)',true) ? 'id';
  result:=booking.allocate(w,b,'B',t,true);
  assert booking.allocate(w,a,'B',t,false)->>'error'='conflict';
  assert booking.maintenance(w,b,'B','release',(result->>'id')::uuid) ? 'ok';
  assert booking.allocate(w,a,'B',t,false) ? 'id';
  assert booking.maintenance(w,b,'A','hold',null)->>'affected'='1';
  assert booking.allocate(w,a,'A','[2030-01-07 14:00-05,2030-01-07 15:00-05)',false)->>'error'='hold';
  assert exists(select from booking.slots where id=id1 and state='reserved');
  insert into booking.units(space_id,tag,daily,van,training) values(w,'V',true,true,true);
  insert into booking.slots(space_id,tag,owner_id,period,state,weekend)
    values(w,'V',a,'[2030-01-05 16:00-05,2030-01-07 10:00-05)','reserved',true);
  assert booking.allocate(w,b,'V',t,true)->>'error'='conflict';
  assert booking.allocate(w,b,'V','[2030-01-07 11:00-05,2030-01-07 12:00-05)',true) ? 'id';
end $$;
rollback;
