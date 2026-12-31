# ShareKit · Ticket sync

[SK-004](https://github.com/SanyaBoroda4/sharekit/issues/13) · DLV-03 · [Stage 4](https://modern-engineering-pathway.vercel.app/exercise/stages) · [Requirements](requirements.md) · [Estimate](estimate.md)

The [backlog](../backlog/backlog.json) generates eleven parent issues and 60 tasks. Of those tasks, 46 are in the MVP, four are deferred and ten are unscheduled. The parent totals summarise their children. The 35-hour reserve is held separately in the estimate. Each task includes its source IDs, acceptance checks, estimate and confidence.

Backlog version 19 adds EP-11 and SK-057 through SK-060 for inductions. Use version 19 or later for sync.

EP-10 groups five follow-ups inspired by [ECC](https://github.com/affaan-m/ECC). They cover adviser evaluations, revision checks, regression tests, costs and release evidence. Backlog version 18 adds these six issues to the original 60. Use a checkout that includes EP-10 and SK-052 through SK-056 when syncing. Earlier versions will reject the new keys.

[Delivery board](https://github.com/users/SanyaBoroda4/projects/1/views/2) · [Table view](https://github.com/users/SanyaBoroda4/projects/1) · [Sync pull request](https://github.com/SanyaBoroda4/sharekit/pull/61)

## Trace one business rule

Two members want the same camera. REQ-005 requires exactly one winner. [SK-014](https://github.com/SanyaBoroda4/sharekit/issues/23) covers the schedule and belongs to [EP-04](https://github.com/SanyaBoroda4/sharekit/issues/4). SK-014 is the permanent planning key. The GitHub issue number is 23. Use the real issue number when linking a pull request.

## Live issue sync · 22 December 2026

The owner authorised a public bootstrap from the approved backlog. The first issues-only run created [60 issues](https://github.com/SanyaBoroda4/sharekit/issues), including nine parents and 51 children. Read-back matched every task to its expected parent. A second apply found the same 60 distinct URLs and performed zero writes. The separate project run used those same issue IDs.

| Run | New issues | Add-to-project requests | Issues verified after run |
|---|---:|---:|---:|
| Issue bootstrap | 60 | 0 | 60 |
| Issue replay | 0 | 0 | 60 |
| Project sync | 0 | 60 | 60 |
| Project replay | 0 | 0 | 60 |

The authenticated board API returned 60 distinct issues. An unauthenticated request to the public board page displayed the ShareKit project, the board view and SK-014. The public repository API returned all 60 issue URLs without a token. The project items API required authentication. These checks do not establish that a reviewer can access future previews or deployments.

## Engineering follow-ups

The version 18 preview listed six new issues and zero changes to the existing 60. The sync created [EP-10](https://github.com/SanyaBoroda4/sharekit/issues/66) and its five tasks, [SK-052](https://github.com/SanyaBoroda4/sharekit/issues/67), [SK-053](https://github.com/SanyaBoroda4/sharekit/issues/68), [SK-054](https://github.com/SanyaBoroda4/sharekit/issues/69), [SK-055](https://github.com/SanyaBoroda4/sharekit/issues/70) and [SK-056](https://github.com/SanyaBoroda4/sharekit/issues/71).

The immediate read-back reported one pending change. A fresh dry run found zero pending changes, so no second write was needed. A separate project query verified all six cards in Todo, five children under #66 and 66 cards in total. The original 60 issue URLs matched the preflight receipt.

## Inspect without writing

From the repository root, use Python 3.11 or newer. The offline planner and tests need only the standard library.

```powershell
python -B scripts/plan.py --show SK-014
python -B -m unittest experiments.test_planner experiments.test_github_sync
```

For a live preview, use [GitHub CLI](https://cli.github.com/manual/gh_project) authenticated to github.com as the repository owner. The project number comes from the project URL. The board view number is separate. The issues-only command works without Projects access.

```powershell
python -B scripts/sync_github.py --issues-only
python -B scripts/sync_github.py --project 1
```

## Apply and verify

An authorised maintainer should review the proposed counts and the diff of the source files first. Use a single writer. The ShareKit project number is 1. Both commands below can write. The second run should report an empty change set. Use new local receipt filenames for each run and keep them out of commits.

```powershell
python -B scripts/sync_github.py --project 1 --apply --report first.json
python -B scripts/sync_github.py --project 1 --apply --report second.json
```

1. The [planner](../scripts/plan.py) checks the approved scope, task references, estimate, stories and acceptance criteria before producing issue bodies. It compares each MVP task with the frozen estimate. A dry run lists each proposed action with its task key and the issue URL when one exists.
2. The [sync script](../scripts/sync_github.py) reads every page of open and closed issues and, when requested, project cards. It checks the owner, repository and project. It matches stable ShareKit markers and ignores unrelated issues and pull requests.
3. The script creates parents first and passes their GitHub IDs to new child issues. It manages titles and the marked body up to each task's `## Evidence` heading. Put links and actual effort under that heading, below the end marker or in comments. Keep the heading intact. The script leaves issue state, comments, labels and assignments alone.
4. If an issue already exists but its card is missing, the script adds the issue by its content ID. It never removes cards or issues. A closed issue stays closed. A wrong parent or an ambiguous owner marker stops the sync before the first write. An outside contributor copying an existing key cannot take over the owner's ticket. When only an outside contributor's title or marker matches a key, inspect it before creating a potential duplicate.
5. A preview names the fields that would change. Compare them with the issue before writing. Keep the approved backlog and baseline in sync. Record actual time in each task's Evidence section. At handover, create `REVIEW.md` at the repository root. In section 5, “Estimate against actual effort”, compare the frozen estimates, revised forecasts and actual hours by epic.
6. Create the receipt directory first. Only a successful run produces a complete receipt. Keep the terminal output for interrupted runs. If a request fails, inspect a new dry run before retrying. Never assume a timeout means that nothing was created. Follow [GitHub’s rate-limit guidance](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api) before retrying.

## Boundaries

The owner initiates this bootstrap from a trusted local checkout. Do not run write commands on unreviewed contributions. Do not put credentials in the repository. The script manages which issues belong to the project. Future workflow checks must show an issue moving into review, returning to active work after an unmerged close, and closing after a merge. Release verification stays separate.

The [sync tests](../experiments/test_github_sync.py) use synthetic responses to exercise an interruption after 17 writes, a rerun, one changed record, missing cards, protected notes, closed issues, pagination and conflicting markers. A simulation alone cannot demonstrate live GitHub access.

## Review of the ticket sync

An independent AI review of [1ebcc1a](https://github.com/SanyaBoroda4/sharekit/commit/1ebcc1a88896af93a1e3ea1b28e90ec6b466eed7) prompted these checks.

| Case | Response |
|---|---|
| Someone saves a note while the sync is running | Read the issue again just before updating. Stop on a change and rerun from a fresh preview. Send only the fields that changed. |
| An unrelated issue copies a task key | Prefer the owner's marked issue. Stop if the only matches have unexpected authors. |
| The preview shows a count without the affected issues | Show each proposed change and verify the default command makes no GitHub writes. |
| A task estimate changes while the overall total stays the same | Compare the parent, hours and confidence of each MVP task with the baseline. |
| A task has moved to the wrong parent | A test confirms that even an earlier pending edit stays unapplied. |
| A requirement omits linked work | Corrected 15 lists and checked all 45 product requirements against the backlog. |

Keep a single writer. The final read and update are separate requests. An edit saved between them could still be overwritten. Use issue comments for notes while a sync is running.

### Automated review on the draft

[cubic reviewed all nine files](https://github.com/SanyaBoroda4/sharekit/pull/61#pullrequestreview-6468286392) at `d51beba`. Four regression tests reproduced its findings before the fixes.

| Finding | Response and evidence |
|---|---|
| [A similar issue could be duplicated](https://github.com/SanyaBoroda4/sharekit/pull/61#discussion_r5023785020) | Compare outside contributors' title keys and body markers without regard to case. Tests cover a title alone and a mixed-case marker. |
| [Two simultaneous syncs could create the same issue](https://github.com/SanyaBoroda4/sharekit/pull/61#discussion_r5023785030) | Hold an operating system lock from before the first read through verification. A second writer stops before reading. A simulated outage releases the lock. Two separate Windows processes confirmed exclusion and recovery. |
| [Stale approved totals could pass planning](https://github.com/SanyaBoroda4/sharekit/pull/61#discussion_r5023785039) | Check calculated totals against the approved figures when rendering the estimate. A one-hour discrepancy now stops the planner. |
| [An unknown key produced a traceback](https://github.com/SanyaBoroda4/sharekit/pull/61#discussion_r5023785077) | An unknown key such as `SK-999` now returns a short usage error with exit code 2. |

Only run `--apply` from the designated maintainer account on one machine. The lock covers checkouts sharing that user's home directory. A second machine or an independent CI writer would need shared coordination before enabling writes. Previews do not acquire the writer lock.

### Protecting the review record

A separate review found that the original template asked for evidence inside the generated section. The regression test entered a result and 45 minutes on a fictional copy of SK-004. A repeat sync tried to replace that entry. Task updates now stop at the Evidence heading. Tests verify that the text survives a replay and an unrelated update. A missing or duplicate heading stops the sync for inspection. The existing 51 tasks need no migration.
