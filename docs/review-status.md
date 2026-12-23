# From review to a verified board status

[Issue #16](https://github.com/SanyaBoroda4/sharekit/issues/16) · SK-007 · DLV-03 and DLV-06 · [Delivery board](https://github.com/users/SanyaBoroda4/projects/1/views/2)

The board tracks issues. A draft starts review because cubic already examines drafts. A proposed fix can stay under review through several revisions. Feedback alone never closes a ticket.

## Which action moves the card?

| Event | Expected board status | Mechanism |
| --- | --- | --- |
| Open a draft linked with the closing keyword | In Review | GitHub project workflow [Pull request linked to issue](https://github.com/users/SanyaBoroda4/projects/1/workflows/140564256) |
| Close without merging | In Progress when no other linked PR is open | Check linked PRs and reconcile this one card if needed |
| Reopen a linked PR | In Review | Verify the board, reconcile if needed |
| Merge into main and complete the issue | Done | GitHub closing keyword and [Item closed](https://github.com/users/SanyaBoroda4/projects/1/workflows/140564252) |
| Reopen a completed issue | In Progress | [Item reopened](https://github.com/users/SanyaBoroda4/projects/1/workflows/140656599), limited to issues |

The project status is separate from the issue's own status. Leave project status sync off so a draft can count as review on this board. Existing tickets retained all 60 original card assignments when the column was added. The owner can inspect the rules in the project's Workflows tab.

## Verify one task

Run these examples from a trusted checkout with the maintainer's existing GitHub CLI session. The second command writes only after a mismatch has been inspected and repair is authorised.

```powershell
python -B scripts/review_status.py 16
python -B scripts/review_status.py 16 --apply
```

Wait for GitHub to process new links and status events first. Check again if a link is still missing. An incomplete response, extra project pages, ambiguous ownership or an unrecognised branch stops the operation. This helper targets current ShareKit naming conventions and one closing issue per PR.

A repair takes the maintainer's local lock, reads twice and compares the complete responses before updating only the project's Status field. The target can be In Review or In Progress. The checker never writes Done, changes issue state or posts comments. Native workflows handle routine events. This local command runs on demand. A concurrent remote change can still occur between the last read and the update. Inspect the actual status after any failed write before considering a retry.

To roll back, stop using the repair command, set the linked workflow back to In Progress and turn off the issue reopen rule. Keep any occupied columns until the affected cards have been checked.

## Review evidence

[PR #63](https://github.com/SanyaBoroda4/sharekit/pull/63) shows why an independent review mattered. A request to create a draft can reach GitHub even when the reply disappears. A second automatic attempt could create a duplicate while the first was still invisible.

| Revision | Automated checks | AI review and response |
| --- | --- | --- |
| d6b9e06 | [75 passed](https://github.com/SanyaBoroda4/sharekit/actions/runs/51224408411) | [Four findings](https://github.com/SanyaBoroda4/sharekit/runs/158222029730), including [the unsafe retry](https://github.com/SanyaBoroda4/sharekit/pull/63#discussion_r5026671158). |
| b5e2fd6 | [81 passed](https://github.com/SanyaBoroda4/sharekit/actions/runs/51225578917) | [No new issues](https://github.com/SanyaBoroda4/sharekit/runs/158226033989) after requiring an empty recovery, inspection and explicit permission before retry. [All four responses](ticket-draft.md#what-happened-in-the-first-run) are recorded. |
| d1fd68f | [84 passed](https://github.com/SanyaBoroda4/sharekit/actions/runs/51242985731) | [No new issues](https://github.com/SanyaBoroda4/sharekit/runs/158230609299). A separate review caught a weak test. Each conflict now has to fail for its own reason. |

The [merge](https://github.com/SanyaBoroda4/sharekit/commit/f0d121f8c333fe1ce6344e7d9dd1ab82db471faa) occurred at 04:10:09 UTC on 23 December 2026. [Issue #15](https://github.com/SanyaBoroda4/sharekit/issues/15) closed one second later. Project automation updated the board at 04:10:12 UTC. The board showed Done. Its earlier In Progress status during review exposed the missing column.

## Rehearsal for #16

The first test run failed to import the missing checker. The [offline cases](../.github/ci/test_review_status.py) cover missing links, multiple PRs, repeated repairs, changed revisions, an uncertain write, a bad read-back and the difference between a pending merge and a reopened issue. A read-only lookup confirmed Done for #15. The check stopped on #16 before any PR existed.

### Live trial on 23 December 2026, UTC

Compare the [draft timeline](https://github.com/SanyaBoroda4/sharekit/pull/64) with [the issue history](https://github.com/SanyaBoroda4/sharekit/issues/16). Only #16 moved. Its issue stayed open throughout.

| Time | Event | Observed result |
| --- | --- | --- |
| 04:27:11 | Draft #64 opened at ba44613 | The link appeared at 04:27:12. GitHub project automation moved #16 to In Review at 04:27:14. [93 tests passed](https://github.com/SanyaBoroda4/sharekit/actions/runs/51247063665). |
| 04:29:27 | Closed draft without a merge | GitHub still returned the closed link. The card remained In Review. The maintainer-authorised repair moved it to In Progress at 04:29:50. |
| 04:29:58 | Reopened the same draft | The existing link did not trigger a fresh move during observation. The repair restored In Review at 04:30:25. [Checks passed again](https://github.com/SanyaBoroda4/sharekit/actions/runs/51247456890). |

The last two moves used the on-demand command. Reopening a PR differs from reopening a completed issue. We did not reopen a completed ticket. A final read-only sync verified 60 distinct issue keys and proposed no changes.

### Feedback applied

[Cubic found a gap in the test](https://github.com/SanyaBoroda4/sharekit/pull/64#discussion_r5027699825). It always put the open PR first. In a temporary local run, a deliberately faulty reader that ignored the second PR passed the original test. Running both orders caught that fault. The real reader checks every linked PR.

A separate review flagged a timing problem after a second merge. The earlier reopening of a ticket could look like permission to move it while GitHub was still processing the latest merge. A new test reproduced the bug. For an open issue with a merged PR, the checker now requires a reopening event strictly later than the last merge. Ambiguous times require inspection. All 94 tests passed locally after the changes.

If a foreign PR references the ticket, inspect the link and leave it for the maintainer. If a reopened issue still has a Done card, verify the issue state and its history before correcting the project card manually. These conditions block a programmatic repair.
