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
