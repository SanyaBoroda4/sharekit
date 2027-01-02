# Try both sides of a camera pickup

[Issue #19](https://github.com/SanyaBoroda4/sharekit/issues/19) · SK-010 · REQ-021 and REQ-001

## Walkthrough

1. Open **Try demo** in the header, or open **Menu → Try demo** on a phone. The demo runs locally or on one explicitly enabled, protected preview branch. Ordinary deployments have no demo sign-in.
2. Choose **Member** to sign in as Ada Baker. Pick a two-hour slot for the mirrorless camera and choose **Reserve demo camera**. Check the pickup date, return time and demo inbox.
3. Choose **Switch account**, then **Admin** to sign in as Jordan Reyes. Search for **CAM-001**. Check the member and time, with one reservation and zero checkouts. Try CAM-002, then clear the search.
4. Switch back to Ada. Reload, cancel the booking and check the desk again.
5. Open a fresh browser profile. Its own workshop starts empty. Try resetting it while the first profile has a booking. Tabs in a single profile share the same sign-in.
6. Choose **Admin → Import members** to [check a fictional member list](member-import.md).
7. Choose **Admin → Members** or **View members** after importing. Search by name or email and select a row. Ada’s profile shows her current camera booking if she has one. Switch accounts in another tab and confirm that the directory closes in the first tab.

This example uses the next open day and a single camera with afternoon pickup choices. The sample reservation exists only in this walkthrough. It cannot modify the public catalogue, release a camera, register a device or send email, SMS or push notifications. It does not verify a real identity.

## Start a fresh demo

Choose **Reset demo** at the top of **My equipment**, **Pickup desk** or the account chooser. On the phone homepage use **Menu → Reset demo**. Choose **Keep demo** to go back without changing anything.

**Confirm reset** starts both accounts over in this browser and signs out the other demo tabs. It removes reservations, verified inductions, requests, training history, licence checks, imported profiles, messages, saved items and recent views. It restores the original equipment and settings, including sample maintenance on CAM-002. This cannot be undone. A different browser keeps its own demo.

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

## From search to a changed booking

1. Search for **CAM-003** from the homepage. Choose its tag and a future open date from 11 am to 2 pm. Select **Book CAM-003**, then **Member**. The same camera, date and hours should appear. Nothing is reserved until **Confirm booking** succeeds.
2. Under **My bookings**, choose **Move booking** and select another available time. Check that the old time stays on the reservation. Press **Confirm move** and look for **Booking moved**. Open **Browse equipment** and tap **My bookings** in the homepage header. Reload to check the new time.
3. Use **My equipment → Switch account → Admin → Schedule & training**. On phones the homepage account link is inside Menu. Check the visit under Ada Baker. A second browser should have no such visit.
4. Go back through **Pickup desk → Switch account → Member → Book equipment**. Cancel the visit and confirm. Both the camera and one place in the member allowance should be available again.

The [connected browser checks](../tests/connected.demo.ts) cover another visitor taking the requested time, maintenance and the transition between catalogue and accounts. A photograph or a saved favourite never holds a unit. The database checks occupancy and eligibility at confirmation.

## Protected preview

Use a separate empty test database with fictional identities. Keep the owner connection outside the application. Limit the app to the review gateway and use a verified TLS connection. The scoped preview settings are SHAREKIT_REVIEW_BRANCH and SHAREKIT_REVIEW_DSN. Keep them off production and untrusted branches. Retain Vercel authentication. Check that an unsigned visit meets the access screen and that the public deployment rejects demo access. A review workspace expires after one day.

To take the preview offline, remove the branch settings and disable the gateway login. Redeploy without the settings and check that /demo and /api/demo return 404. Earlier previews may keep settings until retired, so revoke database access independently. The demo does not provision customer accounts, send real messages or hand equipment over.
