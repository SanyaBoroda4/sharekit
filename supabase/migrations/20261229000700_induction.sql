-- SK-057. An induction belongs to one physical unit and its operating revision.
begin;
alter table booking.units add column model_label text,
  add column model_revision integer not null default 1;
alter table booking.clearance add column training_until date,
  add column trained_revision integer not null default 1;
create table booking.renewals(
  space_id uuid references sharekit.spaces on delete cascade, equipment text,
  months int not null check(months in (0,6,12,24,36)),
  primary key(space_id,equipment)
);
alter table booking.renewals enable row level security;

-- Configurable demo defaults, never a claim about required safety intervals.
create function booking.training_months(w uuid, asset text) returns int
language sql stable set search_path='' as $$
  select coalesce((select months from booking.renewals where space_id=w
    and equipment=split_part(asset,'-',1)),case split_part(asset,'-',1)
    when 'JIG' then 24 when 'PLN' then 24 else 12 end)
$$;
create function booking.expiry(w uuid, asset text, checked timestamptz) returns date
language sql stable set search_path='' as $$
  select ((checked at time zone 'America/New_York')::date +
    make_interval(months=>nullif(booking.training_months(w,asset),0)))::date
$$;
update booking.clearance set training_until=booking.expiry(space_id,tag,checked_at)
where kind='training' and granted;

create function booking.training_state(u booking.units, who uuid, due timestamptz)
returns text language sql stable set search_path='' as $$
  select coalesce((select case when not c.granted then 'revoked'
    when c.trained_revision<>u.model_revision then 'changed'
    when c.training_until<(coalesce(due,now()) at time zone 'America/New_York')::date then 'expired'
    else 'valid' end
    from booking.clearance c where c.space_id=u.space_id and c.tag=u.tag
      and c.kind='training' and c.member_id=who),'missing')
$$;

alter function booking.clearance_reason(booking.units,uuid,timestamptz) rename to base_clearance;
create function booking.clearance_reason(u booking.units, who uuid, due timestamptz)
returns text language sql stable set search_path='' as $$
  select case when u.training and booking.training_state(u,who,due)<>'valid'
     and prior is distinct from 'inactive' and prior is distinct from 'hold'
     and prior is distinct from 'missing' then 'training' else prior end
  from (select booking.base_clearance(u,who,due) as prior) r
$$;

alter function booking.qualify(booking.units,uuid,jsonb,timestamptz) rename to record_clearance;
create function booking.qualify(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare r jsonb; op text:=p->>'op';
begin
  if op in ('train','untrain') then
    if coalesce(p->>'revision','1')<>u.model_revision::text then return '{"error":"stale"}'; end if;
    p:=p-'revision';
  end if;
  r:=booking.record_clearance(u,actor,p,t);
  if r ? 'ok' and op in ('train','untrain') then
    update booking.clearance set trained_revision=u.model_revision,
      training_until=case when op='train' then booking.expiry(u.space_id,u.tag,t) end
      where space_id=u.space_id and tag=u.tag and member_id=(p->>'member')::uuid and kind='training';
  end if;
  return r;
end $$;

alter function booking.dispatch(booking.units,uuid,jsonb,timestamptz) rename to dispatch_visit;
create function booking.dispatch(u booking.units,actor uuid,p jsonb,t timestamptz)
returns jsonb language plpgsql set search_path='' as $$
begin
  if p->>'op' not in ('model','renewal') then return booking.dispatch_visit(u,actor,p,t); end if;
  if not u.training or u.retired or not booking.staff(u.space_id,actor) then return '{"error":"denied"}'; end if;
  if p->>'op'='model' and booking.shape(p,'{op,key,tag,revision,model}')
    and jsonb_typeof(p->'model')='string' and length(trim(p->>'model')) between 1 and 55 then
    if p->>'revision'<>u.model_revision::text then return '{"error":"stale"}'; end if;
    update booking.units set model_label=trim(p->>'model'),model_revision=model_revision+1
      where space_id=u.space_id and tag=u.tag;
  elsif p->>'op'='renewal' and booking.shape(p,'{op,key,tag,months}')
    and p->>'months' in ('0','6','12','24','36') then
    insert into booking.renewals values(u.space_id,split_part(u.tag,'-',1),(p->>'months')::int)
      on conflict(space_id,equipment) do update set months=excluded.months;
  else return '{"error":"invalid"}'; end if;
  return '{"ok":true}';
end $$;

alter function booking.view_schedule(uuid,uuid,jsonb) rename to visit_view;
create function booking.view_schedule(w uuid,who uuid,p jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare r jsonb:=booking.visit_view(w,who,p); u booking.units; deadline timestamptz;
begin
  if r ? 'error' or r->>'training'<>'true' then return r; end if;
  select * into u from booking.units where space_id=w and tag=p->>'tag';
  deadline:=upper(booking.requested(w,p,u.daily,now()));
  r:=r||jsonb_build_object('model',u.model_label,'revision',u.model_revision,
    'months',booking.training_months(w,u.tag));
  if r->>'desk'='true' then
    return r||jsonb_build_object('members',(select coalesce(jsonb_agg(m||jsonb_build_object(
      'trained',booking.training_state(u,(m->>'id')::uuid,now())='valid',
      'state',booking.training_state(u,(m->>'id')::uuid,now()),'expires',g.training_until)),'[]')
      from jsonb_array_elements(r->'members') m left join booking.clearance g on g.space_id=w
        and g.tag=u.tag and g.member_id=(m->>'id')::uuid and g.kind='training'));
  end if;
  return r||jsonb_build_object('state',booking.training_state(u,who,deadline),
    'expires',(select training_until from booking.clearance where space_id=w and tag=u.tag
      and member_id=who and kind='training'));
end $$;
revoke all on all functions in schema booking from public,anon,authenticated;
commit;
