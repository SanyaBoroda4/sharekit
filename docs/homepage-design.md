# ShareKit · First visitor test

The first decision belongs to the visitor. Search by tool name or asset tag, explore the pictures, or ask for help with a project. Anyone can browse. The demonstration uses fictional equipment and sample times. Saving a favorite keeps a type of equipment in the current browser. No account, booking, payment, member data or notification is involved.

## Try it without coaching

| Give a tester this goal | What to observe |
| --- | --- |
| “I need camera CAM-001 tomorrow morning.” | Can they search by tag, pick an open date and see that 10–11 am is booked? Can they find the noon opening without checking another camera? |
| “My ring photos have reflections. I already have a phone.” | Try the first sentence alone in **Ask AI**. Does the follow-up make sense? The answer should include the light tent and phone stand, with a shared time checked by ShareKit. |
| “I tore my pants and need to repair the seam.” | Does the local model surface the sewing machine without needing its name? |
| “I want to keep a tool for later.” | Can they save it and reload? Ask whether they believe it is now reserved. If they do, improve the wording. |
| “Show me the tools available for my whole visit.” | Can they set both hours, use **Filters**, clear a failed search and get back to the catalogue? |

Record the first click, time to an answer, mistakes and what the tester thought would happen next. Use a phone as well as a laptop before accepting the final member flow. The first automated checks use Chrome at desktop and phone sizes.

## Why it looks and works this way

I used public book chapters, a publisher overview, agency case studies and research articles. These are design inputs. The workshop brief and approved requirements govern policy.

