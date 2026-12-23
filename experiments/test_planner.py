"""Offline examples for DLV-03. Only in-memory copies are changed."""

import csv
from contextlib import redirect_stderr
from io import StringIO
import json
import unittest
from unittest.mock import patch

from scripts.plan import ROOT, forecast, main, reconcile, render


class PlannerTests(unittest.TestCase):
    def setUp(self):
        self.plan = json.loads((ROOT / "backlog/backlog.json").read_text(encoding="utf-8"))

    def test_duplicate_ticket_is_rejected(self):
        ticket = next(t for t in self.plan["tickets"] if t["id"] == "SK-014")
        self.plan["tickets"].append(ticket.copy())
        with self.assertRaisesRegex(ValueError, "Duplicate ID"):
            render(self.plan)

    def test_double_booking_rule_reaches_the_ticket(self):
        rule = next(r for r in self.plan["items"] if r["id"] == "REQ-005")
        body = render(self.plan)["SK-014"]["body"]
        self.assertIn("REQ-005", body)
        self.assertIn(rule["ac"], body)

    def test_rerunning_the_plan_creates_no_duplicates(self):
        first = render(self.plan)
        self.assertTrue(first)
        second = reconcile(render(self.plan), first)
        self.assertCountEqual(second, [("unchanged", key) for key in first])

    def test_initial_forecast_matches_frozen_mvp(self):
        stage = self.plan["stage3"]
        with (ROOT / stage["baseline"]).open(encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        self.assertEqual(stage["status"], "approved")
        self.assertEqual(stage["approvedHours"], forecast(self.plan))
        self.assertEqual(len(rows), len(self.plan["stage1"]["ticketIds"]))
        self.assertEqual({row["id"] for row in rows}, set(self.plan["stage1"]["ticketIds"]))
        self.assertEqual(sum(float(r["hours"]) for r in rows), 180)
        self.assertEqual(stage["approvedHours"]["total"], 215)
        tasks = {t["id"]: t for t in self.plan["tickets"]}
        for row in rows:
            self.assertEqual(row, {k: str(tasks[row["id"]][k]) for k in row})

    def test_contingency_is_applied_to_delivery_once(self):
        stage = self.plan["stage3"]
        actual = forecast(self.plan)
        self.assertEqual(actual["active"], actual["delivery"] + actual["planning"])
        self.assertEqual(actual["total"], actual["deliveryWithBuffer"] + actual["planning"])
        self.assertEqual(actual["total"], actual["active"] + actual["buffer"])
        percentage = stage["deliveryBufferPercent"]
        self.assertGreaterEqual(actual["buffer"], actual["delivery"] * percentage / 100)
        self.assertLess(actual["buffer"] - 1, actual["delivery"] * percentage / 100)
        stage["deliveryBufferPercent"] = 0
        self.assertEqual(forecast(self.plan)["total"], actual["active"])

    def test_estimate_excludes_future_and_unscheduled_tickets(self):
        before = forecast(self.plan)
        for ticket in self.plan["tickets"]:
            if ticket["scope"] != "MVP":
                ticket["hours"] += 20
        self.assertEqual(before, forecast(self.plan))

    def test_estimate_basis_reaches_the_adviser_ticket(self):
        basis = self.plan["stage3"]["changes"]["SK-038"]["basis"]
        body = render(self.plan)["SK-038"]["body"]
        self.assertIn(basis, body)
        self.assertIn("REQ-032", body)

    def test_reject_drift_in_previous_forecast(self):
        self.plan["stage3"]["changes"]["SK-038"]["previousHours"] += 1
        with self.assertRaisesRegex(ValueError, "Previous forecast"):
            forecast(self.plan)

    def test_reject_drift_in_estimate_tables(self):
        self.plan["stage3"]["deliveryBufferPercent"] += 1
        with self.assertRaisesRegex(ValueError, "Stage 3 totals"):
            render(self.plan)

    def test_estimate_markdown_is_checked_even_when_totals_agree(self):
        docs = (ROOT / "docs/requirements.md").read_text(encoding="utf-8")
        estimate = (ROOT / "docs/estimate.md").read_text(encoding="utf-8")
        edited = estimate.replace("| **Total including reserve**", "| **Wrong total**", 1)
        self.assertNotEqual(estimate, edited)
        with patch.object(type(ROOT), "read_text", side_effect=[docs, edited]):
            with self.assertRaisesRegex(ValueError, "estimate assumptions differ"):
                render(self.plan)

    def test_check_planned_work_against_tickets(self):
        docs = (ROOT / "docs/requirements.md").read_text(encoding="utf-8")
        estimate = (ROOT / "docs/estimate.md").read_text(encoding="utf-8")
        edited = docs.replace("Planned work SK-009, SK-010.", "Planned work SK-009.")
        with patch.object(type(ROOT), "read_text", side_effect=[edited, estimate]):
            with self.assertRaisesRegex(ValueError, "Planned work.*REQ-001"):
                render(self.plan)

    def test_stale_approved_total_stops_planning(self):
        self.plan["stage3"]["approvedHours"]["total"] += 1
        with self.assertRaisesRegex(ValueError, "approved totals"):
            render(self.plan)

    def test_invalid_show_key_uses_cli_error(self):
        errors = StringIO()
        with patch("sys.argv", ["plan.py", "--show", "SK-999"]), redirect_stderr(errors):
            with self.assertRaises(SystemExit) as stopped:
                main()
        self.assertEqual(2, stopped.exception.code)
        self.assertIn("Unknown ticket or epic: SK-999", errors.getvalue())

    def test_matching_estimate_cannot_override_frozen_confidence(self):
        task = next(t for t in self.plan["tickets"] if t["id"] == "SK-001")
        task["confidence"] = "L"
        docs = (ROOT / "docs/requirements.md").read_text(encoding="utf-8")
        estimate = (ROOT / "docs/estimate.md").read_text(encoding="utf-8")
        edited = estimate.replace("| 2 | H |", "| 2 | L |", 1)
        with patch.object(type(ROOT), "read_text", side_effect=[docs, edited]):
            with self.assertRaisesRegex(ValueError, "baseline.*SK-001"):
                render(self.plan)


if __name__ == "__main__":
    unittest.main()
