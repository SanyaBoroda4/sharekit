"""Exercise the repository checks with names and text only."""
from pathlib import Path
import unittest

import check_files
from check_files import private_path, validate


class FileTests(unittest.TestCase):
    def test_sensitive_paths_and_sample_environment(self):
        for name in (".env", "app/.env.local", "private.key", "db/server.PEM",
                     "local-only/example.md", "nested/local-only/data.txt", ".vercel/project.json"):
            with self.subTest(name=name):
                self.assertTrue(private_path(name))
        self.assertFalse(private_path("app/.env.example"))
        self.assertFalse(private_path("docs/keys.md"))

    def test_template_requires_a_plan(self):
        with self.assertRaisesRegex(ValueError, "Test plan"):
            validate("PR", "Closes #23\n## Test results", ("Closes #", "## Test plan"))

    def test_only_the_reviewed_update_schedule_is_accepted(self):
        config = (Path(__file__).resolve().parents[1] / "dependabot.yml").read_text(encoding="utf-8")
        check_files.check_dependabot(config)
        for line in ("", '# interval: "weekly"', 'interval: "daily" # interval: "weekly"',
                     'interval: "weekly"\n      interval: "daily"'):
            with self.subTest(line=line), self.assertRaisesRegex(ValueError, "Dependabot"):
                check_files.check_dependabot(config.replace('interval: "weekly"', line))
