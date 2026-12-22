"""Exercise the repository checks with names and text only."""
import unittest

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

    def test_dependency_schedule_cannot_be_omitted(self):
        with self.assertRaisesRegex(ValueError, "interval"):
            validate("Dependabot", "version: 2\n", ("version: 2", "interval:"))
