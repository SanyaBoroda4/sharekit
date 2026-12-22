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
BRANCH = re.compile(r"codex/sk-([0-9]{3})-(?:issue-([0-9]+)-)?((?!issue-)[a-z0-9]+(?:-[a-z0-9]+)*)")
REQUIREMENT = re.compile(r"\b(?:REQ-[0-9]{3}|DLV-[0-9]{2})\b")
HEADING = re.compile(r" {0,3}(#{1,2})(?:[ \t]+(.*))?")
# A backtick in a backtick fence's info string makes the opener invalid.
FENCE = re.compile(r" {0,3}(?:(?:[-+*]|[0-9]{1,9}[.)])[ \t]+)?(`{3,}(?!.*`)|~{3,}).*")
FENCE_END = re.compile(r"[ \t]*(`{3,}|~{3,})[ \t]*")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def markdown_lines(text):
    """Keep code literal and skip template comments only outside code blocks."""
    lines = iter(text.splitlines())
    for line in lines:
        marker = FENCE.fullmatch(line)
        if marker:
            yield line, True
            for sample in lines:
                yield sample, True
                closing = FENCE_END.fullmatch(sample)
                if closing and closing[1].startswith(marker[1]):
                    break
            else:
                raise ValueError("Close the Markdown code block before the next section.")
            continue
        while "<!--" in line:
            prefix, _, comment = line.partition("<!--")
            while "-->" not in comment:
                comment = next(lines, None)
                require(comment is not None, "Close the HTML comment in the description.")
            line = prefix + comment.partition("-->")[2]
        yield line, False


def sections(text, *, omit_samples=False):
    """Group Markdown by top-level and second-level headings, including the preamble."""
    level, title, lines = 0, "", []
    for line, in_sample in markdown_lines(text):
        if in_sample:
            if not omit_samples:
                lines.append(line)
            continue
        heading = HEADING.fullmatch(line)
        if heading:
            yield level, title, "\n".join(lines)
            level = len(heading[1])
            title = (heading[2] or "").strip().rstrip("#").strip()
            lines = []
        else:
            lines.append(line)
    yield level, title, "\n".join(lines)


def assigned_requirements(issue_body):
    """Only headings generated from the backlog assign work to an issue."""
    start, end = "<!-- managed:start -->", "<!-- managed:end -->"
    require(issue_body.count(start) == issue_body.count(end) == 1,
            "Restore the synced requirement block on the issue.")
    managed, separator, _ = issue_body.partition(start)[2].partition(end)
    require(separator, "Check the order of the managed requirement markers.")
    acceptance = [text for level, title, text in sections(managed, omit_samples=True)
                  if level == 2 and title == "Acceptance and context"]
    require(len(acceptance) == 1, "Restore the issue's acceptance requirements.")
    return set(re.findall(rf"^###[ \t]+({REQUIREMENT.pattern})(?=[ \t]|$)", acceptance[0], re.M))


def check_description(body, key, number, assigned):
    parts = list(sections(body))
    first_line = parts[0][2].strip().partition("\n")[0]
    fields = re.split(r"[ \t]*[·,][ \t]*", first_line)
    require(fields[:2] == [f"Closes #{number}", key],
            f"Start with Closes #{number} · {key} · followed by the requirement IDs.")
    claimed = set(fields[2:])
    require(claimed and claimed <= assigned,
            f"Declare only requirements assigned to {key}. Allowed IDs: {', '.join(sorted(assigned))}.")

    # The tracker PR, for example, cites a booking requirement as sample data.
    has_plan = False
    for level, title, text in parts:
        heading = title.casefold() if level == 2 else ""
        if heading != "evidence":
            require(set(REQUIREMENT.findall(title + "\n" + text)) <= claimed,
                    "Declare each requirement on the first line. Put examples under ## Evidence.")
        if heading in {"test plan", "tests", "evidence"} and any(c.isalnum() for c in text):
            has_plan = True
    require(has_plan, "Write a test plan or evidence under a ## heading.")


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
    issue_body = issue.get("body") or ""
    keys = re.findall(r"<!-- sharekit:(SK-[0-9]{3}) -->", issue_body)
    require(len(keys) == 1 and issue["title"].startswith(f"[{keys[0]}] "),
            "Use a task with the matching ShareKit marker and issue title.")
    key, number = keys[0], str(issue["number"])
    match = BRANCH.fullmatch(branch)
    require(match and match[1] == key[3:] and match[2] in (None, number)
            and not re.search(r"(?:^|-)issue-[0-9]+(?:-|$)", match[3]),
            f"Name the branch codex/{key.lower()}-issue-{number}-short-description.")
    suffix = f" [{key}] (#{number})"
    require(pr["title"].endswith(suffix), f"End the PR title with{suffix}.")
    require(all(m.endswith(suffix) for m in messages), f"End every commit subject with{suffix}.")
    check_description(pr.get("body") or "", key, number, assigned_requirements(issue_body))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("metadata", type=Path, help="GitHub pull request metadata in JSON format")
    parser.add_argument("repository")
    parser.add_argument("head")
    parser.add_argument("base", help="Base revision from the same pull request event as the head")
    args = parser.parse_args()
    pr = json.loads(args.metadata.read_text(encoding="utf-8"))
    base, head = args.base, pr["headRefOid"]
    require(all(re.fullmatch(r"[0-9a-f]{40}", sha) for sha in (base, head)), "Invalid revision.")
    require(head == args.head, "This check is stale. Use the latest revision.")
    log = subprocess.check_output(["git", "log", "--no-merges", "--format=%s", f"{base}..{head}", "--"])
    subjects = log.decode("utf-8", "replace").splitlines()
    check(pr, subjects, args.repository)
    print(f"Verified PR metadata and {len(subjects)} non-merge commits.")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, TypeError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Policy failed. {error}")
