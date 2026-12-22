# ShareKit · Ticket sync

[SK-004](https://github.com/SanyaBoroda4/sharekit/issues/13) · DLV-03 · [Stage 4](https://modern-engineering-pathway.vercel.app/exercise/stages) · [Requirements](requirements.md) · [Estimate](estimate.md)

The approved [backlog](../backlog/backlog.json) generates nine parent issues and 51 tasks. Of those tasks, 46 are in the MVP, four are deferred and one is unscheduled. The parent totals summarise their children. The 35-hour reserve is held separately in the estimate. Each task includes its source IDs, acceptance checks, estimate and confidence.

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
3. The script creates parents first and passes their GitHub IDs to new child issues. Existing titles and the body between the managed markers belong to the generator. Put human notes below the end marker or in comments. The script leaves issue state, comments, labels and assignments alone.
4. If an issue already exists but its card is missing, the script adds the issue by its content ID. It never removes cards or issues. A closed issue stays closed. A wrong parent or an ambiguous owner marker stops the sync before the first write. An outside contributor copying an existing key cannot take over the owner's ticket. When the only matching marker belongs to an outside contributor, inspect it before creating a potential duplicate.
5. After a writing run, the script reads back the state. If a request fails, inspect a new dry run before retrying. Never assume a timeout means that nothing was created. Follow [GitHub’s rate-limit guidance](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api) before retrying.

## Boundaries

The owner initiates this bootstrap from a trusted local checkout. Do not run write commands on unreviewed contributions. Do not put credentials in the repository. The script manages which issues belong to the project. Future workflow checks must show an issue moving into review, returning to active work after an unmerged close, and closing after a merge. Release verification stays separate.

The [sync tests](../experiments/test_github_sync.py) use synthetic responses to exercise an interruption after 17 writes, a rerun, one changed record, missing cards, protected notes, closed issues, pagination and conflicting markers. A simulation alone cannot demonstrate live GitHub access.

## Review of the ticket sync

An independent AI review of [1ebcc1a](https://github.com/SanyaBoroda4/sharekit/commit/1ebcc1a88896af93a1e3ea1b28e90ec6b466eed7) prompted these checks.

| Case | Response |
|---|---|
| Someone saves a note while the sync is running | Read the issue again just before updating. Stop on a change and rerun from a fresh preview. Send only the fields that changed. |
| An unrelated issue copies a task key | Prefer the owner's marked issue. Stop if the only marked match has an unexpected author. |
| The preview shows a count without the affected issues | Show each proposed change and verify the default command makes no GitHub writes. |
| A task estimate changes while the overall total stays the same | Compare the parent, hours and confidence of each MVP task with the baseline. |
| A task has moved to the wrong parent | A test confirms that even an earlier pending edit stays unapplied. |
| A requirement omits linked work | Corrected 15 lists and checked all 45 product requirements against the backlog. |

Keep a single writer. The final read and update are separate requests. An edit saved between them could still be overwritten. Use issue comments for notes while a sync is running.
