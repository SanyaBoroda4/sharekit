"""Sync the approved ShareKit backlog using gh. Read-only unless --apply is present."""
import argparse
from collections import Counter
from contextlib import contextmanager, nullcontext
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

if __package__:
    from .plan import ROOT, render, require
else:
    from plan import ROOT, render, require

OWNER, NAME = "SanyaBoroda4", "sharekit"
REPO = f"{OWNER}/{NAME}"
MARKER = re.compile(r"<!-- sharekit:(EP-\d{2}|SK-\d{3}) -->")
EXTERNAL_MARKER = re.compile(r"<!--\s*sharekit:\s*(EP-\d{2}|SK-\d{3})\s*-->", re.IGNORECASE)
TITLE = re.compile(r"^\[(EP-\d{2}|SK-\d{3})\]", re.IGNORECASE)
BEGIN, END = "<!-- managed:start -->", "<!-- managed:end -->"
EVIDENCE = re.compile(r"^## Evidence[ \t]*\r?$", re.MULTILINE)
ISSUES = """
query($owner:String!, $name:String!, $after:String) {
  viewer { login }
  repository(owner:$owner, name:$name) {
    id nameWithOwner hasIssuesEnabled viewerPermission
    issues(first:100, after:$after, states:[OPEN,CLOSED], orderBy:{field:CREATED_AT,direction:ASC}) {
      nodes { id number url title body author { login } parent { id } }
      pageInfo { hasNextPage endCursor }
    }
  }
}"""
PROJECT = """
query($owner:String!, $number:Int!, $after:String) {
  user(login:$owner) {
    projectV2(number:$number) {
      id title url viewerCanUpdate closed
      items(first:100, after:$after) {
        nodes { content { ... on Issue { id } } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}"""
CREATE = """
mutation($input:CreateIssueInput!) {
  createIssue(input:$input) { issue { id number url } }
}"""
READ_ISSUE = """
query($id:ID!) {
  node(id:$id) {
    ... on Issue { id title body author { login } parent { id } repository { id } }
  }
}"""
UPDATE = """
mutation($input:UpdateIssueInput!) {
  updateIssue(input:$input) { issue { id number url } }
}"""
ADD = """
mutation($input:AddProjectV2ItemByIdInput!) {
  addProjectV2ItemById(input:$input) { item { id } }
}"""


def graphql(query, **variables):
    payload = json.dumps({"query": query, "variables": variables}).encode()
    command = ["gh", "api", "--hostname", "github.com", "graphql", "--input", "-"]
    result = subprocess.run(command, input=payload, capture_output=True, timeout=60,
                            env={**os.environ, "GH_PROMPT_DISABLED": "1"})
    if result.returncode:
        error = result.stderr.decode("utf-8", "replace").strip()
        raise RuntimeError(error[:500] or "GitHub request failed")
    response = json.loads(result.stdout)
    if response.get("errors"):
        raise RuntimeError(response["errors"][0]["message"])
    return response["data"]


def pages(fetch):
    after = None
    seen = set()
    while True:
        page = fetch(after)
        yield from page["nodes"]
        if not page["pageInfo"]["hasNextPage"]:
            return
        after = page["pageInfo"]["endCursor"]
        require(after and after not in seen, "Invalid pagination cursor")
        seen.add(after)


def snapshot(number, call=graphql):
    state = {"project": None, "members": set()}

    def issues(after):
        data = call(ISSUES, owner=OWNER, name=NAME, after=after)
        repo = data["repository"]
        require(repo and repo["nameWithOwner"] == REPO and repo["hasIssuesEnabled"],
                "Expected ShareKit repository with issues enabled")
        require(data["viewer"]["login"] == OWNER and repo["viewerPermission"] == "ADMIN",
                "Run from the repository owner's account")
        state["repo"] = repo["id"]
        return repo["issues"]

    def items(after):
        board = call(PROJECT, owner=OWNER, number=number, after=after)["user"]["projectV2"]
        require(board and board["viewerCanUpdate"] and not board["closed"]
                and board["title"] == "ShareKit", "Expected an editable ShareKit project")
        state["project"] = board["id"]
        state["board"] = board["url"]
        return board["items"]

    state["issues"] = list(pages(issues))
    if number is not None:
        state["members"] = {item["content"]["id"] for item in pages(items)
                            if item and item.get("content") and item["content"].get("id")}
    return state


def merge_body(current, desired):
    """Update generated text only. The Evidence section belongs to the maintainer."""
    for text in (current, desired):
        require(text.count(BEGIN) == text.count(END) == 1 and text.index(BEGIN) < text.index(END),
                "Damaged managed section. Restore the markers before syncing.")
    left, right = current.index(BEGIN), current.index(END) + len(END)
    section = desired[desired.index(BEGIN):desired.index(END) + len(END)]
    # The original tasks put Evidence inside the managed markers. Keep those
    # tickets intact and protect their entire evidence tail, including newlines.
    boundary = EVIDENCE.search(section)
    if boundary:
        matches = list(EVIDENCE.finditer(current, left, right))
        require(len(matches) == 1, "Restore the unique Evidence heading before syncing.")
        section = section[:boundary.start()]
        right = matches[0].start()
    if current[left:right].replace("\r\n", "\n") == section:
        return current
    return current[:left] + section + current[right:]


