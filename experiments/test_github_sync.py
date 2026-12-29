"""Offline Stage 4 checks. All GitHub records and responses here are synthetic."""
from contextlib import redirect_stderr, redirect_stdout
from copy import deepcopy
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import sync_github as sync


class SyncTests(unittest.TestCase):
    def setUp(self):
        self.plan = json.loads((sync.ROOT / 'backlog/backlog.json').read_text(encoding='utf-8'))
        self.s = {"repo": "test_repo", "project": "test_project", "issues": [], "members": set()}

    def fake(self, query, **variables):
        if "input" not in variables:
            self.assertEqual(sync.READ_ISSUE, query)
            row = next(r for r in self.s["issues"] if r["id"] == variables["id"])
            return {"node": dict(deepcopy(row), repository={"id": self.s["repo"]})}
        input = variables["input"]
        if query == sync.CREATE:
            i = len(self.s["issues"]) + 1
            node = {"id": "id" + str(i), "number": i, "url": f"example.invalid/{i}",
                    "title": input["title"], "body": input["body"], "author": {"login": sync.OWNER},
                    "parent": None, "state": "OPEN"}
            if "parentIssueId" in input:
                self.assertIn(input["parentIssueId"], {n["id"] for n in self.s["issues"]})
                node["parent"] = {"id": input["parentIssueId"]}
            if input.get("projectV2Ids"):
                self.assertEqual(input["projectV2Ids"], [self.s["project"]])
                self.s["members"].add(node["id"])
            self.s["issues"].append(node)
            return {"createIssue": {"issue": node}}
        if query == sync.UPDATE:
            row = next(r for r in self.s["issues"] if r["id"] == input["id"])
            self.assertTrue(set(input) in ({"id", "title"}, {"id", "body"}, {"id", "title", "body"}))
            for field in set(input) - {"id"}:
                self.assertNotEqual(input[field], row[field])
            row.update(input)
        elif query == sync.ADD:
            self.s["members"].add(input["contentId"])
        else:
            self.fail("Unexpected write")

    def run_sync(self, limit=None):
        existing, changes = sync.prepare(self.plan, self.s)
        sync.apply(self.s, existing, changes[:limit], self.fake, lambda _: None)
        return changes

    def test_induction_additions(self):
        children = [f"SK-{n:03d}" for n in range(57, 61)]
        existing, changes = sync.prepare(self.plan, self.s)
        old = [c for c in changes if c[0] not in ["EP-11", *children]]
        self.assertEqual(66, len(old))
        sync.apply(self.s, existing, old, self.fake, lambda _: None)
        self.assertEqual([(key, "create") for key in ["EP-11", *children]],
                         [(k, action) for k, action, _, _ in self.run_sync()])
        parent, *tasks = self.s["issues"][-5:]
        for task in tasks:
            self.assertEqual(parent["id"], task["parent"]["id"])
        self.assertEqual([], self.run_sync())

    def test_engineering_followups_add_only_one_parent_and_five_unscheduled_tasks(self):
        full = deepcopy(self.plan)
        children = [f"SK-{n:03d}" for n in range(52, 57)]
        expected = ["EP-10", *children]
        refs = [f"DLV-{n:02d}" for n in range(9, 14)]
        for field, keys in (("items", refs), ("epics", ["EP-10"]), ("tickets", children)):
            self.plan[field] = [row for row in self.plan[field] if row["id"] not in keys]
        self.assertEqual(65, len(self.run_sync()))
        self.plan = full
        self.assertEqual([(key, "create") for key in expected],
                         [(k, action) for k, action, _, _ in self.run_sync()])
        parent, *tasks = self.s["issues"][-6:]
        for task, ref in zip(tasks, refs, strict=True):
            self.assertEqual(parent["id"], task["parent"]["id"])
            self.assertIn("EP-10 · Unscheduled", task["body"])
            self.assertIn("### " + ref + " · ", task["body"])
        self.assertEqual(71, len(self.s["members"]))
        self.assertEqual([], self.run_sync())

    def test_interrupted_sync_resumes_without_duplicate_issues(self):
        first = self.run_sync(17)
        self.assertEqual(71, len(first))
        self.assertEqual(54, len(self.run_sync()))
        self.assertEqual([], self.run_sync())
        self.assertEqual(71, len(self.s["members"]))
        self.assertEqual(60, sum(bool(i["parent"]) for i in self.s["issues"]))

    def test_missing_card_is_restored_without_recreating_closed_issue(self):
        self.run_sync()
        row = self.s["issues"][-1]
        row["state"] = "CLOSED"
        self.s["members"].remove(row["id"])
        self.assertEqual(["add"], [change[1] for change in self.run_sync()])
        self.assertEqual("CLOSED", row["state"])
        self.assertEqual([], self.run_sync())

    def test_response_lost_after_creation_does_not_duplicate_on_retry(self):
        existing, changes = sync.prepare(self.plan, self.s)

        def timeout(query, **variables):
            self.fake(query, **variables)
            raise TimeoutError("created but response lost")

        with self.assertRaises(TimeoutError):
            sync.apply(self.s, existing, changes, timeout, lambda _: None)
        self.assertEqual(1, len(self.s["issues"]))
        self.assertEqual(70, len(self.run_sync()))
        self.assertEqual(71, len(self.s["issues"]))
        self.assertEqual([], self.run_sync())

    def test_keep_human_notes_and_change_only_one_issue(self):
        self.run_sync()
        row = next(r for r in self.s["issues"] if r["title"].startswith("[SK-014]"))
        original = row["body"]
        row["title"] = "Old summary"
        row["body"] = "Reminder\r\n" + original.replace("5h", "old") + "\nDesk notes"
        row["state"] = "CLOSED"
        changes = self.run_sync()
        self.assertEqual([("SK-014", "update")], [(k, a) for k, a, _, _ in changes])
        self.assertEqual("Reminder\r\n" + original + "\nDesk notes", row["body"])
        self.assertEqual("CLOSED", row["state"])
        self.assertEqual([], self.run_sync())

    def test_duplicate_or_corrupt_marker_stops_before_writes(self):
        self.run_sync()
        sample = self.s["issues"][-1].copy()
        self.s["issues"].append(sample)
        with self.assertRaisesRegex(ValueError, "duplicate key"):
            self.run_sync()
        self.s["issues"].pop()
        for body in ("lost marker", sample["body"].replace(sync.END, ""), sample["body"] * 2):
            self.s["issues"][-1]["body"] = body
            with self.assertRaises(ValueError):
                self.run_sync()

    def test_note_saved_after_preview_survives_update(self):
        self.run_sync()
        row = self.s["issues"][-1]
        expected = row["body"]
        row["body"] = expected.replace("## Acceptance and context", "Old text")
        existing, changes = sync.prepare(self.plan, deepcopy(self.s))
        row["body"] += "\r\nDesk note saved during sync"
        with self.assertRaisesRegex(ValueError, "changed"):
            sync.apply(self.s, existing, changes, self.fake, lambda _: None)
        self.assertTrue(row["body"].endswith("Desk note saved during sync"))
        self.run_sync()
        self.assertEqual(expected + "\r\nDesk note saved during sync", row["body"])

    def test_evidence_is_human_owned_even_when_the_task_changes(self):
        self.run_sync()
        row = next(r for r in self.s["issues"] if r["title"].startswith("[SK-004]"))
        before = row["body"].split("## Evidence\n", 1)[0]
        evidence = "## Evidence\r\nTests passed. Actual 45 minutes.\r\n" + sync.END + "\nNote"
        row["body"] = before + evidence
        self.assertEqual([], self.run_sync())
        row["body"] = before.replace("## Acceptance and context", "old") + evidence
        self.assertEqual(1, len(self.run_sync()))
        self.assertEqual(before + evidence, row["body"])
        self.assertEqual([], self.run_sync())

    def test_missing_or_duplicate_evidence_heading_stops_sync(self):
        self.run_sync()
        row = self.s["issues"][-1]
        original = row["body"]
        for replacement in ("Old text", "## Evidence\n## Evidence"):
            row["body"] = original.replace("## Evidence", replacement)
            with self.assertRaisesRegex(ValueError, "Evidence"):
                self.run_sync()

    def test_wrong_parent_prevents_any_writes(self):
        self.run_sync()
        self.s["issues"][0]["title"] = "Old title"
        self.s["issues"][-1]["parent"] = {"id": "wrong parent"}
        with self.assertRaisesRegex(ValueError, "Check parent"):
            self.run_sync()
        self.assertEqual("Old title", self.s["issues"][0]["title"])

    def test_preview_lists_changes_without_writing(self):
        self.run_sync()
        row = self.s["issues"][-1]
        key = row["title"][1:7]
        row["title"] = "Edited title"
        out = StringIO()
        with patch("sys.argv", ["sync_github.py", "--project", "1"]), \
                patch.object(sync, "snapshot", return_value=self.s), \
                patch.object(sync, "apply") as write, redirect_stdout(out):
            sync.main()
        write.assert_not_called()
        self.assertIn(f"update {key} {row['url']} [title]", out.getvalue())

    def test_invalid_report_location_fails_before_sync(self):
        with TemporaryDirectory() as tmp, patch.object(Path, "home", return_value=Path(tmp)), \
                patch("sys.argv", ["sync_github.py", "--issues-only", "--apply",
                                   "--report", str(Path(tmp) / "missing" / "run.json")]), \
                patch.object(sync, "snapshot", side_effect=AssertionError("unexpected read")), \
                redirect_stderr(StringIO()):
            with self.assertRaises(SystemExit) as stopped:
                sync.main()
            self.assertEqual(2, stopped.exception.code)

    def test_external_lookalikes_do_not_block_or_receive_updates(self):
        self.run_sync()
        external = dict(self.s["issues"][-1], number=901, id="external",
                        author={"login": "someone-else"}, state="CLOSED")
        self.s["issues"].append(external)
        self.assertEqual([], self.run_sync())
        external["body"] = "A question about this ticket"
        self.assertEqual([], self.run_sync())

    def test_only_external_match_stops_before_creation(self):
        for title, body in (("[ep-01] Question", ""), ("Question", "<!-- ShareKit:sk-001 -->")):
            with self.subTest(title=title):
                self.s["issues"] = [{"number": 902, "title": title, "body": body,
                                     "author": {"login": "other"}}]
                with self.assertRaisesRegex(ValueError, "author"):
                    sync.prepare(self.plan, self.s)

    def test_second_apply_stops_before_snapshot_and_failure_releases_lock(self):
        calls = []

        def first_snapshot(_):
            calls.append("snapshot")
            if len(calls) == 1:
                with self.assertRaisesRegex(RuntimeError, "already running"):
                    sync.main()
            raise RuntimeError("simulated outage")

        with TemporaryDirectory() as tmp, patch.object(Path, "home", return_value=Path(tmp)), \
                patch("sys.argv", ["sync_github.py", "--issues-only", "--apply"]), \
                patch.object(sync, "snapshot", side_effect=first_snapshot):
            for _ in range(2):
                with self.assertRaisesRegex(RuntimeError, "simulated outage"):
                    sync.main()
        self.assertEqual(["snapshot", "snapshot"], calls)

    def test_unrelated_issue_ignored_and_untrusted_author_rejected(self):
        self.s["issues"].append({"id": "unrelated", "title": "Question", "body": "Test", "number": 900})
        self.run_sync()
        self.assertEqual([], self.run_sync())
        self.s["issues"][-1]["author"] = {"login": "someone-else"}
        with self.assertRaisesRegex(ValueError, "author"):
            self.run_sync()

    def test_pages_include_both_open_and_closed_issues_and_cards(self):
        def fetch(query, **variables):
            after = variables["after"]
            page = {"pageInfo": {"hasNextPage": after is None, "endCursor": "p2"}}
            key = "b" if after else "a"
            if query == sync.ISSUES:
                self.assertIn("[OPEN,CLOSED]", query)
                return {"viewer": {"login": sync.OWNER}, "repository": {
                    "id": "repo", "nameWithOwner": sync.REPO, "hasIssuesEnabled": True,
                    "viewerPermission": "ADMIN", "issues": dict(page, nodes=[{"id": key}])}}
            self.assertEqual(sync.PROJECT, query)
            return {"user": {"projectV2": {"id": "test", "title": "ShareKit", "closed": False,
                    "viewerCanUpdate": True, "url": "example.invalid",
                    "items": dict(page, nodes=[{"content": {"id": key}}, {"content": None}])}}}
        state = sync.snapshot(1, call=fetch)
        self.assertEqual({"a", "b"}, state["members"])
        self.assertEqual([{"id": "a"}, {"id": "b"}], state["issues"])

    def test_no_project_and_unapproved_plans(self):
        self.s["project"] = None
        self.run_sync()
        self.assertFalse(self.s["members"])
        self.assertEqual([], self.run_sync())
        self.plan["stage3"]["status"] = "proposed"
        with self.assertRaisesRegex(ValueError, "Approval missing"):
            self.run_sync()
