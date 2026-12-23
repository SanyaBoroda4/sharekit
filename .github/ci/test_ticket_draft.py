"""Offline acceptance tests for SK-006. No GitHub writes or credentials required."""

import json
import subprocess
import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from scripts import draft_recovery as flow
from scripts import ticket_draft as cli


def connection(*rows):
    return {"totalCount": len(rows), "nodes": list(rows)}


class DraftTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home = patch.object(Path, "home", return_value=Path(tmp.name))
        home.start()
        self.addCleanup(home.stop)
        self.plan = flow.Plan(15, "codex/sk-006-issue-15-ticket-draft", "a" * 40, "b" * 40)
        self.journal = flow.Journal(15)
        self.pauses = []
        repo = {"nameWithOwner": flow.REPO}
        self.issue = {
            "number": 15,
            "state": "OPEN",
            "repository": repo,
            "author": {"login": flow.OWNER},
            "closedByPullRequestsReferences": connection(),
            "title": "[SK-006] Example",
            "body": "<!-- sharekit:SK-006 -->\n"
            "<!-- managed:start -->\n## Acceptance and context\n"
            "### DLV-05 · Stage 6\nExample\n## Evidence\n<!-- managed:end -->",
        }
        self.state = dict(
            repo,
            issue=self.issue,
            pullRequests=connection(),
            defaultBranchRef={"name": "main", "target": {"oid": self.plan.base}},
            ref={"target": {"oid": self.plan.head}},
        )
        self.pr = {
            "number": 80,
            "state": "OPEN",
            "isDraft": True,
            "headRepository": repo,
            "baseRefName": "main",
            "headRefName": self.plan.branch,
            "headRefOid": self.plan.head,
            "url": f"https://github.com/{flow.REPO}/pull/80",
            "closingIssuesReferences": connection({"number": 15, "repository": repo}),
        }
        self.api = Mock()
        self.api.read.side_effect = lambda *_: deepcopy(self.state)
        self.api.create.side_effect = self.create
        self.check = Mock(return_value=("Title", "Synthetic evidence"))

    def create(self, *_):
        self.state["pullRequests"] = connection(self.pr)
        self.issue["closedByPullRequestsReferences"] = connection({"number": 80})
        return 80

    def run_flow(self, publish=True):
        return flow.run(self.plan, self.api, self.check, publish=publish, sleep=self.pauses.append)

    def test_preview_never_publishes_even_if_remote_already_exists(self):
        self.run_flow(False)
        self.check.assert_called_once()
        self.api.create.assert_not_called()
        self.assertFalse(self.journal.path.exists())

    def test_branch_start_is_local_and_uses_the_checked_base(self):
        self.state["ref"] = None

        def git(*args):
            if args[0] == "rev-parse":
                return self.plan.base
            return ""

        with (
            patch.object(cli, "git", side_effect=git) as command,
            patch.object(cli, "approved", return_value=("SK-006", {"title": "A task"})),
        ):
            cli.start(15, "ticket-draft", self.api)
        command.assert_called_with("switch", "--no-track", "-c", self.plan.branch, self.plan.base)
        self.api.create.assert_not_called()

    def test_api_always_opens_a_draft_on_main(self):
        with patch.object(cli, "request", return_value={"number": 80}) as endpoint:
            self.assertEqual(80, cli.GitHub().create(self.plan.branch, "Title", "Body"))
        path, payload = endpoint.call_args.args
        self.assertEqual(f"repos/{flow.REPO}/pulls", path)
        self.assertIs(True, payload["draft"])
        self.assertEqual("main", payload["base"])
        self.assertEqual(self.plan.branch, payload["head"])

    def test_known_pr_disappearing_cannot_trigger_a_second_write(self):
        self.run_flow()
        self.state["pullRequests"] = connection()
        self.issue["closedByPullRequestsReferences"] = connection()
        with self.assertRaisesRegex(ValueError, "missing"):
            self.run_flow()
        self.api.create.assert_called_once()

    def test_corrupt_receipt_halts_publication(self):
        self.journal.append(self.plan, "sending")
        with self.journal.path.open("a", encoding="utf-8") as f:
            f.write('{"utc":')
        with self.assertRaises(ValueError):
            self.run_flow()
        self.api.create.assert_not_called()

    def test_ticket_change_during_checks_blocks_publication(self):
        def change(*_):
            self.issue["body"] += "\nRevised"
            return "Title", "Evidence"

        self.check.side_effect = change
        with self.assertRaisesRegex(ValueError, "Ticket changed"):
            self.run_flow()
        self.api.create.assert_not_called()

    def test_lost_response_and_process_restart_return_one_draft(self):
        def lost(*args):
            self.assertEqual(self.plan, flow.Journal(15).load())
            self.create(*args)
            raise TimeoutError("response lost")

        self.api.create.side_effect = lost
        self.assertIn("/pull/80", self.run_flow())
        fresh = flow.Journal(15)
        self.assertEqual(self.plan, fresh.load())
        self.assertIn("/pull/80", self.run_flow())
        self.api.create.assert_called_once()
        raw = fresh.path.read_text(encoding="utf-8")
        self.assertNotIn("Synthetic evidence", raw)
        events = [json.loads(s) for s in raw.splitlines()]
        self.assertTrue(all(e["utc"] and e["repo"] == flow.REPO for e in events))
        self.assertIn("sending", [e["event"] for e in events])
        self.assertEqual("open", events[-1]["event"])

    def test_crash_after_server_accepts_then_recover_from_disk(self):
        def crash(*args):
            self.create(*args)
            raise KeyboardInterrupt

        self.api.create.side_effect = crash
        with self.assertRaises(KeyboardInterrupt):
            self.run_flow()
        result = flow.recover(15, self.api, sleep=self.pauses.append)
        self.assertIn("/pull/80", result)
        self.api.create.assert_called_once()

    def test_no_retry_post_when_github_is_silent(self):
        self.api.create.side_effect = TimeoutError("request lost")
        with self.assertRaisesRegex(RuntimeError, "uncertain"):
            self.run_flow()
        self.assertEqual([1, 2], self.pauses)
        self.api.create.assert_called_once()
        self.api.create.side_effect = self.create
        self.assertIn("/pull/80", self.run_flow())
        self.assertEqual(2, self.api.create.call_count)

    def test_read_outage_has_bounded_exponential_backoff(self):
        self.api.read.side_effect = TimeoutError()
        with self.assertRaises(RuntimeError):
            self.run_flow()
        self.assertEqual([1, 2], self.pauses)
        self.api.create.assert_not_called()

    def test_new_pr_appears_during_checks(self):
        self.check.side_effect = lambda *_: self.create() and ("Title", "Evidence")
        self.assertIn("/pull/80", self.run_flow())
        self.api.create.assert_not_called()

    def test_existing_merged_is_terminal_even_after_branch_deletion(self):
        self.pr.update(state="MERGED", isDraft=False)
        self.create()
        self.issue["state"] = "CLOSED"
        self.state["ref"] = None
        self.state["defaultBranchRef"]["target"]["oid"] = "c" * 40
        self.assertIn("MERGED", self.run_flow())
        self.api.create.assert_not_called()

    def test_conflicts_are_never_published(self):
        for changes in (
            {"state": "CLOSED"},
            {"headRefOid": "e" * 40},
            {"baseRefName": "other"},
            {"headRepository": None},
            {"closingIssuesReferences": connection()},
        ):
            with self.subTest(changes=changes):
                self.state["pullRequests"] = connection(dict(self.pr, **changes))
                with self.assertRaises(ValueError):
                    self.run_flow()
        self.state["pullRequests"] = connection(self.pr, self.pr)
        with self.assertRaises(ValueError):
            self.run_flow()
        self.api.create.assert_not_called()

    def test_closed_wrong_author_or_already_linked_ticket_is_blocked(self):
        for changes in (
            {"state": "CLOSED"},
            {"number": 16},
            {"author": {"login": "other"}},
            {"closedByPullRequestsReferences": connection({"number": 81})},
        ):
            with self.subTest(changes=changes):
                self.state["issue"] = dict(self.issue, **changes)
                with self.assertRaises(ValueError):
                    self.run_flow()
        self.api.create.assert_not_called()

    def test_changed_branch_or_base_and_failed_check_do_not_publish(self):
        for name in ("ref", "defaultBranchRef"):
            self.state[name]["target"]["oid"] = "e" * 40
            with self.assertRaises(ValueError):
                self.run_flow()
            self.state[name]["target"]["oid"] = self.plan.head if name == "ref" else self.plan.base
        self.check.side_effect = subprocess.CalledProcessError(1, "tests")
        with self.assertRaises(subprocess.CalledProcessError):
            self.run_flow()
        self.api.create.assert_not_called()

    def test_another_writer_cannot_open_a_second_pr(self):
        with flow.writer_lock(), self.assertRaisesRegex(RuntimeError, "already running"):
            self.run_flow()
        self.api.read.assert_not_called()

    def test_wrong_ticket_and_missing_evidence_rejected_by_local_policy(self):
        subject = "feat(workflow): prepare a draft [SK-006] (#15)"
        notes = {
            "change": "Demo",
            "plan": "Replay twice",
            "risk": "Timeout",
            "rollback": "Stop and inspect",
            "evidence": "Synthetic replay passed",
        }
        title, body = cli.describe(self.plan, self.issue, [subject], notes)
        self.assertTrue(body.startswith("Closes #15 · SK-006 · DLV-05"))
        self.assertEqual(subject, title)
        for key in notes:
            with self.assertRaises(ValueError):
                cli.describe(self.plan, self.issue, [subject], dict(notes, **{key: " "}))
        with self.assertRaises(ValueError):
            cli.describe(self.plan, self.issue, [subject.replace("#15", "#16")], notes)
