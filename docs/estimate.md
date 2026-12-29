# ShareKit | 03 · Effort forecast

**Approved by the project lead on 22 December 2026 · SK-003 · DLV-02.** Allow **174 active hours for delivery** and **35 hours for unexpected work**, or **209 hours after planning**. The full estimate is **215 hours** including the original six-hour planning allowance. The previous draft was 149 hours. The [frozen baseline](../backlog/baseline.csv) records the task estimates used for comparison with actual work.

[Peter’s stages](https://modern-engineering-pathway.vercel.app/exercise/stages) · [Backlog](../backlog/backlog.json)

## What changed

The approved 40 product requirements and 46 MVP tickets are unchanged. Thirteen estimates increased by 43 hours in total. The added time covers existing work such as the interactive timeline, catalogue images, automatic checks, the volunteer dashboard, adviser tests and review. The reserve increased by 23 hours. The original 137 hours plus 12 hours of reserve formed the earlier forecast.

Use hours because one developer can compare them with recorded work. Assume an experienced developer assisted by Codex, reusing components and database rules. AI can draft examples, tests and repeated code. Include human time for decisions, explanation, review, debugging and hands-on testing. Log unattended runs separately. There is no elapsed delivery date implied by these hours.

**Why reserve 35 hours?** Twenty-one of the 46 tickets have low confidence and account for 114.5 active hours. Allow roughly one extra day for every five planned days for provider limits, real device failures, access rules and integration fixes. Apply that 20% allowance only to the 174 delivery hours. Round up once. These are planning assumptions. The reserve does not create extra tickets or pay for services.

**What the adviser trial changed.** In the experiment, requiring an optional light hid an available kit. SK-038 now budgets for the workshop’s rules and a real API test alongside the conversation. SK-050 covers the live desk, prioritised actions and recovery. The recorded design limits that estimate to the approved desk workflows.

## MVP by work area

| Work | Tasks | Active hours |
|---|---:|---:|
| EP-01 · Scope and engineering design | 3 | 6 |
| EP-02 · Build the delivery pipeline | 5 | 16 |
| EP-03 · Identity, demo and catalogue | 9 | 45 |
| EP-04 · Reservation integrity | 10 | 35.5 |
| EP-05 · Staff desk and reports | 13 | 51.5 |
| EP-06 · Usability and review | 3 | 12 |
| EP-09 · Borrower contact and breakdown response | 3 | 14 |
| **MVP work** | 46 | **180** |
| Reserve · 20% of 174 delivery hours, rounded up | — | 35 |
| **Total including reserve** | — | **215** |

## Changes since the previous forecast

| Task | Earlier hours | Revised hours | Basis |
|---|---:|---:|---|
| SK-004 | 2.5 | 4 | 2 h for the issue and project adapters, 1 h for permissions and 1 h for replay, update and recovery checks. |
| SK-005 | 2 | 3 | 1 h each for repository rules, required checks and proving that a failed check blocks a merge. Verify what the free repository permits. |
| SK-007 | 3 | 4 | 2 h for reviewer and status automation, 2 h to test a finding, a response and a second revision. Exclude waiting for a bot. |
| SK-008 | 2.5 | 3.5 | 2 h for preview and live routing, 1.5 h to prove separate data and deployment access. |
| SK-009 | 3 | 5 | 2 h for roles and database policies, 3 h for cross-account denial, stale access and session tests. |
| SK-011 | 2 | 10.5 | 2 h for catalogue search, 2 h for a consistent product view and image pipeline, 6.5 h for one white-background image per type. Assume 39 types at 10 active minutes each, including source checks and alt text. Time the first three. |
| SK-014 | 3 | 5 | 2 h for the allocation constraint, 1 h for translating conflicts and 2 h for concurrent booking and maintenance tests on the migrated database. |
| SK-017 | 2.5 | 7.5 | 2.5 h for the booking flow, 2 h for the availability timeline, 1.5 h for anonymous overlapping selections and 1.5 h for multi-session and disconnect checks. |
| SK-025 | 2 | 6 | 2 h for the phone flow, 2 h for keyboard and tablet checks and 2 h to test both demo roles and time the desk handoff. Individual feature tests stay with each ticket. |
| SK-026 | 1.5 | 3 | 1 h each to rehearse deployment, rollback and access from a clean browser. |
| SK-027 | 1.5 | 3 | 1 h each to reconcile time and costs, link decision and review evidence, and validate the manifest. |
| SK-038 | 6 | 12 | 2 h for the free Gemma API and metering trial, 3 h to map goals to required equipment, 3 h for conversation and fallback, 2 h to integrate availability and fees and 2 h for new requests and failure tests. Reuse the shared schedule. |
| SK-050 | 6 | 14 | 4 h for the live volunteer view, 3 h for delayed-return actions, 3 h for event updates and recovery, 2 h for accessibility and polish, and 2 h for the two-borrower walkthrough. Reuse the inspection and notification services. |

## How to check the numbers

Run `python -B scripts/plan.py` in the project folder to check the estimate against the tickets and simulate a second issue sync. Run `python -B scripts/plan.py --forecast` to regenerate the tables above. Try `python -B scripts/plan.py --show SK-038` to see how the adviser estimate, story and acceptance criteria travel together to Stage 4. These commands work offline.

High confidence (H) means familiar and isolated. Medium (M) means a dependency must work first. Low (L) includes uncertain service access, coordination between devices, security-sensitive work and unmeasured production effort. Each ticket includes its normal tests and review. The final walkthrough tests the integrated product.

## MVP tickets

| Key | Epic | Task | Hours | Confidence | Covers |
|---|---|---|---:|:---:|---|
| SK-001 | EP-01 | Review scope and eight assumptions | 2 | H | DLV-01 |
| SK-002 | EP-01 | Compare designs and reproduce the database race | 3 | M | DLV-02, REQ-005, REQ-006 |
| SK-003 | EP-01 | Freeze estimates and assumptions | 1 | H | DLV-02 |
| SK-004 | EP-02 | Sync issues and test a second run | 4 | M | DLV-03 |
| SK-005 | EP-02 | Protect main, add templates, CI and dependency checks | 3 | M | DLV-04 |
| SK-006 | EP-02 | Connect a ticket to a draft PR | 1.5 | M | DLV-05 |
| SK-007 | EP-02 | Prove review and status automation on two revisions | 4 | L | DLV-06, DLV-03 |
| SK-008 | EP-02 | Prove separate preview and deployment paths | 3.5 | L | DLV-07 |
| SK-009 | EP-03 | Provision roles and enforce data access | 5 | L | REQ-001, REQ-019 |
| SK-010 | EP-03 | Seed isolated reviewer workspaces | 3.5 | L | REQ-021, REQ-001 |
| SK-011 | EP-03 | Search the mobile catalogue | 10.5 | L | REQ-002 |
| SK-012 | EP-03 | Preview and import a member list | 2 | M | REQ-018 |
| SK-033 | EP-03 | Public availability and fee information | 2 | M | REQ-027 |
| SK-034 | EP-03 | Verify membership and carry a selection through signup | 4 | L | REQ-028 |
| SK-035 | EP-03 | Apply progressive borrowing privileges | 4 | M | REQ-029 |
| SK-038 | EP-03 | Recommend available equipment with an AI adviser | 12 | L | REQ-032 |
| SK-044 | EP-03 | Require a contact number when applying to borrow | 2 | M | REQ-038 |
| SK-013 | EP-04 | Define local opening times and date boundaries | 2 | M | REQ-004, REQ-007 |
| SK-014 | EP-04 | Enforce one schedule for loans and blocks | 5 | M | REQ-005, REQ-012 |
| SK-015 | EP-04 | Serialise the cap and idempotent retries | 2.5 | M | REQ-006, REQ-005 |
| SK-016 | EP-04 | Grant, revoke and recheck training and licence | 2.5 | M | REQ-008, REQ-009 |
| SK-017 | EP-04 | Show availability and create a booking | 7.5 | L | REQ-003, REQ-004, REQ-005, REQ-006, REQ-007 |
| SK-018 | EP-04 | Move and cancel safely | 2 | M | REQ-010, REQ-006 |
| SK-036 | EP-04 | Check combined replacement value at reservation and handoff | 4 | L | REQ-030 |
| SK-039 | EP-04 | Save a selection and notify when capacity returns | 2 | M | REQ-006, REQ-033 |
| SK-040 | EP-04 | Replace a future booking safely at the desk | 4 | L | REQ-006, REQ-024, REQ-034 |
| SK-048 | EP-04 | Quote and reserve eligible weekend equipment | 4 | L | REQ-004, REQ-005, REQ-006, REQ-009, REQ-042 |
| SK-019 | EP-05 | Maintain the inventory and safety holds | 2.5 | M | REQ-011, REQ-012 |
| SK-020 | EP-05 | Check out and track custody | 2 | M | REQ-013, REQ-014, REQ-008, REQ-009 |
| SK-021 | EP-05 | Check in and flag very late returns | 2 | M | REQ-014, REQ-015 |
| SK-022 | EP-05 | Show reminders and export calendar alarms | 2 | M | REQ-016 |
| SK-023 | EP-05 | Aggregate monthly use and safe export | 2.5 | M | REQ-017 |
| SK-024 | EP-05 | Expire identifiers without losing aggregates | 1.5 | L | REQ-019, REQ-017 |
| SK-029 | EP-05 | Opt-in background notifications | 5 | L | REQ-023 |
| SK-030 | EP-05 | Book at the desk with the member’s consent | 2 | M | REQ-006, REQ-024 |
| SK-041 | EP-05 | Send a receipt after confirmed consent | 3 | L | REQ-035 |
| SK-042 | EP-05 | Sign and confirm on either device with one handover record | 6 | L | REQ-013, REQ-024, REQ-028, REQ-034, REQ-035, REQ-036 |
| SK-043 | EP-05 | Check in by phone or at the desk and alert the volunteer | 5 | L | REQ-013, REQ-036, REQ-037 |
| SK-049 | EP-05 | Protect the weekend van inspection and next pickup | 4 | L | REQ-005, REQ-012, REQ-014, REQ-043 |
| SK-050 | EP-05 | Coordinate a delayed van return from the staff dashboard | 14 | L | REQ-014, REQ-015, REQ-016, REQ-043, REQ-044 |
| SK-025 | EP-06 | Test with phone, keyboard and narrow viewport | 6 | M | REQ-020, REQ-021, DLV-07 |
| SK-026 | EP-06 | Rehearse deploy, rollback and clean reviewer access | 3 | M | DLV-07, REQ-021 |
| SK-027 | EP-06 | Reconcile costs, decisions, time, access and manifest | 3 | M | DLV-08 |
| SK-045 | EP-09 | Hold a suitable replacement and honour the original price | 6 | L | REQ-005, REQ-006, REQ-012, REQ-029, REQ-030, REQ-036, REQ-039 |
| SK-046 | EP-09 | Warn affected members by account, email and permitted push | 3 | L | REQ-023, REQ-040 |
| SK-047 | EP-09 | Schedule one volunteer call before a replacement expires | 5 | L | REQ-038, REQ-041 |

## Assumptions to test early

- **Pipeline.** Run the sync twice, show a review on a changed revision and verify deployment separation. Review the forecast if the five delivery pipeline tasks exceed 16 hours.
- **Equipment.** The draft has 120 tagged units sharing 39 image references. Use a common image only for visually identical units. Confirm image rights, accuracy and accessible descriptions. Time the first three images before extrapolating.
- **Shared services.** SK-035 and SK-036 supply eligibility and value checks to SK-045. SK-040 covers desk replacement and rollback. SK-042 covers the shared consent screen, switching devices and replay protection. SK-043 reuses arrival status. No new entrance kiosk is assumed.
- **Schedules.** SK-048 and SK-049 assume reuse of opening times, booking limits and the inspection block. Revisit SK-031 if it enters scope. SK-039 reuses saved selections, the booking count and inbox.
- **Messaging.** SK-041 and SK-046 reuse the same inbox, simulated demo mail and permitted push. SK-047 handles the staffed call deadline. Verify reminder recovery on a real device. Real sender setup and site-specific legal or insurance requirements remain uncertain.
- **Review.** A separate member and admin walkthrough is included. Check the 49 planned scenarios against a running build. The database experiment and model trials supply planning evidence only.

## Outside the MVP total

Deferred work totals 24 hours. The future voice pilot includes a controlled call, live availability lookup, staff handoff and failure checks, four hours each. It excludes a public phone number, production calling and provider onboarding.

| Key | Epic | Task | Hours | Confidence | Covers |
|---|---|---|---:|:---:|---|
| SK-028 | EP-07 | Scan a tag with the camera | 2 | M | REQ-022 |
| SK-031 | EP-07 | Multi-day calendar | 4 | L | REQ-025 |
| SK-032 | EP-07 | Audited staff resolution | 2 | M | REQ-026 |
| SK-051 | EP-07 | Pilot an AI voice agent with live equipment status and staff handoff | 16 | L | REQ-045 |

The four-hour expanded incident report remains unscheduled. Basic receipts and follow-up are already included.

| Key | Epic | Task | Hours | Confidence | Covers |
|---|---|---|---:|:---:|---|
| SK-037 | EP-08 | Issue a receipt and prepare an incident record | 4 | M | REQ-031 |

## Engineering follow-ups

These five unscheduled tasks share one parent. The provisional 16 hours sit outside the approved 215-hour estimate. The parent summarises the same hours. Existing work on tests, automated reviews and deployments stays with its original tickets.

| Key | Epic | Task | Hours | Confidence | Covers |
|---|---|---|---:|:---:|---|
| SK-052 | EP-10 | Compare guided and AI equipment advice on repeatable examples | 4 | M | DLV-09 |
| SK-053 | EP-10 | Verify each change against the revision that was actually tested | 3 | M | DLV-10 |
| SK-054 | EP-10 | Turn confirmed bugs into permanent regression tests | 2 | M | DLV-11 |
| SK-055 | EP-10 | Track AI usage and enforce the zero-spend limit | 3 | M | DLV-12 |
| SK-056 | EP-10 | Generate a trace from each requirement to its release evidence | 4 | M | DLV-13 |

## Baseline and actual time

On 22 December 2026 the project lead accepted the 215-hour estimate. The 46 MVP task estimates total 180 hours. Keep the 35-hour reserve separate. Stage 4 reads the same backlog. Compare actuals with the frozen figures and record the reason for any later forecast change.

The six planning hours are a prior allowance for SK-001 through SK-003. The time log has no verified historical duration for that work. Leave it unknown. Do not turn commit timestamps or model runtimes into active work. From the first implementation ticket, log actual active minutes, waiting minutes, work performed and variance by ticket. After SK-004 through SK-006 compare the measured work with the 8.5 hours allocated and revisit the remaining forecast. Record the variance by epic, costs and significant misses in the review manifest.

## Equipment induction follow-up

These 21 hours are a separate planning estimate outside the approved MVP and its reserve.

| Task | Epic | Summary | Hours | Confidence | Requirement |
|---|---|---|---:|---|---|
| SK-057 | EP-11 | Check training dates and equipment changes automatically | 6 | M | REQ-046 |
| SK-058 | EP-11 | Request induction or renewal and track the staff response | 5 | M | REQ-047 |
| SK-059 | EP-11 | Offer induction appointments and let members choose a time | 5 | M | REQ-048 |
| SK-060 | EP-11 | Show qualifications, reminders and a return to booking | 5 | M | REQ-049 |
