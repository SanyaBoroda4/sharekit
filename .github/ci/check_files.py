"""Small file and template checks to complement GitHub secret scanning."""
from pathlib import Path, PurePosixPath
import subprocess
import sys


# Match the entire small file, including nesting. A commented-out or duplicate
# setting must never count as the active schedule. Review edits with this snapshot.
REVIEWED_DEPENDABOT = """\
version: 2
updates:
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
    commit-message:
      prefix: "chore(deps)"
"""


def check_dependabot(text):
    if text.splitlines() != REVIEWED_DEPENDABOT.splitlines():
        raise ValueError("Dependabot configuration changed. Review the update schedule and commit prefix.")


def private_path(name):
    path = PurePosixPath(name.lower())
    return (
        bool(set(path.parts) & {"local-only", ".vercel", ".idea"})
        or path.suffix in {".pem", ".key"}
        or path.name == ".env"
        or (path.name.startswith(".env.") and path.name != ".env.example")
    )


def validate(name, text, required):
    for marker in required:
        if marker not in text:
            raise ValueError(f"{name} needs {marker!r}.")


def main():
    names = subprocess.check_output(["git", "ls-files", "-z"]).decode("utf-8", "replace").split("\0")
    if any(private_path(name) for name in names if name):
        raise ValueError("Remove tracked private files. Rotate any exposed credentials.")
    check_dependabot(Path(".github/dependabot.yml").read_text(encoding="utf-8"))
    requirements = {
        ".github/pull_request_template.md": ("Closes #", "## Test plan", "## Risk and rollback"),
        ".github/ISSUE_TEMPLATE/task.md": ("## Ticket link", "## Test plan", "## Acceptance criteria"),
        "AGENTS.md": ("unittest", "main", "draft PR"),
    }
    for name, markers in requirements.items():
        validate(name, Path(name).read_text(encoding="utf-8"), markers)
    print("Tracked paths, templates, update schedule and agent instructions checked.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(str(error))