| Source | Choice to test in ShareKit |
| --- | --- |
| [David Siren Eisner, Product Design Engineering, 2026 sample chapter](https://rosenfeldmedia.com/sample-chapter-product-design-engineering/) | Test the working interface with long names, unavailable units and small screens while it is still cheap to change. |
| [Josh Clark and Veronika Kindred, Sentient Design, 2026 sample chapter](https://rosenfeldmedia.com/sample-chapter-sentient-design/) | Keep search and date controls visible. A conversation can lead straight to usable equipment cards. |
| [Ben Callahan, Maturing Design Systems, publisher overview](https://www.smashingmagazine.com/2026/12/maturing-design-systems-pre-release/) | Reuse availability labels, buttons and dialogs. Keep shared rules small until another screen needs them. |
| [Instrument, Oura](https://www.instrument.com/work/oura-smart-ring) | Group navigation by visitor intent. A visitor can find a familiar tool or learn how borrowing works before signing in. |
| [Work & Co, AI Should Think With You](https://work.co/news/ai-should-think-with-you/) and [VistaPrint](https://work.co/clients/vistaprint/) | Test known tools and vague projects separately. Compare the first useful click on a small screen for each. |
| [BASIC/DEPT®, Patagonia](https://www.basicagency.com/case-studies/patagonia-ecommerce-website) | Use a working responsive prototype. Test realistic products, spacing, images and controls together. |
| [Nielsen Norman Group, site AI guidance](https://www.nngroup.com/articles/site-ai-chatbot/) and [Baymard, product lists](https://baymard.com/blog/product-listing-page-plp-ux) | Give the assistant a specific purpose, keep a search fallback and show comparable equipment images. |

## What is real in this preview

### Northfield Community Makerspace sample inventory

The [business brief](https://modern-engineering-pathway.vercel.app/exercise/brief) calls for about 120 items, 180 members, six staff and volunteers, a van and two cargo bikes. The [inventory](../lib/gear.json) has 120 active tags across 39 types, including a single laser cutter. Rooms, shelf names, kit contents and schedules are fictional. Try searching for “photo studio”, “fabrication lab” or an exact tag.

### Mobile catalogue · [SK-011 / #20](https://github.com/SanyaBoroda4/sharekit/issues/20) · [REQ-002](requirements.md#req-002--brief-31)

Search by name or choose a category to see each item's description, location and individual tags. Choose a tag to check that unit for the full visit. Choose the equipment name to compare matching units. A missing photo leaves a labelled fallback.

At 360 px, search for “mirrorless” and select CAM-001. Pick the second open date from 10 am to noon. The camera is booked. Its next opening runs from noon to 2 pm. “Available only” hides busy units until you clear that filter.

CAM-006 is an extra retired example kept in the fictional inventory. It never contributes to counts, suggestions, kits or next openings. Search for it and clear the empty result to resume browsing. The [browser checks](../tests/mobile-catalogue.spec.ts) cover this flow. The [inventory tests](../tests/inventory.test.ts) also cover retiring the last tag of a type.

### Other examples

| Try this | What to check |
| --- | --- |
| CAM-001 and CAM-005 | The first camera has a 10 am to noon conflict. The fifth is in maintenance on the second open date. Both live in the photo studio. |
| VAN-001 and BIK-002 | The van needs training and a staff-verified licence. The next full day runs from 9 am to 6 pm. The cargo bike uses hourly slots and has a maintenance day. |
| LSR-001 and CIR-002 | The laser stays in the fabrication lab. Both items need induction. Availability alone cannot establish eligibility. |
| VID-003 and SND-003 | An outstanding return and maintenance both prevent a suggestion of a new opening. No borrower identity appears. |

The preview assumes full days for the van and general-purpose laptops. Other items are hourly. Storage, operating details and which power tools require induction are sample data for review. No booking, payment, training approval or licence verification is performed here.

The [desk fixture](../tests/fixtures/northfield.ts) assigns the same anonymous schedule to 180 synthetic member IDs for a fixed Monday morning. Six fictional staff and volunteers, an open loan, a return over 24 hours late and a November reporting example cover desk scenarios. The [checks](../tests/northfield.test.ts) verify membership limits and induction records. These fixtures stay outside the web app. They do not create accounts, send messages or connect to a database. Staff screens, reports and real booking enforcement have their own tickets.

### Preview limits

- **Catalogue.** There are 39 equipment types and 120 distinct physical tags in the fixture. Images are AI-generated illustrations of fictional items. They cannot establish tool specifications. The availability function checks every hour of the requested interval against synthetic booking and maintenance data. A booking ending at noon permits a noon pickup. The sample schedule is relative to the preview date and can change after a reload on another day.
- **Optional advice.** The server compares a short question with equipment names, descriptions and example uses using [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2). Curated rules handle common kits and follow-up questions. The local model can misunderstand a goal. It has no ability to book, set prices or see member records. Fees and training need a desk check. Use the time picker for exact times. Weekdays with morning or afternoon are supported as simple hints.
- **If AI is unavailable.** The interface labels guided search. A missing model, busy server, timeout or failed request leaves the catalogue usable. The local demonstration runs on one computer. Public around-the-clock access, hosted Gemma evaluation, real availability and full conversational coverage remain separate work.
- **Traceability.** Local test page for [SK-008 / #17](https://github.com/SanyaBoroda4/sharekit/issues/17). It explores parts of [REQ-002, REQ-003, REQ-020 and REQ-032](requirements.md). A Vercel preview, environment isolation and downstream acceptance still need their own evidence. This page closes no ticket.

## Try the visitor features · REQ-003, REQ-020 and REQ-032

Use fictional examples. The following are visitor design choices for the preview. The [browser checks](../tests/visitor.spec.ts) cover the controls and [kit checks](../tests/kit.test.ts) cover the shared time.

1. Type Camera. Up to three photo suggestions show availability for the selected time. Use the arrow keys and Enter to open a suggestion, or submit without highlighting one to see all results. Escape dismisses suggestions and keeps the text.
2. From results, open an item and its date picker. Browser Back and a left-edge swipe return one step at a time. Try Forward. Tap **×** to close all open panels and return to the page underneath. The same rule applies to Menu and the assistant. Check the search, filters, applied time, scroll position and focus. The page keeps panel details in memory for this visit. It does not add typed searches to the address.
3. Pull down from the photo or title at the top of equipment details. The handle works even after scrolling. Short or interrupted pulls should settle back. Slide the categories horizontally and scroll long descriptions normally. Close and Escape remain available. Repeat with reduced motion enabled.
4. Look up CAM-001 for a future open day from 10 am to noon. Drag either end of the visit or choose **From** and **Until**. Green shows individual hours. The count checks the same physical units for the entire visit. Use Shift and the left or right arrow to move a whole visit by an hour. Only the noon start clears that camera’s morning booking. Daily loans keep the full-day selector.
5. With CAM-001 available, look for a tripod and LED panels. [Curated kits](../lib/kit.ts) use one available physical tag per type for the whole interval. Save kit adds the equipment types to favorites. It creates no reservation and cannot establish eligibility.
6. Reopen the empty search field to see up to three recently viewed types. The full row below the catalogue keeps up to six unique equipment types in this browser. Clear history leaves favorites intact.
7. Tap Install beside Northfield Workshop on a phone, or find Add to Home Screen in the menu or footer. In [Safari on iPhone](https://support.apple.com/guide/iphone/iphea86e5236/ios), use Share, Add to Home Screen and Open as Web App if available. Test the installed icon on a real device. The preview may require Vercel sign-in. The app uses the network and does not cache an offline copy of availability.

## Try the transitions · REQ-020

Open the mirrorless camera from its picture in the grid. The picture moves into the detail panel in 280 ms. Close it to see the 155 ms return. Try pressing Escape during the opening and type a new search immediately. The close action should restore focus without waiting for the animation. Switch categories quickly, save an item and try Ask AI. Then repeat with reduced motion enabled on the device. Search should always respond as you type.

The first motion test found no connection between the card and the panel. An early version delayed keyboard input until the exit finished. The final version closes the live dialog immediately and animates a temporary, non-interactive copy. The tests also caught a pending adviser request surviving dismissal and a difference between the visible and accessible names of the save button. The browser checks cover these cases at desktop and phone sizes. Confirm touch response on a physical phone separately.

For a performance check, start a fresh Chrome session and record the first camera opening, several repetitions and quick category changes. Inspect the intervals between animation frames. The first opening was slower with full-screen blur and a large animated shadow. A translucent backdrop and a smaller shadow kept the same photo movement with less work. These observations are local to the test computer.

**Keyboard check.** Search and Ask AI previously showed a rectangular focus outline inside a second rounded outline. Click in either field and look for one rounded ring. Type a word and press Tab. The next button should have its own focus indicator. Shift+Tab should restore the ring around the field. The [browser checks](../tests/home.spec.ts) repeat this on both layouts.

## Repeat the check locally

Use Node 22.14 or newer and Chrome. From the folder with package.json run `npm ci`. Optional `npm run setup:adviser` downloads the pinned, verified model files into the ignored .models folder from Hugging Face. They never go into Git. Once installed, the prototype matches questions locally. Use only fictional examples.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. Start the preview with `npm start -- --port 3217` and run `npm run test:browser` in another terminal. The preview binds to [this computer](http://127.0.0.1:3217). For active development use `npm run dev -- --port 3217` after stopping the preview. To test an isolated build, follow the [CI instructions](repository-checks.md#check-the-homepage-before-release).

The first tests failed because the catalogue and later time-selection helpers did not yet exist. A trial question about flooring also triggered the ring-photography flow. The revised rule checks the whole word in a photography context. Regression tests exercise these cases along with exact-tag availability, closed days, guided fallback and favorite persistence.
