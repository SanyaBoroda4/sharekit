"""Check the real closing issue, branch and non-merge commits without a write token."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys


CONVENTION = re.compile(
    r"(?:build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)"
    r"(?:\([a-z0-9][a-z0-9._/-]*\))?!?: \S.+"
)
BRANCH = re.compile(r"codex/sk-(\d{3})-(?:issue-(\d+)-|(?!issue-))[a-z0-9]+(?:-[a-z0-9]+)*")
REQUIREMENT = re.compile(r"\b(?:REQ-\d{3}|DLV-\d{2})\b")
PLAN = re.compile(r"^## (?:Test plan|Tests|Evidence)[ \t]*\n(.*?)(?=^## |\Z)", re.M | re.S | re.I)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check(pr, messages, repo):
    require(messages and all(CONVENTION.fullmatch(m) for m in messages),
            "Use a conventional commit subject for every non-merge commit.")
    author = pr.get("author") or {}
    branch = pr["headRefName"]
    if (author.get("__typename") == "Bot" and author.get("login") in {"dependabot", "dependabot[bot]"}
            and branch.startswith("dependabot/")):
        require(all(m.startswith("chore(deps): ") for m in [pr["title"], *messages]),
                "Dependabot must use the configured chore(deps) prefix.")
        return

    linked = pr["closingIssuesReferences"]
    require(linked["totalCount"] == 1 and len(linked["nodes"]) == 1,
            "Link exactly one closing issue with Closes #number.")
    issue = linked["nodes"][0]
    require(issue["repository"]["nameWithOwner"] == repo, "Link an issue in this repository.")
    keys = re.findall(r"<!-- sharekit:(SK-\d{3}) -->", issue["body"])
    require(len(keys) == 1 and issue["title"].startswith(f"[{keys[0]}] "),
            "Use a task with the matching ShareKit marker and issue title.")
    key, number = keys[0], str(issue["number"])
    match = BRANCH.fullmatch(branch)
    require(match and match[1] == key[3:] and match[2] in (None, number),
            f"Name the branch codex/{key.lower()}-issue-{number}-short-description.")
    suffix = f" [{key}] (#{number})"
    require(pr["title"].endswith(suffix), f"End the PR title with{suffix}.")
    require(all(m.endswith(suffix) for m in messages), f"End every commit subject with{suffix}.")
    body = re.sub(r"<!--.*?-->", "", pr["body"] or "", flags=re.S).replace("\r\n", "\n")
    issue_refs = set(REQUIREMENT.findall(issue["body"]))
    require(re.search(rf"\b{key}\b", body) and issue_refs.intersection(REQUIREMENT.findall(body)),
            f"Include {key} and a requirement from the linked task in the PR body.")
    plan = PLAN.search(body)
    require(plan and re.search(r"[A-Za-z0-9]", plan[1]), "Write a test plan or evidence under a ## heading.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("metadata", type=Path, help="GitHub pull request metadata in JSON format")
    parser.add_argument("repository")
    parser.add_argument("head")
    args = parser.parse_args()
    pr = json.loads(args.metadata.read_text(encoding="utf-8"))
    base, head = pr["baseRefOid"], pr["headRefOid"]
    require(all(re.fullmatch(r"[0-9a-f]{40}", sha) for sha in (base, head)), "Invalid revision.")
    require(head == args.head, "This check is stale. Use the latest revision.")
    log = subprocess.check_output(["git", "log", "--no-merges", "--format=%s", f"{base}..{head}", "--"])
    subjects = log.decode("utf-8", "replace").splitlines()
    check(pr, subjects, args.repository)
    print(f"Verified PR metadata and {len(subjects)} non-merge commits.")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Policy failed. {error}")
