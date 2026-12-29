begin;
do $$
declare w uuid; a uuid; p jsonb; r jsonb; t timestamptz:=clock_timestamp(); d text;
begin
  insert into sharekit.spaces default values returning id into w;
  insert into sharekit.members(space_id,display_name,membership) values(w,'Pat','active') returning id into a;
  insert into booking.units(space_id,tag) values(w,'A'),(w,'B'),(w,'C'),(w,'D');
  d:=booking.calendar(w,t)->'days'->1->>'date';
  p:=jsonb_build_object('op','reserve','tag','A','date',d,'start',10,'end',12,'key',gen_random_uuid());
  assert booking.write(w,a,p||'{"start":10.5}')->>'error'='invalid';
  assert booking.write(w,a,p||'{"date":"2030-02-31"}')->>'error'='invalid';
  assert booking.write(w,a,p||'{"date":"yesterday"}')->>'error'='invalid';
  assert booking.write(w,a,p||'{"op":"block"}')->>'error'='denied';
  assert booking.write(w,a,p||'{"actor":1}')->>'error'='invalid';
  assert booking.write(w,a,p||'{"start":8}')->>'error'='invalid';
  r:=booking.write(w,a,p);
  assert r ? 'id';
  insert into booking.slots(space_id,tag,period,owner_id,state)
    values(w,'B',tstzrange(t-interval '2 days',t-interval '1 day'),a,'out'),
          (w,'C',tstzrange(t-interval '2 days',t-interval '1 day'),a,'reserved');
  assert booking.used(w,a,t)=2;
  insert into sharekit.loan_history(space_id,borrower_id,tag,checked_out_at) values(w,a,'B',t-interval '2 days');
  assert booking.used(w,a,t)=2;
  assert booking.write(w,a,p||jsonb_build_object('tag','D','key',gen_random_uuid())) ? 'id';
  assert booking.used(w,a,t)=3;
  assert booking.write(w,a,p||jsonb_build_object('tag','C','key',gen_random_uuid()))->>'error'='limit';
  assert booking.write(w,a,p)=r;
  update booking.slots set state='cancelled' where space_id=w and tag='D';
  update booking.slots set state='returned' where space_id=w and tag='B';
  update sharekit.loan_history set returned_at=t where space_id=w;
  assert booking.used(w,a,t)=1;
  update sharekit.members set membership='disabled' where id=a;
  assert booking.write(w,a,p)->>'error'='denied';
end $$;
rollback;
