-- Disposable, empty PostgreSQL only. Refuse to run over an existing Auth installation.
begin;
create schema auth;
create role anon nologin;
create role authenticated nologin;
create table auth.users (
  id uuid primary key,
  email_confirmed_at timestamptz,
  is_anonymous boolean default false,
  banned_until timestamptz,
  deleted_at timestamptz
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated;
set sharekit.test_run = 'empty access test';
commit;
