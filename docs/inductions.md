# Inductions and returning to a booking

[EP-11](https://github.com/SanyaBoroda4/sharekit/issues/82) follows [training and licence checks](booking.md). These are fictional workshop settings for a protected demo. The separate release estimate remains unchanged.

## Try the member and desk views

1. Search for LSR-001, open the laser cutter and sign in as Member. Choose the next open day from 10 am to 5 pm. The green hours show when equipment is free. **Request induction** sends a preference to staff without holding equipment or using a booking place. A successful request opens **My training** on its own page. The request stays there when you browse or book another item.
2. In the same browser choose **My equipment → Switch account → Admin → Schedule & training**. Find the learner under **Training requests**. Offer up to three one-hour sessions at the training desk. These appointments are separate from equipment use.
3. Switch back to Member and open **My equipment → My training**. Expand **My qualifications** for training history and renewal dates. Choose a session. Neither the appointment nor waiting grants access.
4. In the fictional exercise, simulate the completed induction. As Admin open the request and choose **Record completed induction → Confirm training**. Staff can also decline with a reason. Record a grant only after verifying completion for the correct person, tag and model.
5. As Member open **My training** and select **Continue booking**. Check the interval and confirm separately. For the conflict case, schedule maintenance over the preferred hours first. The member must accept an alternative and confirm again. Neither a request nor a training grant guarantees availability.
6. As Admin select LSR-001 under Equipment. Expand **Model & renewal settings**. Enter a fictional model, acknowledge the impact and choose **Require new induction**. The previous reservation remains visible with a warning. Pickup fails until staff verify fresh training.

## Policy choices

[The brief](https://modern-engineering-pathway.vercel.app/exercise/brief) requires trained members for restricted equipment. It leaves renewal intervals to the operator. The demonstration starts with 12 months for the laser cutter, cargo van, circular saw, mitre saw and router, and 24 months for jigsaws and electric hand planers. Staff can select 6, 12, 24 or 36 months or no fixed expiry. A workshop must decide its own policy before real use.

An interval change applies to new grants of that type. Previously recorded dates remain intact. The validity date includes the entire Eastern calendar day and must cover the end of the visit. Grants cannot transfer across units. A new tag starts without grants. When a unit keeps its tag, explicitly record changes to its model or controls. This advances the version immediately, including for grants without fixed expiry. Revocation takes precedence. Van licence verification and staff review of laser materials remain separate.

Notifications appear in ShareKit. Training updates and the next 30 days of renewals appear in the member view. A grant for another unit is never inherited. Where available, the planner can suggest a different eligible unit or a vinyl cutter specifically for vinyl work. Dates and conflicts are checked again before the reservation is saved.

## Rehearsal

Use the disposable database runner in [the booking guide](booking.md). The four induction SQL fixtures run during rehearsal, followed by a two-session race for one trainer. The [browser tests](../tests/induction.demo.ts) exercise grants, changed models, declines, appointments and a newly occupied preferred time. The first conflict rehearsal left a stale prompt after an alternative reservation. The regression test now requires that prompt to disappear.

Use fictional accounts only. The protected preview uses a separate database and a branch-specific login restricted to the demo functions. No live membership account, external message or real booking is involved.
