# Preview and import a member list

[Issue #21](https://github.com/SanyaBoroda4/sharekit/issues/21) · SK-012 · [REQ-018](requirements.md#req-018--brief-5-6)

## Try the fictional workshop

Start the [isolated demo](demo-accounts.md#local-setup). Choose **Admin → Import members**. There is no file upload in the demo. The server accepts only the names of its own [sample lists](../lib/roster-samples.ts). Each has 180 fictional people.

1. Select **Conflicting name** and **Preview list**. Row 181 uses an existing address with a different name. The header is row 1. All 179 other people must wait until the problem is fixed.
2. Choose **Try corrected list**. This runs another preview. Confirm **Import 180 members** to save the pending profiles. No email, login, borrowing right or staff access is created.
3. Choose **Preview again**. All 180 are unchanged. Existing records keep their name, membership, role and login.
4. Try **Repeated email**, **Invalid email** and **Extra role column**. Each blocks the whole file. Reset the demo to remove imported profiles, bookings and inbox entries from just this browser’s workshop.

## Find a person in the local demo

Choose **Admin → Members** on the pickup desk or **View members** after a successful import. A new workshop contains two active profiles, Ada Baker and Jordan Reyes. The sample import adds 180 pending profiles for a total of 182.

- Search by name or email across all matching profiles, including those beyond the first 20 rows. Choose **Show more** to browse another 20.
- Use **Active** or **Pending** to filter. Open a row to check the full email, role, account access and any current camera booking.
- **Switch account** closes the list across tabs. A separate browser profile has its own workshop. The [directory checks](../tests/members.demo.ts) also cover a delayed response arriving after an account switch.

The directory is read-only and limited to the fictional Admin demo. It uses the current workshop and session on the server. Regular account requests omit the list. The staff import API below does not expose a directory.

## Staff API

The two POST routes accept a verified staff or admin bearer session. The [handler](../app/api/staff/import/handle.ts) disables uploads in demo mode and on hosted previews. It needs the [account configuration](member-access.md) and both database migrations. The public visitor catalogue offers no upload control.

Use UTF-8 CSV with the header `name,email`, a maximum of 250 people and 64 KiB. Quoted commas, doubled quotes, CRLF, LF and an optional UTF-8 byte order mark are supported. Use one person per line. Roles, extra columns, reordered headers, blank records and multiline fields are rejected. Use a conventional email with an ASCII domain. Example addresses are fictional.

```csv
name,email
Amara Patel,amara.patel@example.org
"Reed, Sky",sky.reed@example.org
```

1. POST the CSV body as `text/csv` to `/api/staff/import/preview`. Structural errors appear first. A well-formed list gets a database check against the caller’s workshop. Only a valid preview returns a confirmation token. Counts and errors contain no copied names or email addresses.
2. To confirm, POST the same list to `/api/staff/import/apply` with the preview token in `X-ShareKit-Preview`. The database rechecks the caller, list and additions under a workshop lock. A stale confirmation returns 409. Invalid lists return 422 with row numbers. Check a fresh preview before retrying an interrupted request.

The [migration](../supabase/migrations/20261224000200_member_import.sql) uses trimmed, case-insensitive email within a workshop as the roster key. Names must match after trimming. A repeated email in one file is an error. A matching name and address already on the roster is skipped. A different name requires human resolution. These are roster matching rules only. Linking an identity and activating a member remain separate trusted operations. The application keeps new names and normalized addresses, without storing the CSV or a staging table. Review existing contact duplicates before applying the unique index to a populated workshop.

## Evidence and limits

The first checks failed on the missing parser, missing staff operation and missing Admin entry. The phone test also reproduced a stale “ready” label after a successful import.

- `npm test` covers [CSV structure](../tests/roster.test.ts) and [staff HTTP requests](../tests/roster-api.test.ts) with a simulated provider.
- The [database rehearsal](../tests/access/rehearse.sql) checks access loss, input errors, repeat imports, rollback and reapplication with fictional identities.
- `pg_virtualenv npm run test:demo` exercises [competing staff confirmations](../tests/access/roster-race.mjs) in two independent database connections, then runs the [browser scenarios](../tests/roster.demo.ts).

The demo uses disposable PostgreSQL. Hosted authentication, operational data retention and onboarding still require separate verification. The rollback rehearsal is for an empty test database only.
