# ShareKit | 01 · Approved first-release requirements

**Stage 1 approved by the project lead on 21 December 2026.** [Business brief](https://modern-engineering-pathway.vercel.app/exercise/brief) · [Scope](#release-boundary) · [Eight assumptions](#eight-decisions-to-confirm-with-operations)

A member should be able to leave home confident a specific tool is available. A volunteer should be able to name the current borrower and due time without opening a spreadsheet. The board should be able to choose what to replace. Northfield is the exercise scenario. No relationship with another makerspace is assumed.

## Who uses the workshop

The [business brief (§§1–4)](https://modern-engineering-pathway.vercel.app/exercise/brief) describes a nonprofit that owns the equipment. Members borrow from that shared collection. The brief does not ask members to contribute a tool. Staff and volunteers handle pickup, returns, training and maintenance. The board uses monthly usage figures to decide how to spend grant money.

**Access direction for A1 and REQ-001.** Visitors can browse equipment, known fees and availability before signing in. Email verification starts an application. Only active members can reserve. Staff confirm membership and first-loan eligibility at the desk.

## Measures agreed in the brief

| Outcome | How to test | Evidence still needed |
|---|---|---|
| No double bookings | Count overlapping active allocations for one unit. Target 0. Race creation, edits, cancellation and maintenance, then query committed rows. | CI results and deployment check |
| Less interruption | Baseline about six hours of availability questions per week. Target at most three. Log anonymous staff minutes and count inquiries over comparable four-week periods, noting changes in member volume. | Real pilot only. Screen timings cannot establish this outcome. |
| Reliable custody | Every physical handoff has exactly one open holder, due time and desk actor. Reconcile a simulated desk shift against the open-loan list. | Test checklist and seeded examples |
| Automatic reporting | One monthly view plus spreadsheet export. Reconcile known totals and zero-use items independently. | Golden dataset and exported file |

## Release boundary

**One workshop, one mobile-friendly website.** A member can reserve a tool with confidence. A volunteer can see who holds it, which pickup is at risk and who needs a call. A monthly report tells the board which tools people actually use.

**Stage 1 approved by the project lead on 21 December 2026.** The MVP includes 40 product requirements and 46 tasks. With the later voice agent, the original plan contained 45 product requirements and 51 tasks, including delivery work. Five unscheduled engineering follow-ups under EP-10 bring the task count to 56. DLV-01 through DLV-13 track engineering work separately. EP-11 adds four product requirements for a total of 49 and brings the task count to 60.

| Priority | What a reviewer should see | References |
|---|---|---|
| Must · Find and join | Public equipment, fees where known, member application, contact number, roster import and staff activation. | REQ-001, 002, 018, 027, 028, 038 |
| Must · AI equipment adviser | Describe a project and get a suitable kit, availability and known prices. Guided search remains available if AI is unavailable. | REQ-032 |
| Must · Borrowing privileges | First-time borrowers start with one low-value take-home item. Check combined replacement value at booking, swap and handover. | REQ-029–030 |
| Must · Breakdowns | Hold an eligible alternative, show differences, notify the member and prompt staff to call when needed. Obtain consent before the swap. | REQ-039–041 |
| Must · Reserve | Availability and alternatives, one winner, three active commitments, 14-day horizon, training and licence checks, edits and cancellation. | REQ-003–010, 033 |
| Must · Run the desk | A volunteer dashboard shows arrivals, items out, due times, urgent calls and inspection status. Staff can manage assets, record maintenance, assist a booking and handle an agreed swap at the limit. | REQ-011–015, 024, 034, 037 |
| Must · Handover and timing | Consent on either device, one receipt, on-site reminders, weekend availability, van inspection and a protected next pickup. | REQ-016, 035, 036, 042–044 |
| Must · Review | Privacy, mobile and laptop access, isolated demo accounts, monthly usage and safe spreadsheet export. | REQ-017, 019–021 |
| Should · Conditional in this version | Browser push where permission, device tests and the zero-cost route allow it. Keep the in-site bell available. | REQ-023 |
| Planned after the MVP | AI voice agent for calls, live equipment information and volunteer handoff. | REQ-045 |
| Could · Future work | Label scanning, general multi-day selection, staff cancellation of conflicted reservations and expanded incident reports. | REQ-022, 025–026, 031 |
| Won’t · Outside this exercise | Collecting fees, deposits or fines, booking rooms, a native app or a direct membership-system integration. | Brief §5 |

**Breakdowns.** Block unsafe equipment immediately. Offer a suitable alternative at no extra charge. Warn the member even when no substitute is available.

**First demonstration.** Alice and Bob both try for one camera. Exactly one gets it. The other sees a different available time, when one exists, without seeing the borrower’s identity. A volunteer checks out that exact unit and logs its return. The monthly report shows one loan. Trace the first conflict test from brief §4 to REQ-005 and SK-014. In Stage 4 the automation should publish that same task to the board.

**Operating limits.** The demo uses fictional data for roughly 180 members, six staff and 120 items. Run on Vercel at $0 on a phone and front-desk laptop. Use a simulated inbox and simulated calls. No live customer rollout. The actual hours, rates and staffing policies still need confirmation before real-world use.

## Eight decisions to confirm with operations

These working assumptions close the gaps in §8 for a demo. Each right-hand question remains open for a real deployment.

| ID | Topic | Proposed rule | Confirm with Jordan |
|---|---|---|---|
| A1 | Accounts | Use individual email and password accounts with email verification. Provide fictional Member and Admin sign-ins in an isolated demo with simulated mail. A visitor applies with a name, verified email and an unverified contact number. Staff verify identity, membership and agreement before activation. Imported profiles require controlled activation. | Confirm alternative ID checks, roster matching and recovery. |
| A2 | Clock | Use America/New_York as a test setting. Monday to Saturday 9 am to 6 pm, Sunday closed. Use local hours and the holiday calendar. Ordinary bookings stay within one open day. Designated weekend packages can span closed days. Book through local date +14. | Confirm the real zone, hours, holiday calendar and overnight permissions. |
| A3 | Unavailable items | Block planned retirement or maintenance with conflicts. On a breakdown, flag affected reservations, stop unsafe releases, permit returns and trigger an eligible offer or help from staff. Never switch a reservation without consent. | Confirm desk hours, same-day disruptions and replacement authority. |
| A4 | Active bookings and staff powers | Three active bookings across all dates. No override, including for admins. Staff may book for a verified member who is present and confirms the request. At the limit, replace a cancellable future booking with explicit consent. | Confirm the identity checks, consent evidence and high-value item classifications for a live desk. |
| A5 | Reminder delivery | The project lead chose a website bell and opt-in browser push. Default to 30 minutes before pickup and return with independent 15, 30 or 60 minute choices. Keep the bell if push is unavailable. | Validate closed-site delivery and cost on real devices. |
| A6 | History | After 90 days from terminal status, remove personal links and granular activity where practical, retaining anonymous monthly counts. Pause erasure for open issues and minimise audit fields. Synthetic demo sessions expire within a day. | Confirm retention and incident handling before using real records. This is a proposed operating policy. |
| A7 | Time unit | Configure the unit and weekend eligibility per physical item. Apply REQ-042 and REQ-043 for weekend bookings and inspections. | Confirm eligible inventory, day rates and required turnaround with operations. |
| A8 | Approval | Confirm eligible bookings on successful save. Exceptional items need prior staff clearance. For the van, record manual licence verification and van training before reservation. Recheck eligibility when booking times change and before releasing the keys. | For live use, which staff may verify van eligibility and what evidence and retention period does the insurer require? |

## First release

### REQ-001 · Brief §3.1, 5, 8

As a member, I want to access my own account without exposing another member’s details.

**Accept when** Only an active, authorised member can reserve. A pending applicant or an email match alone confers no borrowing rights. A disabled member, forged cookie or anonymous API request gets no private data. A member cannot promote themselves or call staff functions directly.

Planned work SK-009, SK-010.

### REQ-002 · Brief §3.1

As a member, I want to find an item on my phone so I can choose the right physical unit.

**Accept when** At 360 px width, search by name or asset code and filter by category. A result shows a photo or labelled fallback, description, category, location and unique tag. Clearing the query recovers from no results. Retired units are hidden.

Planned work SK-011.

### REQ-003 · Brief §3.1, 4

As a member, I want to check a time before travelling so I can avoid a wasted trip.

**Accept when** For Camera A reserved from 10 to 12, an 11 to 13 query shows a conflict and suggests the next eligible time if one exists. A 12 to 13 query is available if otherwise free. Maintenance has its own label. No other borrower is identified. When two different members actively select overlapping times for the same available unit, both see an anonymous notice without refreshing. Clear it when the overlap ends. Separate units, non-overlapping times and a second tab from the same member never trigger it. Do not send another viewer’s identity or exact selection to the browser.

Planned work SK-017.

### REQ-004 · Brief §3.1, 4, 8

As a member, I want to reserve by hour or day so I can understand my pickup and return times.

**Accept when** An hourly item accepts 10 to 12 on an open date. A regular daily booking covers opening to closing. Only the designated weekend offer in REQ-042 can span dates. Reject past starts, zero length, invalid local times, unstaffed handovers, partial hours and incorrect units. Confirmation states both local times and the zone.

Planned work SK-013, SK-017, SK-048.

### REQ-005 · Brief §2, 4, 7

As a member, I want my confirmation to guarantee that nobody else can reserve the same item for that time.

**Accept when** Browsing never reserves a unit or grants priority. When two eligible members race for the same available time, the first valid reservation the database successfully saves wins. Exactly one reservation commits. The other member sees updated availability without personal details. This rule still holds if live notices fail. Adjacent intervals can both commit when no inspection time is required. Check the full protected interval for a weekend van. A maintenance interval competes in the same constraint. Retrying a lost response with the same request key returns its original result.

Planned work SK-002, SK-014, SK-015, SK-017, SK-045, SK-048, SK-049.

### REQ-006 · Brief §4, 8

As a member, I want to see my remaining allowance so I can plan within the rules.

**Accept when** Count each confirmed upcoming or current reservation and each open loan once across all dates. Checkout does not add a second booking. At three, reject a fourth even for next week or via a direct API call. An eligible reschedule replaces the original. A recorded return, confirmed cancellation or expired uncollected booking frees a place. An overdue loan still counts. With two active bookings, race two valid requests for different items. Exactly one succeeds.

Planned work SK-002, SK-015, SK-017, SK-018, SK-030, SK-039, SK-040, SK-045, SK-048.

### REQ-007 · Brief §4, 8

As a member, I want to know the last bookable date so I can plan ahead fairly.

**Accept when** On an open date, local calendar day +14 is accepted when valid and +15 is rejected, including across a daylight-saving change. Enforce on create and move. Display the last bookable date.

Planned work SK-013, SK-017.

### REQ-008 · Brief §3.2, 4

As a staff member, I want to grant or revoke item training so I can prevent unqualified use.

**Accept when** Staff can record training for a member and a specific restricted unit. No training blocks both booking and pickup. After revocation a prior booking stays visible with a staff warning and pickup fails. A grant for a different unit never counts.

Planned work SK-016, SK-020.

### REQ-009 · Brief §4, 6, 8 · A8

As a staff member, I want to verify the van driver before confirming a booking and handing over the keys.

**Accept when** Require van training and staff confirmation that the named member’s licence covers this van through the scheduled return. Check at booking, on changes and at pickup. Staff compare the original licence with the driver before releasing keys. A missing, withdrawn or expired check, identity mismatch or lost training blocks release. Record only the member reference, result, staff reference, check time and validity date. Never store a licence scan or number.

Planned work SK-016, SK-020, SK-048.

### REQ-010 · Brief §3.1, 4

As a member, I want to view, reschedule or cancel my future bookings so I can recover when plans change.

**Accept when** Only the owner may change the times or cancel before start. A rejected edit leaves the original time and reminders untouched. A successful edit replaces them and immediately frees the old interval. Stale versions and another member’s requests fail. A cancellation frees the unit.

Planned work SK-018.

### REQ-011 · Brief §3.2, 8

As a staff member, I want to create, edit and retire equipment so I can keep the catalogue accurate.

**Accept when** A unique code, category, location, description, unit, restrictions and a choice of bundled photos are available. Duplicate codes fail. Retirement is blocked by a current loan or live reservation with a list of conflicts. History survives retirement. Restriction or unit changes with active commitments are blocked.

Planned work SK-019.

### REQ-012 · Brief §3.2, 4, 8

As a staff member, I want to schedule and release maintenance so I can keep unsafe items out of circulation.

**Accept when** Blocking a free interval removes it from availability. Overlap returns a conflict list for staff without silently cancelling anything. Staff can release a block. An immediate safety hold stops new bookings and checkouts, flags affected reservations and permits returns.

Planned work SK-014, SK-019, SK-045, SK-049.

### REQ-013 · Brief §2, 3.2, 7

As a staff member, I want to hand out an item from its reservation so I can know who took it.

**Accept when** Find an active reservation by asset tag or member. Confirm the tag, member and due time. A valid handoff records staff and time exactly once. Refuse wrong time, missing clearance, an open loan, an item on hold and a repeated handoff with a different key.

Planned work SK-020, SK-042, SK-043.

### REQ-014 · Brief §2, 3.2, 7

As a staff member, I want to see custody and process a return so I can find what is missing.

**Accept when** The desk shows the current borrower, tag and due time for each open loan. Overdue means strictly past due. A return records its actual time and removes it from the open list exactly once. An overdue unit cannot be handed to the next member before return. The next booking is flagged.

Planned work SK-020, SK-021, SK-049, SK-050.

### REQ-015 · Brief §4

As a staff member, I want to follow up after a very late return so I can resolve exceptions reliably.

**Accept when** At exactly 24 hours late, no follow-up is created. Just over 24 elapsed hours creates one persistent staff alert on return, including across a clock change. Replays never duplicate it. Acknowledgment records actor and time. A still-out loan appears separately as overdue.

Planned work SK-021, SK-050.

### REQ-016 · Brief §3.1, 8

As a member, I want to get two reminders so I can remember pickup and return.

**Accept when** Default to 30 minutes before pickup and 30 minutes before return. Let members choose 15, 30 or 60 minutes for each. Keep the website bell available. Suppress pickup after collection, return before checkout or after return, and obsolete notices after edits or cancellation. If a reminder is already due at booking or checkout, show it once in the confirmation. Test with a fixed clock and use the selected times for optional calendar alarms.

Planned work SK-022, SK-050.

### REQ-017 · Brief §3.3, 7

As a staff member, I want to export the board’s monthly report so I can make grant decisions.

**Accept when** For a fixed local month, a fixture with one cancelled booking, one never collected and one late return gives two non-cancelled bookings, one actual use and one overdue incident. A never-used eligible unit appears with zero. Export stable ties and safe spreadsheet cells without member details.

Planned work SK-023, SK-024.

### REQ-018 · Brief §5, 6

As a staff member, I want to import a small membership CSV so I can avoid retyping a roster.

**Accept when** Preview counts and errors for a synthetic file. Reject bad headers, duplicate identities, role columns and malformed rows before any write. Reimport leaves counts unchanged. New profiles default to member and cannot sign in until linked to a provisioned identity. Do not retain the raw file.

Planned work SK-012.

### REQ-019 · Brief §6, 8

As a member, I want to keep my history private so I can avoid unnecessary exposure.

**Accept when** Other members cannot read my profile, individual history or contact details through UI, API or database calls. A retention fixture removes links after the proposed period while preserving monthly totals. Open loans and unresolved follow-ups remain actionable.

Planned work SK-009, SK-024.

### REQ-020 · Brief §6, 7

As a staff member, I want to operate the desk with minimal training so I can save volunteer time.

**Accept when** Run the member flow on a real phone and the desk flow with keyboard only on a laptop. Clear focus and labels, text errors, no colour-only cues or page overflow. With a tag ready, target a handoff in under 30 seconds. Report measurements and misses.

Planned work SK-025.

### REQ-021 · Brief §6, 7

As a reviewer, I want to try the Member and Admin workflows safely using fictional accounts.

**Accept when** Provide distinct Member and Admin demo sign-ins in a resettable synthetic workspace. A different browser cannot read or change that workspace. No real roster, email, SMS or unrestricted credentials. A push test requires the current device’s permission and must use only that device and synthetic data.

Planned work SK-010, SK-025, SK-026.

### REQ-023 · Brief §3.1, 8 · Conditional on free delivery

As a member, I want to receive alerts while the site is closed so I can notice changes away from the browser.

**Accept when** Offer an explicit opt-in on supported devices. Deliver a test reminder with the website closed and record the observed delay and cost. Keep the bell working without permission or when delivery fails. Recheck the booking before sending, suppress duplicate attempts, disable revoked subscriptions and clear them at demo reset. No paid fallback.

Planned work SK-029, SK-046.

### REQ-024 · Brief §3.2, 4, 8 · A4

As a staff member, I want to book for a verified member at the desk even if their phone is unavailable.

**Accept when** Use the staff account, check the member’s ID and obtain explicit in-person confirmation of the item and times. Reconfirm any change. Check the borrower’s membership, dates, limits, training, licence if applicable, availability and borrowing privileges. Reject a fourth active booking for everyone, including administrators. Record both identities, time, consent method and details. Booking never checks out equipment.

Planned work SK-030, SK-040, SK-042.

### REQ-029 · Apply progressive borrowing privileges

As a member, I want to see my borrowing privileges before travelling.

**Accept when** A newly verified borrower may take one low-value item home at a time. Offer supervised use of suitable high-value items where staff allow. Standard borrowing requires a complete on-time return on a later open day or documented prior history verified by staff. A same-day return does not qualify. Enforce training, a maximum of three active bookings and special authorisation for exceptional items.

SK-035, SK-045 · §2, 4, 8 · A4 · 20 Dec product extension

### REQ-030 · Check combined replacement value at reservation and handoff

As a desk volunteer, I want simultaneous loans to stay within the workshop’s approved replacement-value limit.

**Accept when** At reservation, edit, replacement and handover, check the combined value of overlapping take-home commitments, including open loans. Count each kit once. For an eligible swap use the replacement in place of the original. With a test limit of $1,500 and $1,400 out, at most one of two simultaneous $100 releases succeeds. Missing values require staff review. A separately authorised van still requires REQ-009.

SK-036, SK-045 · §2, 4, 8 · A4 · 20 Dec product extension

### REQ-032 · Recommend available equipment with an AI adviser

As a visitor, I want help choosing a suitable kit even when I do not know equipment names.

**Accept when** Let a visitor describe a project in everyday language. Ask one clarifying question at a time. Show only items in the catalogue. Get availability, price, training requirements and a shared time for a kit from ShareKit. Mark unknown fees. Suggest alternatives or say when no kit fits. The adviser cannot access private records, change borrowing rights or reserve equipment. Require a separate booking confirmation and recheck availability. If the free limit is reached, a provider fails or a response is invalid, offer guided search without paid calls.

Planned work SK-038.

### REQ-033 · Brief §3.1, 4, 8 · Member suggestion

As a member at the booking limit, I want to save a time and hear when I have room to book again.

**Accept when** Show the active count and next expected return. Saving an item and time never holds it. After the count falls below three, show one requested alert in the bell and optionally by push. Recheck eligibility and availability, suggest alternatives if needed and require confirmation. Suppress stale or repeated notices. A due time alone never frees an open loan.

Planned work SK-039.

### REQ-034 · Brief §3.1, 4, 8 · A4 · Project lead decision

As a member at the limit, I want staff to replace one upcoming reservation with my consent without risking the original.

**Accept when** Only a future, uncollected, cancellable reservation belonging to the member may be replaced. Confirm both items and times. Apply all booking rules to the resulting schedule. Save both changes together. If the new request fails, preserve the original and its reminders. Success leaves exactly three commitments, retires old reminders, creates the new reminders and records both references, staff, borrower, consent, reason and time. Reject a stale change. An identical retry returns the saved result without duplicates. If all three items are out, require an actual return first.

Planned work SK-040, SK-042.

### REQ-028 · Verify membership and carry a selection through signup

As a new visitor, I want to save my choice while I join and understand when I can borrow.

**Accept when** A new applicant may save a selection without holding stock. Before the first reservation, staff check photo ID or an approved alternative, record the signed borrowing agreement and activate membership. Email confirmation alone cannot activate borrowing. A missing agreement or incomplete ID check blocks the first booking even through the API. Staff need no verification call. Existing roster matches require verified access and staff-controlled activation. Recheck the slot after activation. Use fictional contacts in the isolated demo.

SK-034, SK-042 · §5, 6, 8 · A1 · 20 Dec product extension

### REQ-035 · Email after consent

As a member, I want an email confirming what I agreed to so I have my own record of the transaction.

**Accept when** Queue a receipt for the verified member address only when the signed or explicitly confirmed action is saved. Confirm a future booking without marking the equipment collected. Include the agreement version, action, date, reference and relevant item and due time. Exclude ID details and signature images. Group an immediate booking and handover in one receipt. A declined or abandoned action sends nothing. Retrying a saved action must not create duplicates. Keep the receipt in the member account if mail is delayed. Use a simulated inbox in the public demo.

SK-041, SK-042 · Consent and receipt flow. The public demonstration uses a simulated inbox.

### REQ-036 · Sign on the desk tablet or in a personal account

As a member, I want to sign or confirm any required consent either through my ShareKit account or on the desk tablet, including when my phone is unavailable.

**Accept when** Support the initial agreement signature and each booking, replacement and pickup confirmation on both surfaces. Allow one confirmation per action and version. A member can switch devices without repeating a completed step. A change of terms, equipment, condition or due time requires fresh consent. Isolate the tablet from staff functions until staff reauthenticate. For pickup, require verified identity, the actual kit, an active staff-initiated handover, member acceptance and final staff release. An arrival, a cancelled request or a tap alone cannot open a loan. Write the receipt once after completion.

Planned work SK-042, SK-043, SK-045.

### REQ-037 · One pickup queue for both arrival routes

As a member collecting a reservation, I want to let the volunteer know I am here and find out when my kit is ready, even with a dead phone.

**Accept when** For an eligible pickup, the signed-in member can tap “I’m here” or staff can mark the member present at the desk. Simultaneous taps create one entry. The staff list shows the item and storage location and keeps the alert until acknowledged. Staff start preparation and mark the kit ready. Show both updates in the member account without a refresh. Call a pickup number for someone without a phone. Hide the queue in tablet member mode and restore pending arrivals on staff sign-in. Close cancelled, expired or completed entries. Arrival and readiness alone never release equipment.

Planned work SK-043.

### REQ-042 · Quote and reserve eligible weekend equipment

As a member, I want to see which items I can take home for the weekend, the agreed total and the exact return time before confirming.

**Accept when** Offer a weekend only for eligible units. Apply 1.5 times the daily rate for the van and one daily rate for take-home cameras, laptops and portable power tools. Keep laser cutters and stationary 3D printers within staffed hours. Show the total and local pickup and return times before consent. A closure never increases an agreed fee. Collect no payment. Reject an unavailable handover window, expired clearance or any conflicting interval. Count the package once.

Planned work SK-048.

### REQ-043 · Protect the weekend van inspection and next pickup

As a volunteer, I need time to inspect the returned weekend van before the next member takes it.

**Accept when** Protect the van for the full booking and one further hour for inspection. Reserve both together or neither. With a Monday 10 am due time, 11 am is the earliest possible next pickup. Keep the borrower’s deadline at 10 am. Record the actual return separately. Block release while overdue or awaiting inspection. A failed inspection places the van on a safety hold. The inspection creates no extra booking, fee or loan.

Planned work SK-049, SK-050.

### REQ-044 · Coordinate a delayed van return from the staff dashboard

As a volunteer, I want to see which late return puts the next pickup at risk and help both members avoid a wasted trip.

**Accept when** Remind the borrower 30 minutes before opening. A reported delay can warn the next member early. If the van is out one minute past due, create one call task and warn the next member to wait. Hide borrower details in member notices and suppress stale reminders. Protect the next booking. Start the 30-minute preparation period on actual return. Require a passed inspection before sending permission to travel. Keep the one-hour equipment buffer and communicate the earliest pickup. A failed check blocks travel and opens a breakdown case. Log changes and keep the over-24-hour follow-up distinct.

Planned work SK-050.

### REQ-027 · Public availability and fee information

As a visitor, I want to check whether I can use an item and what it will cost before joining.

**Accept when** Visitors can browse items, availability and conditions without signing in. Display a confirmed fee or “Check with the desk” where unknown. Hide member data, viewing activity, exact storage positions and replacement values. A visitor cannot create a reservation.

SK-033 · §3.1, 5, 6 · 20 Dec product extension

### REQ-038 · Require a contact number when applying to borrow

As an applicant, I want the workshop to reach me about an urgent equipment change without adding a phone verification step.

**Accept when** Require a contact number on a borrowing application. Reject a missing or malformed number on the form and server. Explain its use for pickup disruptions and overdue follow-up. Let the member correct it. Mark it unverified. No SMS code or verification call. Do not use the number to sign in, recover an account or send marketing. Browsing and saving a selection require no number. Hide it from other members, public views, reports and shared tablet screens for other people.

SK-044, SK-047 · §6, 8 · A1 · project lead decision

### REQ-039 · Hold a suitable replacement and honour the original price

As a member affected by a breakdown, I want a suitable alternative held for my decision without an extra charge.

**Accept when** Offer one suitable kit for the original interval. Prefer an eligible upgrade with no extra charge. Check first-loan restrictions, training, licence where required and combined replacement value before offering and again on acceptance. Compare features, accessories, restrictions and fees. Hold the alternative for two staffed hours or until pickup, whichever comes first. Pause the response clock while closed. Count the original commitment once. Swap exactly once with explicit consent. Release the alternative on decline, cancellation or expiry. Keep unresolved bookings flagged and block unsafe checkout.

SK-045 · §3.1, 4, 8 · A3 · project lead decision

### REQ-040 · Warn affected members by account, email and permitted push

As a member, I want to know about a breakdown before travelling, even when no replacement is available.

**Accept when** Flag the affected booking immediately and suppress obsolete pickup notices. Save an account warning and independently queue email and push to supported opted-in devices. An unavailable channel cannot suppress another. Show the current offer, deadline, comparison and options to accept, reschedule or cancel after sign-in. When no replacement exists, still warn the member and offer help. Track acknowledgement separately from acceptance. Suppress stale offers and duplicate sends. Use simulated email in the public demo.

SK-046 · §3.1, 6, 8 · A3, A5 · project lead decision

### REQ-041 · Schedule one volunteer call before a replacement expires

As a volunteer, I want to call undecided members while the desk is open so they have time to choose.

**Accept when** Create one call task per unresolved offer. Use the earliest of 90 staffed minutes after the offer, 30 minutes before closing or one hour before pickup. If already due, prompt staff immediately while open. Outside hours, queue for the next opening. Recheck before calling. One volunteer can claim it. Record who called, when and whether the member was reached, did not answer or the number was invalid. Stop pending calls on a member decision. Keep unresolved cases visible after expiry without promising a released kit. A call cannot accept a swap or extend a hold. Simulate calls in the demo.

SK-047 · §3.2, 6, 8 · A3 · project lead decision

## Deferred with tickets

- **REQ-022** · SK-028 · As a staff member, I want to scan a printed code so I can speed up busy collection times. A valid code finds one unit. Camera permission denial leaves manual tag entry usable. Scanning never checks out without confirmation.
- **REQ-025** · SK-031 · As a member, I want to reserve for several days so I can take a longer project loan. A multi-day request checks every affected interval including closure boundaries and reports conflicts before any partial hold is made.
- **REQ-026** · SK-032 · As a staff member, I want to resolve conflicts on the spot so I can avoid calling a member to cancel. An affected reservation can be cancelled by authorised staff with a reason and a visible notice for its owner. Preserve history and do not silently move it.
- **REQ-045** · SK-051 · As a caller, I want an AI voice agent to answer equipment questions using the same live information that volunteers see and pass unresolved requests to the desk. For the proposed pilot, handle an incoming test call about any catalogued unit. Use the same availability rules and current equipment status as the dashboard. If staff block a unit mid-call, recheck before confirming availability and offer eligible alternatives. Never expose other borrowers or claim a reservation. If live information is unavailable, say so and offer a human handoff. With consent, create one follow-up on the volunteer dashboard even after a retry.

**Roadmap commitment.** The project lead confirmed that a voice agent should handle calls and connect to the live dashboard and the full equipment catalogue. An inbound, information-only pilot with staff handoff is a design suggestion. Outbound automation, account verification, reservations by voice, call storage and provider costs remain open. Volunteers handle calls in the MVP. The website AI adviser remains in scope under REQ-032.

## Approved product additions awaiting release planning

The first release includes handover confirmation, receipts and call outcomes. A separate staff incident report under SK-037 remains unscheduled.

### REQ-031 · Issue a receipt and prepare an incident record

As a volunteer, I want evidence of each handoff and a controlled way to follow up on missing equipment.

**Accept when** Record asset, accessories, condition, due time, terms version, member acknowledgement, staff and timestamp. Record returns and corrections. On overdue equipment, flag staff, pause further lending pending review and retain contact attempts. Only authorised staff can prepare an incident report. Never classify a late borrower as a thief. Keep the separate REQ-015 alert on return over 24 hours late.

SK-037 · §2, 4, 6, 7 · A6 · 20 Dec product extension

### REQ-046 · Check training dates and equipment changes automatically

As a member, I want my existing induction recognised automatically for the equipment I learnt on.

**Accept when** Reuse current training for the exact unit at booking, on changes and at pickup. Require validity through the entire visit. Support a configurable period by equipment type including no fixed expiry. A staff-recorded change of model or operating controls invalidates earlier training for the affected unit immediately. Keep affected bookings visible with a warning. Preserve separate licence verification for the van.

Planned work SK-057.

### REQ-047 · Request induction or renewal and track the staff response

As a member, I want to send my preferred equipment and time to the desk when training is missing.

**Accept when** An explicit request appears once in a separate staff queue, consumes no booking allowance and leaves equipment available. Show status to the member. Staff can record verified training or decline with a reason. Prevent duplicate requests and keep workshops and members isolated. Revoked access must go through staff.

Planned work SK-058.

### REQ-048 · Offer induction appointments and let members choose a time

As a member, I want to select an induction time offered by the workshop.

**Accept when** Allow staff to propose staffed times. Let the requesting member choose one, show the same appointment at the desk and prevent overlapping appointments for one trainer, unit or learner. Keep induction appointments separate from equipment reservations. Choosing a time never grants training.

Planned work SK-059.

### REQ-049 · Show qualifications, reminders and a return to booking

As a member, I want to see my qualifications and finish booking after training without starting over.

**Accept when** Show in-app status updates, renewal reminders within 30 days and training history. Explain automatic booking when the member requests induction for a visit. On completion, recheck eligibility and availability, book the exact requested time once and notify the member with an edit option. If blocked, keep the original preference and offer another opening where possible. Require explicit confirmation for any alternative. Leave training-only requests unbooked. Suggest eligible similar equipment where possible. Keep messaging in the demo and use fictional accounts.

Planned work SK-060.

## Critique of the draft

- The first draft relied on a phone number for a volunteer call and advertised public fees while both supporting tasks were unscheduled. Move SK-033 and SK-044 into the first version. Receiving a call never authenticates a member.
- The agreed desk workflow calls for a blocked next pickup to remain protected. Separate the member’s due time, the one-hour inspection block and the permission to travel.
- The double-booking example on the stages page uses an illustrative subsection. The actual business rules are a list in §4. Keep the heading and the rule meaning together to survive renumbering.
- A late return and an open overdue loan need different handling. A return removes the loan from the desk list, so create a durable follow-up in that same transaction.
- A reservation does not establish custody. A broken or late item can invalidate the next pickup even when two reservations never overlap. Flag the next member without revealing the previous borrower.
- Resolved 21 December. Limiting only simultaneous use would allow someone to reserve many different days. Counting outstanding commitments also lets members book again as soon as they return an item.
- Calendar alarms and push delivery depend on the device. Keep the bell, test browser push on a real device at $0 and record any delivery limits.
- The CSV file creates roster records. Account activation is a separate operator step. A real password reset and mail channel need validation before any real members are onboarded.

## Stage 1 gate

**Approved on 21 December 2026 by the project lead.** The reviewed scope includes the AI equipment adviser, advanced borrowing privileges and automatic replacement offers. The project lead confirmed this release and placed the AI voice agent in a later phase. The demo assumptions A1–A8 remain subject to confirmation with the workshop for real use. The brief and stage checklist were rechecked on the approval date. The estimate was approved separately on 22 December 2026.

[Approved IDs in the backlog](../backlog/backlog.json) · [Approved effort forecast](estimate.md)
