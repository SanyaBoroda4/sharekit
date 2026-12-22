"""Synthetic pull requests for SK-005 / DLV-04. No credentials or network."""
import unittest

from verify_pr import check


class PolicyTests(unittest.TestCase):
    def setUp(self):
        self.issue = {
            "number": 23, "title": "[SK-014] Protect the booking schedule",
            "repository": {"nameWithOwner": "SanyaBoroda4/sharekit"},
            "body": "<!-- sharekit:SK-014 -->\n### REQ-005 · Double booking\n### REQ-012 · Maintenance",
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
                       "codex/sk-014-issue-99", "codex/sk-014-issue-bad-number"):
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