def prepare(backlog, state):
    """Check the complete plan before the first write. Ignore unrelated issues."""
    require(backlog["stage1"]["status"] == backlog["stage3"]["status"] == "approved",
            "Approval missing")
    wanted = render(backlog)
    existing = {}
    external = set()
    for issue in state["issues"]:
        body = issue["body"] or ""
        title = TITLE.match(issue["title"])
        if (issue.get("author") or {}).get("login") != OWNER:
            if title:
                external.add(title[1].upper())
            external.update(key.upper() for key in EXTERNAL_MARKER.findall(body))
            continue
        markers = MARKER.findall(body)
        if not markers and not title and "<!-- sharekit:" not in body.lower():
            continue
        ref = f"issue #{issue['number']}"
        require(len(markers) == body.lower().count("<!-- sharekit:") == 1,
                f"Missing or ambiguous ShareKit marker on {ref}")
        key = markers[0]
        require(key in wanted and key not in existing, f"Unknown or duplicate key {key} on {ref}")
        require(not title or title[1].upper() == key, f"Conflicting key on {ref}")
        require(body.index(MARKER.search(body)[0]) < body.find(BEGIN), f"Misplaced marker on {ref}")
        existing[key] = issue

    # A public lookalike must never displace a known issue. If the only match
    # is external, require a human check before creating a possible duplicate.
    uncertain = (external & wanted.keys()) - existing.keys()
    require(not uncertain, f"Unexpected author and no owner match for {sorted(uncertain)}")
    parents = {t["id"]: t["epic"] for t in backlog["tickets"]}
    changes = []
    for key, fields in wanted.items():
        old = existing.get(key)
        parent = parents.get(key)
        if not old:
            changes.append((key, "create", fields, parent))
            continue
        expected = existing.get(parent, {}).get("id")
        require((not parent or expected) and (old.get("parent") or {}).get("id") == expected,
                f"Check parent for {key} before running sync")
        body = merge_body(old["body"], fields["body"])
        dirty = fields["title"] != old["title"] or body != old["body"]
        if dirty:
            changes.append((key, "update", dict(fields, body=body), parent))
        if state["project"] and old["id"] not in state["members"]:
            changes.append((key, "add", {}, parent))
    return existing, changes


def apply(state, existing, changes, call=graphql, pause=time.sleep):
    """Create parents first. A new task gets its parent and project in the same request."""
    for index, (key, action, fields, parent) in enumerate(changes):
        if index:
            pause(1.15)
        if action == "create":
            args = dict(fields, repositoryId=state["repo"])
            if parent:
                args["parentIssueId"] = existing[parent]["id"]
            if state["project"]:
                args["projectV2Ids"] = [state["project"]]
            existing[key] = call(CREATE, input=args)["createIssue"]["issue"]
        elif action == "update":
            old = existing[key]
            fresh = call(READ_ISSUE, id=old["id"])["node"]
            require(fresh and fresh["repository"]["id"] == state["repo"]
                    and all(fresh[k] == old[k] for k in ("id", "title", "body", "author", "parent")),
                    f"{key} changed since the snapshot. Inspect a fresh dry run.")
            edits = {k: value for k, value in fields.items() if value != old[k]}
            call(UPDATE, input=dict(edits, id=old["id"]))
        elif action == "add":
            call(ADD, input={"projectId": state["project"], "contentId": existing[key]["id"]})
        else:
            raise ValueError("Unknown action")
        if call is graphql:
            print(action, key, existing[key]["url"], flush=True)


@contextmanager
def writer_lock():
    """One local maintainer, across all checkouts. The OS releases the lock on exit."""
    folder = Path.home() / ".cache" / "sharekit"
    folder.mkdir(parents=True, exist_ok=True)
    # Leave the file in place so every process locks the same file.
    with (folder / "github-sync.lock").open("a+b") as handle:
        try:
            if os.name == "nt":
                import msvcrt
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise RuntimeError("Cannot lock the sync. Check whether another apply is already running.") from exc
        yield


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    board = parser.add_mutually_exclusive_group(required=True)
    board.add_argument("--project", type=int, help="Owner's ShareKit project number")
    board.add_argument("--issues-only", action="store_true", help="Skip Project access")
    parser.add_argument("--apply", action="store_true", help=f"Write the listed changes to {REPO}")
    parser.add_argument("--report", type=Path, help="Write a new JSON receipt without issue text")
    args = parser.parse_args()
    with writer_lock() if args.apply else nullcontext():
        if args.report and args.report.exists():
            parser.error("Use a new filename for each receipt")
        if args.report and not args.report.parent.is_dir():
            parser.error("The receipt directory must exist before sync")
        run(args)


def run(args):
    data = json.loads((ROOT / "backlog/backlog.json").read_text(encoding="utf-8"))
    state = snapshot(args.project)
    records, changes = prepare(data, state)
    counts = Counter(action for _, action, _, _ in changes)
    print(REPO, state.get("board", "issues only"), "apply" if args.apply else "dry run",
          dict(counts), flush=True)
    if not args.apply:
        for key, action, fields, _ in changes:
            target = records[key]["url"] if key in records else "(new issue)"
            if action == "update":
                changed = [k for k, v in fields.items() if records[key][k] != v]
                target += " [" + ", ".join(changed) + "]"
            print(action, key, target)
    if args.apply and changes:
        apply(state, records, changes)
        state = snapshot(args.project)
        records, remaining = prepare(data, state)
        require(not remaining, f"Read-back found {len(remaining)} pending changes. Inspect a dry run.")
    if args.report:
        receipt = {"repo": REPO, "project": state.get("board"), "version": data["version"],
                   "apply": args.apply, "changes": dict(counts),
                   "issues": {k: v["url"] for k, v in records.items()}}
        with args.report.open("x", encoding="utf-8") as f:
            json.dump(receipt, f, indent=2)
            f.write("\n")
    print(f"{len(records)} existing issue keys verified. {'No writes.' if not args.apply or not changes else 'Read-back passed.'}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as exc:
        sys.exit(f"Stopped. Inspect a fresh dry run before retrying. {exc}")
