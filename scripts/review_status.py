"""Check one linked ticket. Only an explicit repair can move an open card."""

import argparse
import subprocess
import sys
from contextlib import nullcontext
from datetime import datetime

if __package__:
    from .draft_recovery import ticket_key
    from .sync_github import OWNER, REPO, graphql, require, writer_lock
else:
    from draft_recovery import ticket_key
    from sync_github import OWNER, REPO, graphql, require, writer_lock

READ = """
query($ticket:Int!) {
  viewer { login }
  user(login:"SanyaBoroda4") {
    projectV2(number:1) {
      id title closed viewerCanUpdate
      field(name:"Status") { ... on ProjectV2SingleSelectField { id options { id name } } }
    }
  }
  repository(owner:"SanyaBoroda4",name:"sharekit") {
    issue(number:$ticket) {
      number title body state stateReason author { login } repository { nameWithOwner }
      timelineItems(last:1,itemTypes:[REOPENED_EVENT]) {
        nodes { ... on ReopenedEvent { createdAt } }
      }
      projectItems(first:10,includeArchived:true) {
        totalCount nodes { id isArchived project { id }
          fieldValueByName(name:"Status") {
            ... on ProjectV2ItemFieldSingleSelectValue { optionId name }
          }
        }
      }
      closedByPullRequestsReferences(first:10,includeClosedPrs:true) {
        totalCount nodes {
          number state mergedAt headRefName baseRefName headRefOid author { login }
          headRepository { nameWithOwner }
          repository { nameWithOwner }
          closingIssuesReferences(first:2) { totalCount nodes { number repository { nameWithOwner } } }
        }
      }
    }
  }
}
"""
UPDATE = """
mutation($project:ID!, $item:ID!, $field:ID!, $option:String!) {
  updateProjectV2ItemFieldValue(input:{
    projectId:$project, itemId:$item, fieldId:$field, value:{singleSelectOptionId:$option}
  }) { projectV2Item { id } }
}"""


def complete(page):
    require(page["totalCount"] == len(page["nodes"]), "Incomplete GitHub results.")
    return page["nodes"]


def inspect(data, ticket):
    issue = data["repository"]["issue"]
    key = ticket_key(issue, ticket)
    project = data["user"]["projectV2"]
    require(
        data["viewer"]["login"] == OWNER
        and project["title"] == "ShareKit"
        and not project["closed"]
        and project["viewerCanUpdate"],
        "Check the ShareKit project and account.",
    )
    cards = [x for x in complete(issue["projectItems"]) if x["project"]["id"] == project["id"]]
    require(len(cards) == 1 and not cards[0]["isArchived"], "Expected one active ShareKit card.")
    card = cards[0]
    field = project["field"]
    options = {x["name"]: x["id"] for x in field["options"]}
    require(
        len(options) == len(field["options"])
        and {"In Progress", "In Review", "Done"} <= options.keys(),
        "Check status options.",
    )
    value = card["fieldValueByName"]
    require(
        value and value["name"] in options and options[value["name"]] == value["optionId"],
        "Unknown card status.",
    )
    states = set()
    linked = complete(issue["closedByPullRequestsReferences"])
    for pr in linked:
        targets = complete(pr["closingIssuesReferences"])
        require(
            pr["repository"]["nameWithOwner"] == REPO
            and (pr["headRepository"] or {}).get("nameWithOwner") == REPO
            and (pr["author"] or {}).get("login") == OWNER
            and pr["baseRefName"] == "main"
            and pr["headRefName"].startswith(f"codex/{key.lower()}-issue-{ticket}-")
            and len(targets) == 1
            and targets[0]["number"] == ticket
            and targets[0]["repository"]["nameWithOwner"] == REPO,
            "Inspect PR identity and links.",
        )
        states.add(pr["state"])
    require(states and states <= {"OPEN", "MERGED", "CLOSED"}, "Check for a linked ShareKit PR.")
    if issue["state"] == "CLOSED":
        require(
            issue["stateReason"] == "COMPLETED" and "MERGED" in states and "OPEN" not in states,
            "Inspect the closed issue and its PRs.",
        )
        expected = "Done"
    else:
        require(issue["state"] == "OPEN" and value["name"] != "Done", "Inspect issue status.")
        if "MERGED" in states:
            reopened = issue["timelineItems"]["nodes"]
            latest_merge = max(
                datetime.fromisoformat(pr["mergedAt"]) for pr in linked if pr["state"] == "MERGED"
            )
            require(
                len(reopened) == 1
                and datetime.fromisoformat(reopened[0]["createdAt"]) > latest_merge,
                "Wait for the merge to settle before checking again.",
            )
        expected = "In Review" if "OPEN" in states else "In Progress"
    target = {
        "project": project["id"],
        "item": card["id"],
        "field": field["id"],
        "option": options[expected],
    }
    return value["name"], expected, target


def check(ticket, call=graphql, *, apply=False):
    """Observe native automation first. Never close, reopen, or mark an issue done."""
    with writer_lock() if apply else nullcontext():
        initial = call(READ, ticket=ticket)
        current, expected, target = inspect(initial, ticket)
        print(f"#{ticket} | board {current} | expected {expected}")
        if current == expected:
            return True
        if not apply or expected == "Done":
            return False
        require(
            call(READ, ticket=ticket) == initial, "GitHub changed before repair. Inspect again."
        )
        call(UPDATE, **target)
        actual, wanted, confirmed = inspect(call(READ, ticket=ticket), ticket)
        print(f"#{ticket} | after repair {actual} | expected {wanted}")
        return actual == wanted == expected and confirmed == target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ticket", type=int)
    parser.add_argument("--apply", action="store_true", help="Repair one verified open card.")
    args = parser.parse_args()
    try:
        if not check(args.ticket, apply=args.apply):
            sys.exit("Status mismatch. Review the issue and its PRs.")
    except (
        KeyError,
        TypeError,
        ValueError,
        RuntimeError,
        OSError,
        subprocess.SubprocessError,
    ) as exc:
        sys.exit(f"Stopped. Read the current state before retrying. {exc}")
