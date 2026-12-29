-- SK-015. Serialise a member's last place in the same transaction as the slot.
begin;
create table booking.receipts(
  space_id uuid, actor_id uuid, nonce uuid,
  request jsonb not null, result jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(space_id,actor_id,nonce),
  foreign key(space_id,actor_id) references sharekit.members on delete cascade
);
alter table booking.receipts enable row level security;

-- Out is a state of the reservation. Count legacy unlinked open custody once too.
create function booking.used(w uuid, who uuid, t timestamptz)
returns int language sql stable set search_path='' as $$
  select (select count(*) from booking.slots where space_id=w and owner_id=who
           and (state='out' or (state='reserved' and upper(period)>t)))::int
    + (select count(*) from sharekit.loan_history h where h.space_id=w and h.borrower_id=who
        and h.returned_at is null and not exists(select from booking.slots s where s.space_id=w
          and s.owner_id=who and s.tag=h.tag and s.state='out'))::int
$$;

create function booking.shape(p jsonb, fields text[]) returns boolean
language sql immutable set search_path='' as $$
  select jsonb_typeof(p)='object' and p ?& fields and p-fields='{}'
    and jsonb_strip_nulls(p)=p
$$;
create function booking.requested(w uuid,p jsonb,daily boolean,t timestamptz)
returns tstzrange language plpgsql stable set search_path='' as $$
begin
  if jsonb_typeof(p->'start')='number' and jsonb_typeof(p->'end')='number'
     and p->>'start' ~ '^[0-9]{1,2}$' and p->>'end' ~ '^[0-9]{1,2}$'
     and p->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    return booking.period(w,(p->>'date')::date,(p->>'start')::int,(p->>'end')::int,daily,t);
  end if;
  return null;
exception when datetime_field_overflow or invalid_datetime_format then return null;
end $$;

-- Restricted equipment fails closed until a specific clearance is present.
create function booking.restriction(u booking.units, who uuid, due timestamptz)
returns text language sql stable set search_path='' as $$
  select case when u.retired then 'missing' when u.held then 'hold'
    when u.training then 'training' end
$$;

create function booking.schedule(u booking.units, actor uuid, p jsonb, t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare op text:=p->>'op'; w uuid:=u.space_id; span tstzrange; reason text;
begin
  if op in ('hold','clear') and booking.shape(p,'{op,key,tag}')
     or op='release' and booking.shape(p,'{op,key,tag,id}') then
    return booking.maintenance(w,actor,u.tag,op,(p->>'id')::uuid);
  end if;
  if op not in ('reserve','block') or not booking.shape(p,'{op,tag,date,start,end,key}')
    then return '{"error":"invalid"}'; end if;
  span:=booking.requested(w,p,u.daily and op='reserve',t);
  if span is null then return '{"error":"invalid"}'; end if;
  if op='reserve' then
    reason:=booking.restriction(u,actor,upper(span));
    if reason is not null then return jsonb_build_object('error',reason); end if;
    if booking.used(w,actor,t)>=3 then return '{"error":"limit"}'; end if;
  end if;
  return booking.allocate(w,actor,u.tag,span,op='block');
end $$;
create function booking.dispatch(u booking.units, actor uuid,p jsonb,t timestamptz)
returns jsonb language sql volatile set search_path='' as $$
  select booking.schedule(u,actor,p,t)
$$;

create function booking.write(w uuid, actor uuid, p jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare u booking.units; me sharekit.members; prior booking.receipts;
  k uuid; target uuid; result jsonb; op text:=p->>'op';
begin
  if p is null or jsonb_typeof(p)<>'object' or pg_column_size(p)>2048
     or op is null or p->>'key' is null or p->>'tag' is null then return '{"error":"invalid"}'; end if;
  k:=(p->>'key')::uuid;
  target:=(p->>'member')::uuid;
  -- Lock order is physical tag, affected people in ID order, then existing slot.
  select * into u from booking.units where space_id=w and tag=p->>'tag' for update;
  if not found then return '{"error":"missing"}'; end if;
  perform 1 from sharekit.members where space_id=w and id in (actor,target) order by id for update;
  select * into me from sharekit.members where space_id=w and id=actor and membership='active';
  if not found or (me.auth_id is not null and not exists(select from sharekit.actor() a where a.id=actor and a.space_id=w))
     or (op not in ('reserve','move','cancel') and me.role not in ('admin','staff'))
    then return '{"error":"denied"}'; end if;
  select * into prior from booking.receipts where space_id=w and actor_id=actor and nonce=k;
  if found then
    if prior.request<>p then return '{"error":"key_reused"}'; end if;
    return prior.result;
  end if;
  -- READ COMMITTED gives this next statement a fresh view after waiting.
  result:=booking.dispatch(u,actor,p,clock_timestamp());
  -- Never cache a read-only pickup decision. Staff must see any revocation immediately.
  if op<>'check' and not (result ? 'error') then
    insert into booking.receipts(space_id,actor_id,nonce,request,result) values(w,actor,k,p,result);
  end if;
  return result;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format
  or numeric_value_out_of_range then return '{"error":"invalid"}';
end $$;
revoke all on all functions in schema booking from public, anon, authenticated;
commit;
