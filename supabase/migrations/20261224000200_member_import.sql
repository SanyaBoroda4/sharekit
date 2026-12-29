-- SK-012 / REQ-018. Email identifies a roster entry within a workshop, never an Auth user.
begin;
create unique index members_roster_email on sharekit.members (space_id, lower(btrim(contact)))
  where position('@' in contact) > 0;

-- Private to the two trusted wrappers. The preview and confirmation run the same checks.
create function sharekit.roster(workshop uuid, staff_id uuid, batch jsonb, expected text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  entry jsonb;
  line int := 1;
  person text;
  email text;
  known text;
  message text;
  seen text[] := '{}';
  additions jsonb := '[]';
  errors jsonb := '[]';
  unchanged int := 0;
  result jsonb;
  token text;
begin
  -- Serialise imports per workshop. No rows or raw files are staged between requests.
  perform 1 from sharekit.spaces where id=workshop for update;
  perform 1 from sharekit.members where space_id=workshop and id=staff_id
    and membership='active' and role in ('staff','admin') for share;
  if not found then raise insufficient_privilege using message='Desk access required'; end if;
  if jsonb_typeof(batch) is distinct from 'array' or pg_column_size(batch)>262144 then
    raise invalid_parameter_value using message='Invalid member list';
  end if;
  if jsonb_array_length(batch) not between 1 and 250 then
    raise invalid_parameter_value using message='Use 1 to 250 people';
  end if;
  for entry in select value from jsonb_array_elements(batch) loop
    line := line+1;
    message := null;
    if jsonb_typeof(entry) is distinct from 'array' then
      message := 'Use name and email only.';
    elsif jsonb_array_length(entry)<>2 or jsonb_typeof(entry->0)<>'string'
        or jsonb_typeof(entry->1)<>'string' then
      message := 'Use name and email only.';
    else
      person := btrim(entry->>0);
      email := lower(btrim(entry->>1));
      if length(person) not between 1 and 100 or person ~ '[[:cntrl:]]'
          or left(person,1) in ('=','+','-','@') then
        message := 'Enter a name of 1 to 100 characters.';
      elsif length(email)>254 or position('@' in email)>65 or email like '%..%'
          or email !~ '^[a-z0-9]([a-z0-9._%+''-]*[a-z0-9_%+''-])?@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$' then
        message := 'Enter a valid email address.';
      elsif email=any(seen) then
        message := 'This email appears twice in the file. Keep only one row.';
      else
        seen := array_append(seen,email);
        select display_name into known from sharekit.members
          where space_id=workshop and position('@' in contact)>0 and lower(btrim(contact))=email
          for share;
        if not found then
          additions := additions || jsonb_build_array(jsonb_build_array(person,email));
        elsif btrim(known)=person then
          unchanged := unchanged+1;
        else
          message := 'This email already belongs to a different name. Check the member record.';
        end if;
      end if;
    end if;
    if message is not null then
      errors := errors || jsonb_build_array(jsonb_build_object('row',line,'message',message));
    end if;
  end loop;
  result := jsonb_build_object('total',line-1,'unchanged',unchanged,
    'ready',jsonb_array_length(additions),'errors',errors);
  if errors <> '[]' then return result; end if;
  -- A change of caller, file or proposed additions requires a fresh review.
  token := encode(sha256(convert_to(jsonb_build_array(workshop,staff_id,batch,additions)::text,'UTF8')),'hex');
  if expected is null then return result || jsonb_build_object('token',token); end if;
  if expected<>token then return '{"stale":true}'; end if;

  insert into sharekit.members(space_id,display_name,contact)
    select workshop, value->>0, value->>1 from jsonb_array_elements(additions);
  return result || jsonb_build_object('added',jsonb_array_length(additions));
end $$;
revoke all on function sharekit.roster(uuid,uuid,jsonb,text) from public,anon,authenticated;

create function public.import_members(batch jsonb, expected text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor sharekit.members;
begin
  select * into actor from sharekit.actor();
  if actor.role is null or actor.role not in ('staff','admin') then
    raise insufficient_privilege using message='Desk access required';
  end if;
  return sharekit.roster(actor.space_id,actor.id,batch,expected);
end $$;
revoke all on function public.import_members(jsonb,text) from public,anon,authenticated;
grant execute on function public.import_members(jsonb,text) to authenticated;
commit;
