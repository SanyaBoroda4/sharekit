"""Offline Stage 4 checks. All GitHub records and responses here are synthetic."""
import json
import unittest

from scripts import sync_github as sync


class SyncTests(unittest.TestCase):
    def setUp(self):
        self.plan = json.loads((sync.ROOT / 'backlog/backlog.json').read_text(encoding='utf-8'))
        self.s = {"repo": "test_repo", "project": "test_project", "issues": [], "members": set()}

    def fake(self, query, *, input):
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
            self.assertEqual(set(input), {"id", "title", "body"})
            next(row for row in self.s["issues"] if row["id"] == input["id"]).update(input)
        elif query == sync.ADD:
            self.s["members"].add(input["contentId"])
        else:
            self.fail("Unexpected write")

    def run_sync(self, limit=None):
        existing, changes = sync.prepare(self.plan, self.s)
        sync.apply(self.s, existing, changes[:limit], self.fake, lambda _: None)
        return changes

    def test_interrupted_sync_resumes_without_duplicate_issues(self):
        first = self.run_sync(17)
        self.assertEqual(60, len(first))
        self.assertEqual(43, len(self.run_sync()))
        self.assertEqual([], self.run_sync())
        self.assertEqual(60, len(self.s["members"]))
        self.assertEqual(51, sum(bool(i["parent"]) for i in self.s["issues"]))

    def test_missing_card_is_restored_without_recreating_closed_issue(self):
        self.run_sync()
        row = self.s["issues"][-1]
        row["state"] = "CLOSED"
        self.s["members"].remove(row["id"])
        self.assertEqual(["add"], [change[1] for change in self.run_sync()])
        self.assertEqual("CLOSED", row["state"])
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
