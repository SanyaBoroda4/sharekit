"""Exercise the board rules offline. No project credentials or GitHub calls."""

from copy import deepcopy
from unittest import TestCase
from unittest.mock import Mock, patch

from scripts import review_status as board
from scripts.sync_github import OWNER, REPO


class BoardTests(TestCase):
    def setUp(self):
        quiet = patch("builtins.print")
        quiet.start()
        self.addCleanup(quiet.stop)
        self.viewer = {"login": OWNER}
        repo = {"nameWithOwner": REPO}
        card = {"id": "item", "project": {"id": "project"}, "isArchived": False}
        self.card = card
        self.pr = {
            "number": 80,
            "state": "OPEN",
            "headRefName": "codex/sk-007-issue-16-review-status",
            "headRefOid": "a" * 40,
            "baseRefName": "main",
            "author": self.viewer,
            "repository": repo,
            "headRepository": repo,
            "closingIssuesReferences": {
                "totalCount": 1,
                "nodes": [{"number": 16, "repository": repo}],
            },
        }
        self.issue = {
            "number": 16,
            "state": "OPEN",
            "stateReason": None,
            "author": self.viewer,
            "repository": repo,
            "title": "[SK-007] Test",
            "body": "<!-- sharekit:SK-007 -->",
            "closedByPullRequestsReferences": {"totalCount": 1, "nodes": [self.pr]},
            "projectItems": {"totalCount": 1, "nodes": [card]},
        }
        self.options = {
            name: str(i) for i, name in enumerate(["Todo", "In Progress", "In Review", "Done"])
        }
        self.project = {
            "title": "ShareKit",
            "closed": False,
            "id": "project",
            "viewerCanUpdate": True,
            "field": {
                "id": "status",
                "options": [{"name": k, "id": v} for k, v in self.options.items()],
            },
        }
        self.data = {
            "viewer": self.viewer,
            "repository": {"issue": self.issue},
            "user": {"projectV2": self.project},
        }
        self.set_status("In Review")
        self.writes = []
        lock = patch.object(board, "writer_lock")
        lock.start()
        self.addCleanup(lock.stop)

    def set_status(self, name):
        self.card["fieldValueByName"] = {"name": name, "optionId": self.options[name]}

    def api(self, query, **params):
        if query == board.READ:
            self.assertEqual(params, {"ticket": 16})
            return deepcopy(self.data)
        self.assertEqual(query, board.UPDATE)
        self.writes.append(params)
        self.set_status(next(k for k, v in self.options.items() if v == params["option"]))
        return {}

    def test_link_close_reopen_and_replay(self):
        self.assertTrue(board.check(16, self.api))
        self.pr["state"] = "CLOSED"
        self.assertFalse(board.check(16, self.api))
        self.assertEqual([], self.writes)
        self.assertTrue(board.check(16, self.api, apply=True))
        self.assertTrue(board.check(16, self.api, apply=True))
        self.assertEqual(
            [{"project": "project", "item": "item", "field": "status", "option": "1"}], self.writes
        )
        self.pr["state"] = "OPEN"
        self.assertTrue(board.check(16, self.api, apply=True))
        self.assertEqual("2", self.writes[-1]["option"])
        self.assertEqual(2, len(self.writes))

    def test_closed_issue_can_only_be_observed(self):
        self.issue.update(state="CLOSED", stateReason="COMPLETED")
        self.pr["state"] = "MERGED"
        self.assertFalse(board.check(16, self.api, apply=True))
        self.set_status("Done")
        self.assertTrue(board.check(16, self.api, apply=True))
        self.assertEqual([], self.writes)

    def test_merged_pr_waits_for_closure_unless_issue_was_reopened(self):
        self.pr["state"] = "MERGED"
        with self.assertRaisesRegex(ValueError, "settle"):
            board.check(16, self.api, apply=True)
        self.issue["stateReason"] = "REOPENED"
        self.set_status("In Progress")
        self.assertTrue(board.check(16, self.api, apply=True))
        self.assertEqual([], self.writes)

    def test_open_issue_with_done_card_is_never_overwritten(self):
        self.set_status("Done")
        with self.assertRaisesRegex(ValueError, "issue status"):
            board.check(16, self.api, apply=True)
        self.assertEqual([], self.writes)

    def test_second_open_pr_keeps_review_active(self):
        self.issue["closedByPullRequestsReferences"] = {
            "totalCount": 2,
            "nodes": [self.pr, dict(self.pr, number=81, state="CLOSED")],
        }
        self.assertTrue(board.check(16, self.api, apply=True))
        self.assertEqual([], self.writes)

    def test_ambiguous_or_foreign_records_prevent_writes(self):
        self.set_status("In Progress")
        for item, change in (
            (self.card, {"isArchived": True}),
            (self.project, {"viewerCanUpdate": False}),
            (self.issue, {"number": 17}),
            (self.pr, {"baseRefName": "release"}),
            (self.pr, {"author": {"login": "someone"}}),
            (self.pr, {"headRepository": None}),
            (self.pr, {"headRefName": "codex/sk-007-issue-17-review-status"}),
            (self.issue, {"closedByPullRequestsReferences": {"totalCount": 0, "nodes": []}}),
            (self.pr["closingIssuesReferences"], {"totalCount": 2}),
            (self.issue["projectItems"], {"totalCount": 11}),
            (self.issue["closedByPullRequestsReferences"], {"totalCount": 11}),
        ):
            with (
                self.subTest(change=change),
                patch.dict(item, change),
                self.assertRaises(ValueError),
            ):
                board.check(16, self.api, apply=True)
        self.assertEqual([], self.writes)

    def test_change_before_write_stops(self):
        self.set_status("In Progress")
        old = deepcopy(self.data)
        self.pr["headRefOid"] = "b" * 40
        api = Mock(side_effect=[old, self.data])
        with self.assertRaisesRegex(ValueError, "changed"):
            board.check(16, api, apply=True)
        self.assertEqual(2, api.call_count)

    def test_uncertain_write_is_not_repeated(self):
        self.pr["state"] = "CLOSED"
        api = Mock(side_effect=[self.data, self.data, TimeoutError()])
        with self.assertRaises(TimeoutError):
            board.check(16, api, apply=True)
        self.assertEqual(3, api.call_count)

    def test_wrong_readback_is_reported(self):
        self.pr["state"] = "CLOSED"
        api = Mock(side_effect=[self.data, self.data, {}, self.data])
        self.assertFalse(board.check(16, api, apply=True))
        self.assertEqual(4, api.call_count)
