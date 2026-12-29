# Workshop reservations

## The local calendar · [#22](https://github.com/SanyaBoroda4/sharekit/issues/22)

[REQ-004 and REQ-007](requirements.md#first-release) use Northfield’s assumed schedule (A2). Monday to Saturday, 9 am to 6 pm in America/New_York. A date in `booking.closures` is closed. There are no assumed holidays. Ordinary daily items use those full hours. Hourly items require whole hours on one date. Only a future weekend offer under #57 may span dates.

A Wednesday request may use the Wednesday two weeks later, even across a daylight-saving change. If that day is closed, the last selectable day moves earlier. The deadline never rolls forward to compensate. Both internal [calendar functions](../supabase/migrations/20261229000100_workshop_calendar.sql) accept a reference instant. The booking writer must supply the database clock after waiting for locks.

The first [calendar rehearsal](../tests/booking/calendar.sql) failed because the booking schema was missing. Tests cover both clock changes, different database and workshop dates, the 14th and 15th days, Sundays, a closure, the current hour and incorrect units. Run the booking rehearsals in a new disposable cluster with `pg_virtualenv npm run test:demo` after building the app.
