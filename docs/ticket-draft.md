# Starting a draft from a ShareKit ticket

[Issue #15](https://github.com/SanyaBoroda4/sharekit/issues/15) · SK-006 · DLV-05 · [Reusable agent instructions](../prompts/ticket-draft.md) · [Stage 6](https://modern-engineering-pathway.vercel.app/exercise/stages)

**Goal.** A maintainer chooses one approved issue. Codex prepares the tests and change. The helper checks the proposed PR locally and opens a draft only when explicitly requested. It never pushes, merges, changes the board or marks a PR ready. The maintainer or an authorised agent handles the push separately.

## Try it

In a clean checkout use Python 3.11 or later, Git, and GitHub CLI signed into github.com as the ShareKit owner. Substitute an open ticket and a suitable slug. The task below is the example that introduced the helper.

```powershell
python -B scripts/ticket_draft.py 15
# On a clean checkout of current main, after approval
python -B scripts/ticket_draft.py 15 --start ticket-draft
```

Once the tests and changes are committed, create a reviewed JSON file outside the checkout such as `../notes.json`. These five strings will be public. Replace each example with real evidence.

```json
{
  "change": "Describe what changed for the user.",
  "plan": "Describe the test, expected result and limitations.",
  "evidence": "Give the actual command, observed result and supporting links.",
  "risk": "Explain the main remaining risk.",
  "rollback": "Describe how to recover safely."
}
```

```powershell
# Preview before publishing. The agent checks the diff and runs relevant lint separately.
python -B scripts/ticket_draft.py 15 --notes ../notes.json
# After permission and a separate push of that exact branch and revision
python -B scripts/ticket_draft.py 15 --notes ../notes.json --publish
# If a response is lost, even after restarting the terminal
python -B scripts/ticket_draft.py 15 --recover
```

A preview validates the issue, branch, commit subjects, assigned IDs, required notes, tracked paths and repository tests. It also runs the planning and sync checks. The helper reads GitHub again after testing to detect a changed issue, branch or main revision. New drafts target main in SanyaBoroda4/sharekit. Existing matching PRs are reported without changing them or starting a fresh test run. Verify later revisions through the PR checks.

## Recovery rules

The helper shares the ticket sync's operating system lock while publishing. One machine and one maintainer account are assumed. In the user's home directory, `.sharekit/drafts/issue-15.jsonl` records the repository, ticket, branch, base and head revisions, UTC times, attempts, results and known PR number. It does not store the notes, issue body or credentials. Keep this local file. A damaged file requires inspection.

| Observation | Response |
|---|---|
| A connection fails during lookup | Retry reads after one and two seconds. Stop on access or rate-limit errors. |
| A request was accepted but its response was lost | Search the exact branch, including closed and merged PRs. Confirm the tested commit and the closing ticket. |
| The same open or merged PR exists | Return its URL and status. Never open a replacement. |
| The PR closed without merging, another branch claims the ticket, or identities disagree | Stop for a maintainer decision. |
| No PR appears after a write | Leave the outcome uncertain. Recovery only reads GitHub. Inspect the branch and ticket before repeating an authorised publish. A known PR number blocks creation if that PR disappears. |

A local file cannot make two independent machines behave as a single writer. The final read and GitHub write are separate network operations. Never run two independent publishing services. If the work is withdrawn, stop the helper and inspect GitHub before closing any draft. Reverting the code leaves existing GitHub records intact.

## Implementation record

The agreed plan was to preview first, keep a durable record before sending, verify the remote result and stop on ambiguity. A failing test run first confirmed that no helper existed. Offline tests then used a simulated GitHub service that could accept a PR and drop the response. Another test ended the process after acceptance and recovered from the saved ticket number. The first local lookup of the real issue verified its owner, key and acceptance criteria. The branch for #15 was prepared directly with Git because the new helper did not exist on main yet.

The recovery test exposed a distinction between receiving a response and knowing whether a request succeeded. The implementation records the intent before sending and verifies the result independently. See [the offline checks](../.github/ci/test_ticket_draft.py) and the draft linked from the issue for live results. These tests do not inject failures into GitHub.
