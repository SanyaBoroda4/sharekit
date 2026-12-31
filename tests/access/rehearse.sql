-- pg_virtualenv psql -X -v ON_ERROR_STOP=1 -f tests/access/rehearse.sql
-- One psql connection, fresh disposable database. Never point this at a hosted project.
\set ON_ERROR_STOP on
\ir standins.sql
\ir ../../supabase/migrations/20261224000100_member_access.sql
\ir permissions.sql
\ir ../../supabase/migrations/20261224000200_member_import.sql
\ir roster.sql
\ir ../booking/rehearse.sql
\ir rehearse_rollback.sql
\ir ../../supabase/migrations/20261224000100_member_access.sql
\ir permissions.sql
\ir ../../supabase/migrations/20261224000200_member_import.sql
\ir roster.sql
\ir ../booking/rehearse.sql
