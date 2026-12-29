# Member access and history

[Issue #18](https://github.com/SanyaBoroda4/sharekit/issues/18) · SK-009 · REQ-001 and REQ-019

Someone can stop volunteering and still borrow tools. An admin removes their desk access. The next desk request must fail even on a page they already opened. Their own account still works. Disabling the membership blocks both.

## Where the rules live

- [The migration](../supabase/migrations/20261224000100_member_access.sql) looks up an active membership linked to the signed-in Auth identity. An imported profile starts pending. A matching email, anonymous identity or unconfirmed account cannot borrow. Provisioning and activation are restricted to trusted operations. The membership check is one prerequisite for a reservation. Later booking commands must enforce item and loan rules too.
- Before connecting a provider, check its API settings. Keep the sharekit, review and booking schemas outside the exposed schemas. The migration alone cannot enforce those settings. [Row security](https://supabase.com/docs/guides/database/postgres/row-level-security) limits direct profile and history reads to the current person. The desk query returns only open loan IDs, tags and follow-up flags in the same workshop. An admin can grant or remove desk duties for another active member. Each change records the actor, member and time. Neither the public functions nor normal table grants can create an admin.
- [GET /api/me](../app/api/me/route.ts) checks a bearer token with [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-getuser), then calls the owner-scoped account query using that same token. The server expects `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. The handler ignores cookies, role metadata and query parameters. An unavailable provider or missing settings returns no data. Responses cannot be cached.
- A restricted maintenance function removes links to borrowers on completed returns older than a supplied cutoff. An open loan or follow-up keeps its link. Monthly checkout counts still use the same rows. The example cutoff is test data. No live retention interval, scheduler or erasure job is enabled.

## Repeat the checks

Use Node 24. On a Debian or Ubuntu test machine with PostgreSQL, [pg_virtualenv](https://manpages.debian.org/testing/postgresql-common/pg_virtualenv.1.en.html) creates a disposable database for the second command. Never run the fixtures against a shared or hosted database.

```sh
node --test tests/access/account.test.mjs
pg_virtualenv psql -X -v ON_ERROR_STOP=1 -f tests/access/rehearse.sql
```

The first run failed on the missing account endpoint and missing workshop tables. [API checks](../tests/access/account.test.mjs) substitute Auth and the data service. [Database checks](../tests/access/permissions.sql) create fictional identities and use PostgreSQL's anonymous and authenticated roles with a test substitute for the provider's identity function. They exercise direct queries, access changes, cross-workshop links, private history and monthly totals. Assertions run before and after undoing and reapplying the schema.

The [browser check](../tests/access/account.spec.ts) runs with the website from #17. It visits the public catalogue and requests a private account both anonymously and with an invented role cookie. Both requests must return 401 and no personal data.

## Limits and rollback

The empty-database rehearsal refuses populated workspaces. For a populated database, roll back the app first and retain compatible additive objects. If data repair is necessary, pause affected writes, rehearse on a separate restore and reconcile writes since the backup before any cutover. A direct switch to the old snapshot would lose later activity.

The provider, sign-in UI, actual booking and release commands, and separate hosted environments still need integration checks. The desk test exercises the queue with the current role. Repeat the same revocation test against the release command when that workflow exists.
