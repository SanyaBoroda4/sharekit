# Try both sides of a camera pickup

[Issue #19](https://github.com/SanyaBoroda4/sharekit/issues/19) · SK-010 · REQ-021 and REQ-001

## Walkthrough

1. Open **Try demo** in the header, or open **Menu → Try demo** on a phone. The demo runs on a dedicated local server. It is hidden on ordinary deployments.
2. Choose **Member** to sign in as Ada Baker. Pick a two-hour slot for the mirrorless camera and choose **Reserve demo camera**. Check the pickup date, return time and demo inbox.
3. Choose **Switch account**, then **Admin** to sign in as Jordan Reyes. Search for **CAM-001**. Check the member and time, with one reservation and zero checkouts. Try CAM-002, then clear the search.
4. Switch back to Ada. Reload, cancel the booking and check the desk again. A reset asks for confirmation and clears the booking and inbox for both fictional accounts in this browser.
5. Open a fresh browser profile. Its own workshop starts empty. Try resetting it while the first profile has a booking. Tabs in a single profile share the same sign-in.
6. Choose **Admin → Import members** to [check a fictional member list](member-import.md). A reset also clears the pending profiles in this workshop.
7. Choose **Admin → Members** or **View members** after importing. Search by name or email and select a row. Ada’s profile shows her current camera booking if she has one. Switch accounts in another tab and confirm that the directory closes in the first tab.

This example uses the next open day and a single camera with afternoon pickup choices. The sample reservation exists only in this walkthrough. It cannot modify the public catalogue, release a camera, register a device or send email, SMS or push notifications. It does not verify a real identity.

## Local setup

Use Node 24 and a disposable PostgreSQL installation. On a Debian or Ubuntu test machine with [pg_virtualenv](https://manpages.debian.org/testing/postgresql-common/pg_virtualenv.1.en.html), run these from the project root.

```sh
npm ci --no-audit --no-fund
npm run build
pg_virtualenv npm run demo
```

Open [the local demo](http://127.0.0.1:3260/demo). Stop with Ctrl+C. For the automated run, install the [browser dependencies](repository-checks.md) and run `pg_virtualenv npm run test:demo`. Use a clean cluster for each run. Never supply project or production credentials to the demo.

[The launcher](../scripts/demo.mjs) prepares a fresh cluster and gives the app a temporary login limited to the [demo function](../supabase/demo/workshop.sql). The seed script is outside the normal migration path. It creates two unlinked profiles in a workshop specific to a randomly issued browser session. The server ignores account and workshop identifiers supplied by visitors. Actions use the current membership and a one-time revision. Requests from the wrong origin, old confirmations and writes from the wrong account fail. A room expires after one day. The next new room removes expired rooms, and discarding the cluster removes all demo data.

## Verification and limits

[Database assertions](../tests/access/reviewer.sql) check the restricted login, disabled accounts, private inbox, expiry and absence of loans. [Browser scenarios](../tests/workshop.demo.ts) exercise both roles, cancellations, separate browsers, concurrent writes, reset and keyboard controls. A [separate test](../tests/disabled-demo.spec.ts) checks that the regular build refuses demo endpoints.

The initial run failed because neither the entry link nor the two accounts existed. A second test caught an old reset confirmation staying open in a different tab after a new reservation. A missing browser cookie also needed an explicit recovery path.

Hosted demo access, provider authentication, booking limits, conflict handling across equipment and real desk handover require their own checks. No shared demo password or real member record is needed here.
