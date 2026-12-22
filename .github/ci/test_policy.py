"""Synthetic pull requests for SK-005 / DLV-04. No credentials or network."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from verify_pr import check


class PolicyTests(unittest.TestCase):
    def setUp(self):
        self.issue = {
            "number": 23, "title": "[SK-014] Protect the booking schedule",
            "repository": {"nameWithOwner": "SanyaBoroda4/sharekit"},
            "body": (
                "<!-- sharekit:SK-014 -->\n<!-- managed:start -->\n"
                "## Estimate assumptions\nRelated to REQ-020.\n"
                "## Acceptance and context\n### REQ-005 · Double booking\n"
                "See also REQ-022.\n### REQ-012 · Maintenance\n"
                "## Evidence\n### REQ-021 · Background\n<!-- managed:end -->\n"
                "### REQ-023 · Outside the managed block"
            ),
        }
        self.subject = "fix(booking): reject an overlapping loan [SK-014] (#23)"
        self.pr = {
            "title": self.subject, "headRefName": "codex/sk-014-issue-23-booking",
            "author": {"__typename": "User", "login": "example"},
            "body": "Closes #23 · SK-014 · REQ-005 · REQ-012\n\n## Test plan\nTry two bookings at once.",
            "closingIssuesReferences": {"totalCount": 1, "nodes": [self.issue]},
        }

    def run_check(self, messages=None):
        check(self.pr, [self.subject] if messages is None else messages, "SanyaBoroda4/sharekit")

    def test_valid_task_and_actual_issue_number_can_differ(self):
        self.run_check()

    def test_reject_mixed_or_incidental_requirements(self):
        for ids in ("REQ-005 · REQ-222", "REQ-005 · DLV-04", "REQ-005 · REQ-12",
                    "REQ-020", "REQ-021", "REQ-022", "REQ-023"):
            self.pr["body"] = f"Closes #23 · SK-014 · {ids}\n## Test plan\nTwo bookings."
            with self.subTest(ids=ids), self.assertRaisesRegex(ValueError, "requirement"):
                self.run_check()

    def test_misplaced_claim_must_not_expand_scope(self):
        self.pr["body"] += "\n## What changed\nAlso implements REQ-222."
        with self.assertRaisesRegex(ValueError, "requirement"):
            self.run_check()

    def test_examples_in_evidence_do_not_declare_scope(self):
        # The issue-sync PR uses a booking requirement as an example.
        self.pr["body"] = "Closes #23 · SK-014 · REQ-005\r\n## Evidence\r\nCompare REQ-222."
        self.run_check()
        self.pr["body"] = "Closes #23 · SK-014\r\n## Evidence\r\nCompare REQ-005."
        with self.assertRaisesRegex(ValueError, "requirement"):
            self.run_check()

    def test_legacy_branch_and_delivery_requirement(self):
        self.pr["headRefName"] = "codex/sk-014-github-sync"
        self.issue["body"] = self.issue["body"].replace("REQ-005", "DLV-03").replace("\n", "\r\n")
        self.pr["body"] = "Closes #23 · SK-014 · DLV-03\n## Evidence\nCompare REQ-005."
        self.run_check()

    def test_missing_or_broken_issue_metadata_fails_cleanly(self):
        original = self.issue["body"]
        for body in (None, "", original.replace("<!-- managed:end -->", ""),
                     original.replace("## Acceptance and context", "## Unrelated")):
            self.issue["body"] = body
            with self.subTest(body=body), self.assertRaises(ValueError):
                self.run_check()

    def test_scope_line_must_match_the_actual_closing_issue_and_task(self):
        original = self.pr["body"]
        for line in ("Closes #99 · SK-014 · REQ-005", "Closes #23 · SK-999 · REQ-005",
                     "Closes #23 · SK-014 · REQ-005 · SK-099"):
            self.pr["body"] = line + "\n## Evidence\nSK-014 was tested."
            with self.subTest(line=line), self.assertRaises(ValueError):
                self.run_check()

    def test_plan_stops_at_peer_or_parent_heading(self):
        for heading in ("## Risk", "# Risk", "  ##\tRisk"):
            self.pr["body"] = "Closes #23 · SK-014 · REQ-005\n## Test plan\n<!-- pending -->\n" + heading + "\nNone"
            with self.subTest(heading=heading), self.assertRaisesRegex(ValueError, "test plan"):
                self.run_check()

    def test_unicode_plan_or_later_evidence_is_valid(self):
        for plan in ("## Tests\n请同时预订两次。", "## Test plan\n<!-- empty -->\n## Evidence\nTwo sessions."):
            self.pr["body"] = "Closes #23 · SK-014 · REQ-005\n" + plan
            self.run_check()

    def test_sample_code_cannot_end_evidence(self):
        for mark in ("```", "~~~~"):
            self.pr["body"] = (
                "Closes #23 · SK-014 · REQ-005\n## Evidence\n"
                f"{mark}sh\n# sample data\nshow REQ-222\n{mark}\n"
                "Compare REQ-222 with the sample."
            )
            self.run_check()

    def test_sample_heading_cannot_start_evidence(self):
        for code in ("```md\n## Evidence\n```", "~~~~\n~~~\n## Evidence\n~~~~"):
            self.pr["body"] = (
                "Closes #23 · SK-014 · REQ-005\n## Tests\nRun the sample.\n"
                f"{code}\nAlso implements REQ-222."
            )
            with self.subTest(code=code), self.assertRaisesRegex(ValueError, "requirement"):
                self.run_check()

    def test_sample_requirement_heading_cannot_assign_work(self):
        self.issue["body"] = self.issue["body"].replace(
            "## Evidence", "```md\n### REQ-222 · Example\n```\n## Evidence")
        self.pr["body"] = "Closes #23 · SK-014 · REQ-222\n## Tests\nTry it."
        with self.assertRaisesRegex(ValueError, "requirement"):
            self.run_check()

    def test_examples_never_hide_the_following_section(self):
        for sample in ("```python -m unittest```", "- ~~~sh\n  run\n  ~~~",
                       "1. ```sh\n   run\n   ```", "```html\n<!--\n```"):
            with self.subTest(sample=sample):
                self.pr["body"] = (
                    f"Closes #23 · SK-014 · REQ-005\n## Evidence\n{sample}\n"
                    "## What changed\nAlso implements REQ-222."
                )
                with self.assertRaisesRegex(ValueError, "requirement"):
                    self.run_check()
                self.pr["body"] = self.pr["body"].replace("REQ-222", "REQ-005")
                self.run_check()

    def test_multiline_template_comments_cannot_fill_an_empty_plan(self):
        self.pr["body"] = (
            "Closes #23 · SK-014 · REQ-005\n## Tests\n"
            "<!-- template\n## Evidence\n```\nhidden example\n```\n-->\n## Risk\nNone"
        )
        with self.assertRaisesRegex(ValueError, "test plan"):
            self.run_check()

    def test_unclosed_markup_requires_correction(self):
        for sample in ("~~~python\ncode", "<!-- draft"):
            self.pr["body"] = f"Closes #23 · SK-014 · REQ-005\n## Evidence\n{sample}"
            with self.subTest(sample=sample), self.assertRaisesRegex(ValueError, "Close the"):
                self.run_check()

    def test_wrong_title_suffix(self):
        self.pr["title"] = self.subject.replace("(#23)", "(#24)")
        with self.assertRaisesRegex(ValueError, "title"):
            self.run_check()

    def test_stale_revision_stops_before_reading_commit_history(self):
        verifier = Path(__file__).with_name("verify_pr.py")
        with tempfile.TemporaryDirectory() as directory:
            metadata = Path(directory) / "pr.json"
            metadata.write_text(json.dumps({"headRefOid": "a" * 40}), encoding="utf-8")
            run = subprocess.run([sys.executable, "-IB", str(verifier.resolve()), str(metadata),
                                  "SanyaBoroda4/sharekit", "b" * 40, "c" * 40],
                                 cwd=directory, capture_output=True, text=True)
            self.assertNotEqual(run.returncode, 0)
            self.assertIn("stale", run.stderr)

    def test_missing_or_wrong_issue(self):
        self.pr["closingIssuesReferences"]["totalCount"] = 0
        with self.assertRaisesRegex(ValueError, "one closing issue"):
            self.run_check()
        self.pr["closingIssuesReferences"]["totalCount"] = 1
        self.issue["number"] = 24
        with self.assertRaisesRegex(ValueError, "23|24"):
            self.run_check()

    def test_unrelated_repository_or_wrong_marker(self):
        self.issue["repository"]["nameWithOwner"] = "other/repo"
        with self.assertRaisesRegex(ValueError, "repository"):
            self.run_check()
        self.issue["repository"]["nameWithOwner"] = "SanyaBoroda4/sharekit"
        self.issue["body"] = self.issue["body"].replace("SK-014", "SK-004")
        with self.assertRaisesRegex(ValueError, "marker"):
            self.run_check()

    def test_branch_keys_and_numbers_must_match(self):
        for branch in ("main", "codex/sk-015-booking", "codex/sk-014-issue-99-booking",
                       "codex/sk-014-issue-99", "codex/sk-014-issue-bad-number",
                       "codex/sk-014-booking-issue-99", "codex/sk-014-booking-issue-99-more",
                       "codex/sk-014-issue-23-booking-issue-99"):
            self.pr["headRefName"] = branch
            with self.subTest(branch=branch), self.assertRaisesRegex(ValueError, "branch"):
                self.run_check()

    def test_every_commit_is_checked(self):
        for bad in ("changes", "fix: adjust schedule [SK-014] (#230)", "docs: note [SK-114] (#23)"):
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, "commit"):
                self.run_check([bad, self.subject])
        with self.assertRaisesRegex(ValueError, "commit"):
            self.run_check([])

    def test_missing_requirement_or_real_test_plan(self):
        self.pr["body"] = "Closes #23 · SK-014 · REQ-222\n## Evidence\nTwo sessions."
        with self.assertRaisesRegex(ValueError, "requirement"):
            self.run_check()
        self.pr["body"] = "Closes #23 · SK-014 · REQ-005\n## Test plan\n<!-- add evidence -->\n## Risk\nNone"
        with self.assertRaisesRegex(ValueError, "test plan"):
            self.run_check()

    def test_automation_exception_needs_a_bot_identity(self):
        self.pr.update(headRefName="dependabot/github_actions/actions/checkout-7", body="",
                       title="chore(deps): bump checkout", closingIssuesReferences={"totalCount": 0})
        self.pr["author"] = {"__typename": "User", "login": "dependabot"}
        with self.assertRaises(ValueError):
            self.run_check(["chore(deps): bump checkout"])
        self.pr["author"]["__typename"] = "Bot"
        self.run_check(["chore(deps): bump checkout"])
        with self.assertRaises(ValueError):
            self.run_check(["update"])


if __name__ == "__main__":
    unittest.main()
