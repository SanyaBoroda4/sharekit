"""Regression check for the reviewed ShareKit settings, SK-005 / DLV-04."""
from pathlib import Path
import unittest


# Keep the entire reviewed YAML visible. Checking isolated strings could miss
# a setting in the wrong section or a second copy of the same key.
REVIEWED_CONFIG = """\
# yaml-language-server: $schema=https://cubic.dev/schema/cubic-repository-config.schema.json
version: 1
reviews:
  enabled: true
  incremental_commits: true
  check_drafts: true
  external_contributors_require_manual_review: true
  resolve_threads_when_addressed: false
  auto_approve_behavior: disabled
  auto_approve: disabled
  ultrareview: disabled
  auto_ultrareview: disabled
  auto_ultrareview_file_patterns: []
pr_descriptions:
  generate: false
issues:
  auto_fix: "off"
  fix_with_cubic_buttons: false
  pr_comment_fixes: false
"""


class ReviewerSettingsTests(unittest.TestCase):
    def test_cubic_matches_reviewed_settings(self):
        config = Path(__file__).resolve().parents[2] / "cubic.yaml"
        self.assertTrue(config.is_file() and not config.is_symlink(),
                        "Restore the reviewed cubic.yaml at the repository root.")
        # Compare text without printing the contents of a replacement file in CI.
        if config.read_text(encoding="utf-8").splitlines() != REVIEWED_CONFIG.splitlines():
            self.fail("Cubic settings changed. Check fixes and approvals with the maintainer "
                      "before updating the reviewed configuration in this test.")
