# Workshop reservations

## The local calendar · [#22](https://github.com/SanyaBoroda4/sharekit/issues/22)

[REQ-004 and REQ-007](requirements.md#first-release) use Northfield’s assumed schedule (A2). Monday to Saturday, 9 am to 6 pm in America/New_York. A date in `booking.closures` is closed. There are no assumed holidays. Ordinary daily items use those full hours. Hourly items require whole hours on one date. Only a future weekend offer under #57 may span dates.

A Wednesday request may use the Wednesday two weeks later, even across a daylight-saving change. If that day is closed, the last selectable day moves earlier. The deadline never rolls forward to compensate. Both internal [calendar functions](../supabase/migrations/20261229000100_workshop_calendar.sql) accept a reference instant. The booking writer must supply the database clock after waiting for locks.

The first [calendar rehearsal](../tests/booking/calendar.sql) failed because the booking schema was missing. Tests cover both clock changes, different database and workshop dates, the 14th and 15th days, Sundays, a closure, the current hour and incorrect units. Run the booking rehearsals in a new disposable cluster with `pg_virtualenv npm run test:demo` after building the app.

## One schedule · #23

The first schedule test lacked a units table. The exclusion constraint now rejects overlaps for a physical unit in a workshop, including maintenance and the protected inspection hour on a weekend van fixture. Pricing and creating a weekend package belong to #57–58. A hold blocks use while keeping existing reservations visible. The independent PostgreSQL [race checks](../tests/booking/races.mjs) exercise simultaneous requests and count committed rows. Only staff and admins get maintenance conflict references. Retire a unit to preserve its visit history.

## The last place and retries · #24

The first limit test lacked the write command. A second connection impersonating a different person was rejected in the first race run. We kept that denial test, then tested two sessions with the same confirmed identity. They share the same three-place limit. Only one of two distinct requests can take the last place. Resubmitting a successful request with its original UUID and payload returns the same result, even if the first response was lost. Changing the payload requires a fresh key. Open loans count once, including overdue items. Expired, uncollected reservations free a place.

## Training and driver clearance · #25

The first clearance test stopped at the missing training grant. The [desk check](../tests/booking/clearance.sql) now covers the wrong unit, a mismatched driver, expiry before return, revocation, and a second check with the same request ID. Staff record a result for a member and unit. Licence verification includes the date through which it applies. Keys cannot be cleared without comparing the original licence and the named driver. Revocation keeps the reservation. A fresh clearance check returns the decision that the schedule can display as a warning. This is a clearance check only. Actual transfer of custody belongs to #29 and must repeat the check in its transaction.

## Book a unit · #26

A loan recorded before the calendar existed can lack a corresponding slot. The [unreturned equipment check](../supabase/migrations/20261229000510_unreturned.sql) keeps the tag unavailable during that gap or when checkout is overdue. It runs on the calendar and again during confirmation. The [service test](../tests/booking/service.sql) first reproduced a missing warning, then verified refusal and a successful retry after return. Physical checkout must take the same tag lock.

Sign in as Member in the isolated demo and choose **Book equipment**. Pick a type, unit and date. From and Until set the interval. The timeline shows reservations and maintenance. CAM-002 has a sample maintenance block on the initial date from 10 am to noon. Select **Next opening** for another time of the same length. Daily items take a full workshop day. The member list, pickup desk and quick camera example use the same saved reservations. The public catalogue retains its labelled example times. In a demo, the homepage uses its browser’s workshop calendar. A booking link contains the active tag, local date and interval. The member reviews the selected visit before confirming. For restricted equipment, a new [induction request](inductions.md) can authorise booking the exact visit after training. A different time always requires the member’s confirmation.

**Try a second member in another tab** creates Sam Ellis only inside this demo workshop while the first Member is signed in. Each tab has a separate selection. Visible overlap is a boolean. The viewer record expires after six seconds without refresh. No other viewer’s identity or exact choice is returned. A fresh read follows every change. The staff view supports maintenance, safety holds, per-unit training and driver checks. Reset clears the test workshop.

The first service rehearsal failed on the missing function. A second caught an ambiguous SQL column. An initial browser check also confused the framework route announcer with the training warning. The [browser tests](../tests/booking.demo.ts) now use the named controls in the relevant view. Regular accounts use bearer-only POST /api/bookings and the owner-scoped public.workshop_booking RPC. The local demo has its own isolated gateway and no real identity provider. Neither gateway accepts an actor or workshop from the request body. Hosted account and deployment checks are outstanding.

## Change a reservation · #27

A signed-in member can open **My bookings** directly from the homepage. Confirming a new reservation also opens this list. Choose **Move booking** to edit the date, start or end with the equipment fixed. Review the new interval and press **Confirm move** once. Leaving or discarding the draft keeps the original booking. Look for **Booking moved** and the updated time. **Use previous time** fills in a new draft, subject to availability and confirmation. A failed request preserves the latest saved time. A lost response can be retried with the original request key. **Cancel booking** asks for confirmation. An edit must still meet the local hours, training, licence and availability rules. A different owner, an old version or a start time already reached cannot change the booking. A move uses the existing place at the three-booking limit.

The [member browser checks](../tests/change-booking.demo.ts) first reproduced a missing homepage shortcut and a move that still showed the old time. They compare the saved time after reload with the desk schedule and check that a rejected move never silently retries when a slot becomes free.

The [first change test](../tests/booking/changes.sql) failed on the missing reminders table. The database now replaces the pickup reminder in the same transaction as a move. A failed change leaves both original records in place. Successful cancellation removes the reminder. Delivery is separate work under #31. The [race rehearsal](../tests/booking/races.mjs) verifies the committed record and matching reminder after a competing move and cancellation. The quick camera shortcut checks the same ID and version. One extra desk test found the cargo bike inherited the van licence prompt. The schedule now supplies the actual unit flag.

Run the full SQL sequence, empty rollback and reapplication using the existing disposable [test launcher](../tests/access/rehearse.sql). The sample calendar is for the fictional workshop. Do not run the rollback exercise on a shared database.
