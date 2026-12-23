"""One local writer per maintainer. GitHub, not the receipt, confirms a pull request."""

import json
import os
import re
import time
from contextlib import nullcontext
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path

if __package__:
    from .sync_github import OWNER, REPO, require, writer_lock
else:
    from sync_github import OWNER, REPO, require, writer_lock


@dataclass(frozen=True)
class Plan:
    ticket: int
    branch: str
    head: str
    base: str


class Journal:
    """Keep identifiers and outcomes only. A damaged receipt stops a retry."""

    def __init__(self, ticket):
        self.ticket = ticket
        self.path = Path.home() / ".sharekit" / "drafts" / f"issue-{ticket}.jsonl"

    def append(self, plan, event, **extra):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        row = dict(
            utc=datetime.now(UTC).isoformat(), repo=REPO, event=event, plan=asdict(plan), **extra
        )
        with self.path.open("a", encoding="utf-8") as log:
            log.write(json.dumps(row) + "\n")
            log.flush()
            os.fsync(log.fileno())

    def previous(self):
        plan, number, recovered = None, None, False
        if self.path.exists():
            with self.path.open(encoding="utf-8") as log:
                for line in log:
                    row = json.loads(line)
                    require(
                        row["repo"] == REPO and row["plan"]["ticket"] == self.ticket,
                        "Receipt belongs to a different ticket.",
                    )
                    if row["event"] in ("sending", "accepted", "open", "merged"):
                        plan, number = Plan(**row["plan"]), row.get("number")
                        recovered = False
                    elif row["event"] == "recovery-empty":
                        recovered = plan == Plan(**row["plan"])
        return plan, number, recovered

    def load(self):
        return self.previous()[0]


def ticket_key(issue, number):
    require(
        issue
        and issue["number"] == number
        and issue["repository"]["nameWithOwner"] == REPO
        and (issue.get("author") or {}).get("login") == OWNER,
        "Check the owner and ticket.",
    )
    keys = re.findall(r"<!-- sharekit:(SK-[0-9]{3}) -->", issue["body"])
    require(
        len(keys) == 1 and issue["title"].startswith(f"[{keys[0]}] "),
        "Expected one matching ShareKit task key.",
    )
    return keys[0]


class PendingLink(ValueError):
    """A matching PR exists but GitHub has not returned both issue links."""


def inspect(state, plan, expected=None):
    """Read open, closed and merged results. Ambiguous results are never a reason to create."""
    require(state["nameWithOwner"] == REPO, "Wrong repository.")
    issue = state["issue"]
    key = ticket_key(issue, plan.ticket)
    require(plan.branch.startswith(f"codex/{key.lower()}-issue-{plan.ticket}-"), "Wrong branch.")
    found = state["pullRequests"]
    linked = issue["closedByPullRequestsReferences"]
    require(found["totalCount"] == len(found["nodes"]) <= 1, "Several PRs use this branch.")
    if not found["nodes"]:
        require(linked["totalCount"] == 0, "The ticket already has a PR on another branch.")
        return None
    pr = found["nodes"][0]
    require(
        pr["headRefName"] == plan.branch
        and pr["headRefOid"] == plan.head
        and (pr.get("headRepository") or {}).get("nameWithOwner") == REPO
        and pr["baseRefName"] == "main"
        and (expected is None or pr["number"] == expected),
        "PR identity or revision differs. Inspect the branch.",
    )
    require(pr["state"] in ("OPEN", "MERGED"), "PR closed without merge. Ask the maintainer.")
    closing = pr["closingIssuesReferences"]
    if closing == {"totalCount": 0, "nodes": []}:
        raise PendingLink("Check the PR's closing issue.")
    require(
        closing["totalCount"] == len(closing["nodes"]) == 1
        and closing["nodes"][0]["number"] == plan.ticket
        and closing["nodes"][0]["repository"]["nameWithOwner"] == REPO,
        "Check the PR's closing issue.",
    )
    if linked == {"totalCount": 0, "nodes": []}:
        raise PendingLink("Check the ticket's PR link.")
    require(
        linked["totalCount"] == 1 and linked["nodes"] == [{"number": pr["number"]}],
        "Conflicting or missing PR link on the ticket.",
    )
    require(pr["state"] == "MERGED" or issue["state"] == "OPEN", "Ticket is closed.")
    return pr


