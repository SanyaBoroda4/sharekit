-- An isolated workshop database only. Nothing here touches provider accounts.
begin;
set local plpgsql.check_asserts = on;
set local role review_gateway;
do $$
declare
  a text := repeat('a', 64);
  b text := repeat('b', 64);
  first_view jsonb;
  second_view jsonb;
  stale uuid;
begin
  begin
    perform 1 from sharekit.members;
    raise exception 'Demo login can read private tables';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from review.rooms;
    raise exception 'The gateway could read another browser room';
  exception when insufficient_privilege then null; end;
  first_view := review.step(a, null, 'new', null);
  assert first_view->>'view' = 'choose';
  assert review.step(a,(first_view->>'revision')::uuid,'directory',null)->>'error'='denied';
  first_view := review.step(a, (first_view->>'revision')::uuid, 'member', null);
  assert first_view->>'view' = 'member';
  stale := first_view->>'revision';
  assert review.step(a,stale,'directory',null)->>'error'='denied';
  assert review.step(a, stale, 'admin', null)->>'error' = 'denied';
  assert review.step(a, stale, 'reserve', 8)->>'error' = 'denied';
  first_view := review.step(a, stale, 'reserve', 14);
  assert (first_view->>'hour')::int = 14;
  assert first_view->'quickTimes'='[12,16]'::jsonb;
  assert review.step(a,(first_view->>'revision')::uuid,'cancel',null,null,'old') ->>'error'='stale';
  assert review.step(a, stale, 'reset', null)->>'error' = 'stale';
  second_view := review.step(b, null, 'new', null);
  assert review.step(b, (first_view->>'revision')::uuid, 'reset', null)->>'error' = 'stale';
  second_view := review.step(b, (second_view->>'revision')::uuid, 'admin', null);
  assert second_view->>'hour' is null;
  assert review.step(b, (second_view->>'revision')::uuid, 'reserve', 12)->>'error' = 'denied';
  first_view := review.step(a, (first_view->>'revision')::uuid, 'leave', null);
  assert not (first_view ? 'hour') and not (first_view ? 'borrower');
  first_view := review.step(a, (first_view->>'revision')::uuid, 'admin', null);
  assert first_view->>'borrower' = 'Ada Baker' and (first_view->>'hour')::int = 14;
  assert not (first_view ? 'notice');
  assert not (first_view ? 'people');
  assert review.step(a,stale,'directory',null)->>'error'='stale';
  assert (select jsonb_agg(person-'id' order by ordinal)
    from jsonb_array_elements(review.step(a,(first_view->>'revision')::uuid,'directory',null)->'people')
      with ordinality as entries(person,ordinal)) =
    '[{"name":"Ada Baker","email":"ada.baker@example.org","role":"member","status":"active","booked":true},
      {"name":"Jordan Reyes","email":"jordan.reyes@example.org","role":"admin","status":"active","booked":false}]'::jsonb;
  assert not (review.step(a,null,'read',null) ? 'people');
  assert review.step(b,(second_view->>'revision')::uuid,'directory',null)->'people'->0->>'booked'='false';
  assert review.step(a, (first_view->>'revision')::uuid, 'cancel', null)->>'error' = 'denied';
end $$;

reset role;
-- The next visit must not restore an expired workshop or leave its inbox behind.
update review.rooms set expires_at = now() - interval '1 second' where digest = repeat('b',64);
do $$
begin
  assert review.step(repeat('b',64), null, 'read', null)->>'error' = 'expired';
  assert review.step(repeat('c',64), null, 'new', null)->>'view' = 'choose';
  assert not exists (select from review.rooms where digest = repeat('b',64));
  assert (select count(*) = 2 from sharekit.spaces);
  assert (select count(*) = 4 from sharekit.members);
  assert not exists (select from review.rooms where extract(isodow from pickup) = 7);
end $$;
update sharekit.members set membership = 'disabled' where role = 'admin';
do $$
begin
  assert review.step(repeat('a',64), null, 'read', null)->>'error' = 'denied';
  assert review.step(repeat('a',64),(select revision from review.rooms where digest=repeat('a',64)),
    'directory',null)->>'error'='denied';
  assert not exists (select from sharekit.loan_history);
  assert not exists (select from auth.users);
end $$;
rollback;
