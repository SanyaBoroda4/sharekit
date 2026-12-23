# How a change reaches main

[Task #14](https://github.com/SanyaBoroda4/sharekit/issues/14) tracks SK-005 and delivery requirement DLV-04. GitHub numbers issues and pull requests in one sequence. [Issue #13](https://github.com/SanyaBoroda4/sharekit/issues/13) describes SK-004. [Draft #61](https://github.com/SanyaBoroda4/sharekit/pull/61) contains the proposed changes for that task.

## Reviewing a change

1. Compare the linked task with the proposed behaviour. Check the failure case in the test plan.
2. Open **Checks**. **ShareKit policy** matches the GitHub closing issue and requirement to the branch, PR and conventional commit subjects. **ShareKit tests** checks file names, templates, the dependency schedule and policy examples. It runs the planner and sync tests when present, then checks the app and its desktop and phone layouts.
3. Inspect the diff, especially changes to the checks themselves. Resolve review threads after verifying the response. Only the maintainer decides whether to merge.
4. Check the [active rules for main](https://github.com/SanyaBoroda4/sharekit/rules?ref=refs%2Fheads%2Fmain). The intended rules require an up-to-date PR, passing checks from GitHub Actions and resolved conversations. They block direct pushes, force pushes and deletion with no bypass list. The solo maintainer performs the final review manually. GitHub does not require a second person's approval.

## How to connect work to a task

Start the PR description with a single line such as `Closes #23 · SK-014 · REQ-005 · REQ-012`. Use the real issue number, task key and at least one requirement from the task. For a delivery task use the same format, for example `Closes #14 · SK-005 · DLV-04`.

Each declared ID must have its own heading under **Acceptance and context** in the synced part of that issue. References in estimates, notes and other requirements do not assign work. List only the IDs this PR covers. Mention requirements from other tasks only as examples under `## Evidence`. A reviewer checks whether the actual change meets those requirements.

Include at least one nonempty `## Test plan`, `## Tests` or `## Evidence` section. Describe what you tried and what happened. A heading or a template comment alone is insufficient.

## Reproduce the checks

Run from the repository root with Git and Python 3.

```sh
python -B -m unittest discover -s .github/ci -v
python -IB .github/ci/check_files.py
```

The fixtures include a correctly linked example and a wrong issue number. The latter must be rejected. No test posts an issue or attempts a direct push. To inspect live rules with the GitHub CLI, run `gh api repos/SanyaBoroda4/sharekit/rules/branches/main`.

The checks run on draft and ready PRs against main. A PR created before this workflow lands must be updated with the current main to run it. An edit to the PR body reruns validation. Changes to the linked issue alone do not trigger a fresh run.

## Check the homepage before release

The [workflow](../.github/workflows/checks.yml) puts the app checks in the existing required **ShareKit tests** job. If the app fails to build or a browser test fails, the job fails. No separate branch rule is needed. The job has 15 minutes for the repository checks, dependency installs, app checks and browser tests together.

To repeat the app checks from a clean checkout on Windows with Node 24, run this block in a new PowerShell terminal. It stops at the first failed npm command.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $env:CI = 'true'
    $env:NEXT_TELEMETRY_DISABLED = '1'
    $env:ONNXRUNTIME_NODE_INSTALL = 'skip'
    function Invoke-ShareKitNpm {
        & npm.cmd @args
        if ($LASTEXITCODE -ne 0) { throw "npm $args failed with exit code $LASTEXITCODE" }
    }
    Invoke-ShareKitNpm ci --no-audit --no-fund
    Invoke-ShareKitNpm run typecheck
    Invoke-ShareKitNpm run lint
    Invoke-ShareKitNpm test
    Invoke-ShareKitNpm run build
    Invoke-ShareKitNpm exec --no '--' playwright install --only-shell chromium webkit
    Invoke-ShareKitNpm run test:browser
}
```

On Ubuntu the workflow also installs the browser's system dependencies with `--with-deps`. [Playwright](../playwright.config.ts) starts the production build on loopback port 33207 and shuts it down when the tests end. In CI it ignores the developer's preview address and refuses to reuse an occupied port. The normal [local preview](homepage-design.md#repeat-the-check-locally) can stay on port 3217.

**Failure rehearsal for SK-008.** In a disposable copy, a deliberate change cleared the search for CAM-001 only at phone widths. The build and desktop test passed. The [phone test](../tests/home.spec.ts) expected one result, found 12 and exited with status 1. This caught the problem even with a healthy homepage running on the developer's usual port. The test copy was restored and rebuilt.

The clean checkout uses fictional data and guided search without downloading the optional model. The browser projects cover desktop Chromium, touch-enabled phone Chromium and [phone-sized WebKit](https://playwright.dev/docs/browsers#webkit). Tests run without an AI reviewer or API key. The hosted preview, physical phone, data isolation and rollback still need separate release evidence.

### Turn each confirmed website fault into a test

1. Record the starting state, action and expected result. Use a fixed workshop date for time rules and synthetic equipment tags. Put a rule in a `tests/*.test.ts` file. Put interactions that depend on a browser in `tests/*.spec.ts`.
2. Run the new test against the broken build and check **why** it fails. Fix the code and run the same test again. Keep the test in the PR and run the whole suite. A new test is picked up automatically by `npm test` or `npm run test:browser`.
3. On the PR, open **ShareKit tests**. A failed assertion fails the job. For a browser failure, the workflow keeps a screenshot and a Playwright trace in the run’s **sharekit-browser-failures** artifact for three days. Use only synthetic data on the isolated server. To inspect the downloaded trace locally, run `npm exec --no -- playwright show-trace path/to/trace.zip`. The trace can include page contents and network requests.

The [navigation checks](../tests/navigation.spec.ts) reproduce the loss of selected time after using the home or skip link, a delayed Back undoing a jump from the footer, and a double-click or text drag closing an item. The [phone checks](../tests/phone.spec.ts) start 36 px from the left, pull on the title, photo and grip, interrupt a gesture, and check the time slider. The previous mouse drag missed these failures. Chromium receives emulated finger input, including browser scrolling. WebKit gets a replay of the touch events. That replay checks ShareKit’s response and cannot reproduce Safari’s own gesture recognizer.

The [search and timing tests](../tests/requests.test.ts) use a fixed workshop clock. They check ordinary names, tag prefixes, kit contents, guided examples, earlier shared openings, a camera booked until noon and full-day pickup. The [browser scenarios](../tests/requests.spec.ts) also cover changes in another tab, a date rolling over while the picker is open, an active filter hiding a tag, a long query, keyboard focus and complete adviser conversations. One test advances the browser clock and sends the same resume event as a returning page. Another opens two tabs in the same browser context and checks that a save and a removal survive reload.

### Follow-up checks for the phone preview

The [review of 7c44c51](https://github.com/SanyaBoroda4/sharekit/runs/158959473876) raised nine comments. These checks group the two reports about mixed loan durations together.

| Report | Reproduction and expected result |
| --- | --- |
| [Touch movement](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830344) | WebKit replays a downward pull whose default action cannot be cancelled. The panel still follows the pull. A separate interrupted touch must keep the panel open. |
| [Concurrent edits](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830321) | Hold a save open in one tab, save a different item in another, then release the first. Both items must remain. The list uses [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) when available. Older browsers without locks still refresh on edits but cannot guarantee simultaneous writes. |
| [Partial tags](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830331) and [unknown tags](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830311) | With Photography active, DRL-0 must offer to remove the filter. The proposed blank tag did not reproduce. The old check tested array membership, and the test now also checks ordinary words. An unrecognised tag such as XYZ-001 must never suggest an unrelated available unit. |
| [Mixed loans](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830277) and [applying an offer](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830352) | Pair a full-day laptop with a laser cutter that is busy in the morning. The 12–2 pm opening applies to the cutter. The laptop still needs 9 am pickup. |
| [Earlier opening](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830252) | For a two-hour CAD-001 request at 4 pm in the fixture, 11 am is the nearest earlier opening. A 9 am start would also fit but is farther away. |
| [Tyre repair](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830283) and [ranking](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5038830292) | Ask about a car puncture and check that the response avoids bike advice. Pass a high-scoring fourth or later match to a broad search and check that it appears in the first three. |

### Short check on a physical iPhone

Record the commit, iOS version, browser, date and outcome. Keep the result separate from automated tests. Use the same signed-in preview throughout.

1. From a messaging app, choose **Open in Safari**. Sign in to Vercel if needed. Confirm that **Northfield Workshop** appears. The **Install** control explains the steps. In [Safari’s Share menu](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios), choose **Add to Home Screen**. If it is hidden, select **Edit Actions**. Turn on **Open as Web App** if offered, then **Add**. Launch the icon. Check that ShareKit opens and record any new sign-in prompt.
2. Type Camera with the keyboard open. Tap the arrow, open the mirrorless kit, then open the time picker. Swipe right from near the left edge once for details and once more for results. The selected camera, search and scroll position should remain. Repeat using the visible buttons.
3. Reopen the camera. A short pull should settle back. Pull down on the photo or title at the top to close. Scroll the panel and try the grip. Verify ordinary scrolling, the slider and a cancelled swipe independently. Repeat from the Home Screen icon.
4. Tap the heart in the header to open **Saved equipment**. Swipe right from the left edge over the list, even if it is empty. Check that you return to the same search, filters and scroll position. Repeat with a saved item open. The first swipe should return to Saved and the second to the catalogue. Try the Back arrow beside the heading as well.
5. From the homepage open **Menu → Workshop info** and tap **×** once. The homepage should reappear immediately. Repeat from Saved with **How it works** and **Add to Home Screen**. Swipe right from the left edge to return to Menu, reopen the information and use **×** to get straight back to Saved.

### Navigation and catalogue coverage

The [browser checks](../tests/paths.spec.ts) open each header, menu, workshop and footer destination, all three featured images and every card in each category. They compare the displayed tags with the fixture, check focus on return, exercise all assistant shortcuts and follow-ups, and test cancelling, applying and resetting filters. They also delay browser history while a new panel opens. The [phone tests](../tests/phone.spec.ts) distinguish a one-step swipe from closing the entire group of panels. Run these checks with the regular browser suite.

### Checks added after the first review of [draft #65](https://github.com/SanyaBoroda4/sharekit/pull/65)

The [first GitHub run](https://github.com/SanyaBoroda4/sharekit/actions/runs/51347578374) passed 94 repository tests, 8 app tests and 20 Chromium checks. A separate phone-sized WebKit run caught a real timing problem. Typing CAM-001 before the app scripts loaded left 12 cards on screen. The [regression test](../tests/home.spec.ts) holds the scripts, enters the tag and presses Enter. Once the scripts load, only the camera should remain. This also failed in Chromium before the fix.

| cubic finding | How the fix was checked |
| --- | --- |
| [Keyboard navigation](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5033448393) | Follow the skip link by keyboard. The catalogue receives focus and its heading gains a visible outline. |
| [Guided search](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5033448377) and [flooring](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5033448425) | Both jewelry spellings lead to the camera question. The flooring example returns no equipment. |
| [Kit timing](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5033448412) | The six-hour Friday fixture has a tent from 9 am and a stand from noon. Neither can cover the other’s six-hour slot. The [test](../tests/adviser.test.ts) checks each item and the pair. |
| [Body size](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5033448404) | Send JSON in two chunks without a length header. The adviser accepts 4,096 bytes and rejects 4,097 before parsing. |
| [Interrupted setup](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5033448368) | A simulated write failure after ten bytes left a broken configuration file before the fix. With temporary files and a rename, the retry verified all five files. |
| [Windows checks](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5033448323) | A deliberately missing npm script stopped the PowerShell block before the next step. |

### Check the Northfield examples on the hosted preview

The [second round of fixes](https://github.com/SanyaBoroda4/sharekit/commit/60c7e0db24e9d573eed3fbf7476598865ef47340) passed [94 repository tests, 16 app tests and 26 Chromium checks](https://github.com/SanyaBoroda4/sharekit/actions/runs/51374733808). [cubic's follow-up](https://github.com/SanyaBoroda4/sharekit/runs/158728648910) reported no new issues in the three changed files.

| What cubic found | How to reproduce the check |
| --- | --- |
| [A schedule could lose or move a booking without failing the test](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5034978288) | [The fixture test](../tests/northfield.test.ts) compares the full list of tags, dates, start times and end times with the catalogue for a fixed workshop morning. A different end time must fail even if the booking count stays the same. |
| [A repair request](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5034978299) and [a moving request](https://github.com/SanyaBoroda4/sharekit/pull/65#discussion_r5034978316) returned no match | Use guided search without the optional model. “My jeans ripped” should suggest a sewing machine. Start a new question with “moving bulky furniture” and check the van suggestion and its training and licence requirements. [The adviser tests](../tests/adviser.test.ts) cover both phrases. |

For each release check, use the Preview deployment linked to the draft's current commit. Compare its Git revision with the head of the pull request. A successful build alone cannot confirm the right version is on the phone.

1. Open that preview in Safari on an iPhone. Record the device, iOS version, Git revision and date. Use fictional examples only.
2. With the phone keyboard open, type “Camera”. Check that the orange arrow is clear of any floating menu. Tap it once. The keyboard should close and the four results should come into view. Repeat using the keyboard's search key. Then search for CAM-001 on a future open date. Check that 10–11 am is booked and noon–1 pm is available. Try typing while the page is still loading.
3. Open VAN-001 and choose the next opening. Check that it covers 9 am to 6 pm and both borrowing conditions are readable without sideways scrolling. Check VID-003 shows an outstanding return.
4. Repeat both guided searches above. Check that tapping in the question field gives one rounded focus indicator. Verify the [other workshop examples](homepage-design.md#northfield-community-makerspace-sample-inventory) as needed.

An iPhone test showed a floating menu next to the arrow. This draft uses [Vercel's branch setting](https://vercel.com/docs/vercel-toolbar/managing-toolbar) to turn off the review toolbar for new previews. Earlier deployment URLs retain their original settings. The [browser test](../tests/home.spec.ts) checks both ways to submit, the size of the phone buttons and focus on the results. It cannot reproduce the real iOS keyboard or a hosted toolbar.

Keep phone results separate from browser simulations. The visitor preview has no database. A release with persistent data still needs evidence of separate environments, migration and rollback.

## Automation boundaries

- Follow `codex/sk-NNN-issue-N-topic` for new work. Older names such as `codex/sk-004-github-sync` still include a stable task ID. The optional numeric issue belongs immediately after the task key and must match. Use the same convention for a corrective PR or revert.
- The commit check uses the two revisions from the same GitHub event and skips merge commits. The live head must still match. An updated main requires a fresh run.
- The tests compare both Dependabot and cubic settings with reviewed copies, including YAML indentation. A change to either file requires inspection, even for formatting. Review the corresponding test changes before accepting a new baseline.
- Dependabot updates use GitHub's bot identity, a Dependabot branch and the `chore(deps)` prefix. They still need tests and review. Weekly Actions version checks begin once the configuration reaches main. Add npm coverage alongside the first package manifest.
- GitHub secret scanning and push protection cover supported patterns. File checks also flag tracked local credentials by name. Use synthetic data and inspect the diff for anything these checks miss.
- `cubic.yaml` describes review preferences. It grants no access. Confirm the app installation and a real review on the current revision separately. Automated approval, automatic fixes and automatic thread resolution are disabled in this configuration.