def ready(state, plan, publishing):
    require(state["issue"]["state"] == "OPEN", "Ticket is closed.")
    main = state["defaultBranchRef"]
    require(main["name"] == "main" and main["target"]["oid"] == plan.base, "Refresh main.")
    if publishing or state["ref"]:
        require(
            state["ref"] and state["ref"]["target"]["oid"] == plan.head,
            "Push the tested revision to the correct branch before publishing.",
        )


def lookup(plan, api, record, sleep, *, wait=False, expected=None):
    """Retry reads only. Allow time for a just-created PR to become visible."""
    for attempt, delay in enumerate((0, 1, 2), start=1):
        if delay:
            sleep(delay)
        record("read", attempt=attempt)
        try:
            state = api.read(plan.ticket, plan.branch)
        except (ConnectionError, TimeoutError) as exc:
            record("unavailable", attempt=attempt)
            if attempt == 3:
                raise RuntimeError(
                    "GitHub unavailable. Recover later without creating a PR."
                ) from exc
            continue
        try:
            pr = inspect(state, plan, expected)
        except PendingLink:
            record("link-pending", attempt=attempt)
            if attempt == 3:
                raise PendingLink("Ticket link still missing. Inspect GitHub and run --recover.")
            if not wait:
                raise
            continue
        if pr or not wait:
            return state, pr
    return state, None


def result(pr, record):
    record(pr["state"].lower(), number=pr["number"])
    return f"{pr['state']} {pr['url']}"


def recover(ticket, api, sleep=time.sleep):
    """A new process can recover using just the issue number. Never send a write."""
    with writer_lock():
        journal = Journal(ticket)
        plan, number, _ = journal.previous()
        require(plan, "No saved request for this ticket.")

        def record(event, **kw):
            journal.append(plan, event, **kw)

        _, pr = lookup(plan, api, record, sleep, wait=True, expected=number)
        if pr:
            return result(pr, record)
        record("recovery-empty")
        raise RuntimeError("Outcome uncertain. Check GitHub before another publish attempt.")


def run(plan, api, check, *, publish=False, retry=False, sleep=time.sleep):
    with writer_lock() if publish else nullcontext():
        journal = Journal(plan.ticket)

        def record(event, **extra):
            if publish:
                journal.append(plan, event, **extra)

        previous, number, recovered = journal.previous()
        if previous:
            require(
                (previous.branch, previous.head) == (plan.branch, plan.head),
                "Saved request differs. Recover the original request before proceeding.",
            )
        try:
            state, pr = lookup(plan, api, record, sleep, wait=bool(previous), expected=number)
            if pr:
                return result(pr, record)
            require(number is None, "Previously confirmed PR missing. Inspect it manually.")
            if publish and previous:
                require(
                    retry and recovered and plan == previous,
                    "Run --recover, inspect GitHub and approve --retry-after-inspection.",
                )
                record("retry-authorised")
            else:
                require(not retry, "No prior uncertain request to retry.")
            ready(state, plan, publish)
            issue = state["issue"]
            record("checking")
            title, body = check(plan, issue)
            record("passed")
            if not publish:
                return f"PREVIEW ONLY\n{title}\n\n{body}"

            # Check the ticket, branch and base again after running local tests.
            latest, pr = lookup(plan, api, record, sleep)
            if pr:
                return result(pr, record)
            ready(latest, plan, True)
            require(latest["issue"] == issue, "Ticket changed while checking. Review again.")
            record("sending")
            try:
                number = api.create(plan.branch, title, body)
            except (TimeoutError, ConnectionError):
                record("lost-response")
            else:
                record("accepted", number=number)
            _, pr = lookup(plan, api, record, sleep, wait=True, expected=number)
            if not pr:
                raise RuntimeError("Outcome uncertain. Run --recover before retrying.")
            require(pr["isDraft"] or pr["state"] == "MERGED", "Unexpected non-draft PR.")
            return result(pr, record)
        except Exception as exc:
            record("stopped", reason=type(exc).__name__)
            raise
