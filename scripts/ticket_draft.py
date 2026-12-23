"""Start one ShareKit task, preview its draft or recover a previous request."""

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

if __package__:
    from . import draft_recovery as flow
    from . import sync_github as sync
else:
    import draft_recovery as flow
    import sync_github as sync

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".github" / "ci"))
import verify_pr as policy

QUERY = """
query($number:Int!, $branch:String!, $ref:String!){
  viewer { login }
  repository(owner:"SanyaBoroda4", name:"sharekit") {
    nameWithOwner defaultBranchRef { name target { oid } }
    ref(qualifiedName:$ref) { target { oid } }
    issue(number:$number) {
      number title state body author {login} repository {nameWithOwner}
      closedByPullRequestsReferences(first:2, includeClosedPrs:true) {
        totalCount nodes { number }
      }
    }
    pullRequests(headRefName:$branch,states:[OPEN,CLOSED,MERGED],first:2) {
      totalCount
      nodes {
        number state url isDraft headRefName headRefOid baseRefName headRepository { nameWithOwner }
        closingIssuesReferences(first:2) { totalCount nodes { number repository {nameWithOwner} } }
      }
    }
  }
}"""
CHECKS = (
    ("-B", "-m", "unittest", "discover", "-s", ".github/ci"),
    ("-IB", ".github/ci/check_files.py"),
    ("-B", "scripts/plan.py"),
    ("-B", "-m", "unittest", "experiments.test_planner", "experiments.test_github_sync"),
)


def request(endpoint, payload):
    """Use the local GitHub CLI session. Do not store responses or credentials."""
    try:
        proc = subprocess.run(
            ["gh", "api", "--hostname", "github.com", endpoint, "--input", "-"],
            input=json.dumps(payload).encode(),
            capture_output=True,
            timeout=45,
            check=False,
            env={**os.environ, "GH_PROMPT_DISABLED": "1"},
        )
    except subprocess.TimeoutExpired as exc:
        raise TimeoutError("GitHub request timed out.") from exc
    error = proc.stderr.decode("utf-8", "replace").lower()
    if "rate limit" in error or "http 429" in error:
        raise RuntimeError("GitHub rate limit. Wait for the reset, then use --recover.")
    if proc.returncode:
        resets = ("reset by peer", "forcibly closed by the remote host")
        if any(s in error for s in (*resets, "connecting", "timeout", "http 5", "eof")):
            raise ConnectionError("Temporary GitHub failure.")
        raise RuntimeError("GitHub request failed. Inspect access and recover before retrying.")
    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        raise ConnectionError("Incomplete response from GitHub.") from exc
    if data.get("errors"):
        raise RuntimeError("GitHub returned incomplete data. Check access before retrying.")
    return data


class GitHub:
    def read(self, ticket, branch):
        variables = {"number": ticket, "branch": branch, "ref": f"refs/heads/{branch}"}
        data = request("graphql", {"query": QUERY, "variables": variables})["data"]
        flow.require(data["viewer"]["login"] == flow.OWNER, "Use the ShareKit maintainer account.")
        return data["repository"]

    def create(self, branch, title, body):
        payload = {"head": branch, "base": "main", "title": title, "body": body, "draft": True}
        return request(f"repos/{flow.REPO}/pulls", payload)["number"]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT).decode("utf-8").strip()


def clean():
    flow.require(not git("status", "--porcelain"), "Commit or set aside local edits first.")


def approved(issue, ticket):
    key = flow.ticket_key(issue, ticket)
    backlog = json.loads((ROOT / "backlog/backlog.json").read_text(encoding="utf-8"))
    flow.require(
        backlog["stage1"]["status"] == backlog["stage3"]["status"] == "approved",
        "Missing scope or estimate approval.",
    )
    desired = sync.render(backlog)[key]
    flow.require(
        issue["title"] == desired["title"]
        and sync.merge_body(issue["body"], desired["body"]) == issue["body"],
        "The ticket differs from the local backlog. Review the changes first.",
    )
    return key, desired


def start(ticket, slug, api):
    flow.require(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug), "Use a short lowercase slug.")
    with flow.writer_lock():
        clean()
        state = api.read(ticket, "main")
        key, info = approved(state["issue"], ticket)
        branch = f"codex/{key.lower()}-issue-{ticket}-{slug}"
        flow.require(
            policy.BRANCH.fullmatch(branch) and not re.search(r"(?:^|-)issue-\d+", slug),
            "Invalid task branch.",
        )
        head = git("rev-parse", "HEAD")
        plan = flow.Plan(ticket, branch, head, head)
        current = api.read(ticket, branch)
        flow.require(current["issue"] == state["issue"], "Ticket changed. Recheck the plan.")
        flow.require(
            not flow.inspect(current, plan) and not current["ref"], "Branch already in use."
        )
        flow.ready(current, plan, False)
        flow.require(not flow.Journal(ticket).load(), "Use --recover for the previous request.")
        git("switch", "--no-track", "-c", branch, head)
        return f"{branch}\n{info['title']}"


def describe(plan, issue, messages, notes):
    fields = ("change", "plan", "evidence", "risk", "rollback")
    flow.require(
        set(notes) == set(fields)
        and all(isinstance(notes[k], str) and notes[k].strip() for k in fields),
        "Incomplete draft notes.",
    )
    flow.require(
        not any(
            re.search(
                r"(?im)^\s*#|\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\s*:?\s*"
                r"(?:(?:[\w.-]+/[\w.-]+)?#\d+|https?://github\.com/)",
                s,
            )
            for s in notes.values()
        ),
        "Write plain notes without headings or additional closing references.",
    )
    key = flow.ticket_key(issue, plan.ticket)
    ids = sorted(policy.assigned_requirements(issue["body"]))
    body = (
        f"Closes #{plan.ticket} · {key} · {', '.join(ids)}\n\n"
        f"## What changed\n\n{notes['change']}\n\n"
        f"## Test plan\n\n{notes['plan']}\n\n"
        f"## Evidence\n\n{notes['evidence']}\n\n"
        f"## Risk and rollback\n\n{notes['risk']}\n\n{notes['rollback']}\n\n"
        "## Review\n\n- [ ] Inspect the tested revision, review findings and remaining risks."
    )
    flow.require(messages, "Add a tested commit before creating the draft.")
    title = messages[0]
    policy.check(
        {
            "headRefName": plan.branch,
            "title": title,
            "body": body,
            "closingIssuesReferences": {"totalCount": 1, "nodes": [issue]},
        },
        messages,
        flow.REPO,
    )
    return title, body


def check(plan, issue, notes):
    clean()
    approved(issue, plan.ticket)
    scope = f"{plan.base}..{plan.head}"
    git("merge-base", "--is-ancestor", plan.base, plan.head)
    messages = git("log", "--no-merges", "--format=%s", scope, "--").splitlines()
    metadata = describe(plan, issue, messages, notes)
    flow.require(git("diff", "--name-only", scope, "--"), "No changed files.")
    git("diff", "--check", scope, "--")
    for args in CHECKS:
        subprocess.run([sys.executable, *args], cwd=ROOT, check=True)
    clean()
    flow.require(
        git("rev-parse", "HEAD") == plan.head and git("branch", "--show-current") == plan.branch,
        "Checkout changed during testing.",
    )
    return metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ticket", type=int)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--start", metavar="SLUG", help="Create a local branch from clean, current main"
    )
    mode.add_argument(
        "--recover", action="store_true", help="Look up the saved request without posting"
    )
    mode.add_argument(
        "--publish", action="store_true", help="Create one draft for a tested, pushed revision"
    )
    parser.add_argument("--notes", type=Path, help="Reviewed JSON for the preview or draft body")
    parser.add_argument(
        "--retry-after-inspection",
        action="store_true",
        help="Retry only after --recover and an explicit check of GitHub",
    )
    args = parser.parse_args()
    if args.retry_after_inspection and not args.publish:
        parser.error("--retry-after-inspection requires --publish")
    api = GitHub()
    flow.require(args.ticket > 0, "Use a positive GitHub issue number.")
    if args.recover:
        return flow.recover(args.ticket, api)
    if args.start is not None:
        return start(args.ticket, args.start, api)
    if args.notes is None:
        flow.require(not args.publish, "Preview and supply --notes before publication.")
        issue = api.read(args.ticket, "main")["issue"]
        _, info = approved(issue, args.ticket)
        flow.require(issue["state"] == "OPEN", "Ticket is closed.")
        return f"{info['title']}\n{info['body']}"
    notes = json.loads(args.notes.read_text(encoding="utf-8-sig"))
    plan = flow.Plan(
        args.ticket,
        git("branch", "--show-current"),
        git("rev-parse", "HEAD"),
        git("rev-parse", "origin/main"),
    )
    return flow.run(
        plan,
        api,
        lambda p, i: check(p, i, notes),
        publish=args.publish,
        retry=args.retry_after_inspection,
    )


if __name__ == "__main__":
    try:
        print(main())
    except (
        KeyError,
        ValueError,
        TypeError,
        RuntimeError,
        OSError,
        subprocess.SubprocessError,
    ) as exc:
        sys.exit(f"Stopped. {exc}")
