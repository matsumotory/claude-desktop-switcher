#!/usr/bin/env python3
"""Run scan_leaks.sh with the real gitleaks on throwaway repositories.

The secrets are made at random on every run, so that none is stored in this
repository.
"""
import os
import pathlib
import secrets
import string
import subprocess
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parent / "scan_leaks.sh"
ENV = {
    "PATH": os.environ["PATH"],
    "GIT_CONFIG_GLOBAL": os.devnull,
    "GIT_CONFIG_SYSTEM": os.devnull,
    **{f"GIT_{role}_{key}": value for role in ("AUTHOR", "COMMITTER")
       for key, value in (("NAME", "test"), ("EMAIL", "test@example.invalid"))},
}


class ScanLeaksTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.repo = pathlib.Path(directory.name)
        alphabet = string.ascii_letters + string.digits
        self.secret = "gh" + "p_" + "".join(secrets.choice(alphabet) for _ in range(36))
        self.git("init", "-q", "-b", "main")
        self.start = self.commit("start", "a\n")

    def git(self, *args, check=True):
        return subprocess.run(["git", *args], cwd=self.repo, env=ENV, check=check,
                              capture_output=True, text=True).stdout.strip()

    def commit(self, message, text, name="file.txt"):
        (self.repo / name).write_text(text, encoding="utf-8")
        self.git("add", ".")
        self.git("commit", "-q", "-m", message)
        return self.git("rev-parse", "HEAD")

    def scan(self, before, after="HEAD"):
        result = subprocess.run(["bash", str(SCRIPT), before, after], cwd=self.repo, env=ENV,
                                capture_output=True, text=True)
        self.assertNotIn(self.secret, result.stdout + result.stderr)
        return result

    def merge_branch_with_removed_secret(self):
        self.git("checkout", "-q", "-b", "topic")
        self.commit("add", f"token = {self.secret}\n", "config.txt")
        self.commit("remove", "token = (none)\n", "config.txt")
        self.git("checkout", "-q", "main")
        self.git("merge", "-q", "--no-ff", "-m", "merge", "topic")

    def test_clean_commits_pass(self):
        self.commit("more", "b\n")
        result = self.scan(self.start)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Scanning 1 commit(s)", result.stdout)

    def test_secret_removed_inside_a_merged_branch_is_found(self):
        self.merge_branch_with_removed_secret()
        self.assertEqual(self.scan(self.start).returncode, 2)

    def test_secret_added_by_the_merge_commit_is_found(self):
        self.git("checkout", "-q", "-b", "topic")
        self.commit("topic", "topic\n")
        self.git("checkout", "-q", "main")
        before = self.commit("main", "main\n")
        self.git("merge", "-q", "--no-commit", "topic", check=False)
        self.commit("merge", f"token = {self.secret}\n")
        self.assertEqual(len(self.git("log", "-1", "--format=%P").split()), 2)
        self.assertEqual(self.scan(before).returncode, 2)

    def test_gitattributes_cannot_hide_a_file(self):
        for attribute in ("-diff", "binary"):
            before = self.commit(f"mark {attribute}", f"*.lock {attribute}\n", ".gitattributes")
            self.commit("lock", f"{attribute} token = {self.secret}\n", "deps.lock")
            self.assertEqual(self.scan(before).returncode, 2, attribute)

    def test_merging_main_does_not_report_its_commits_again(self):
        self.git("checkout", "-q", "-b", "topic")
        self.commit("topic", "topic\n", "topic.txt")
        self.git("checkout", "-q", "main")
        before = self.commit("main", f"token = {self.secret}\n", "config.txt")
        self.git("checkout", "-q", "topic")
        self.git("merge", "-q", "--no-edit", "main")
        self.assertEqual(self.scan(before).returncode, 0)

    def test_commits_before_the_range_are_not_scanned_again(self):
        self.merge_branch_with_removed_secret()
        before = self.git("rev-parse", "HEAD")
        self.commit("later", "later\n")
        self.assertEqual(self.scan(before).returncode, 0)

    def test_missing_start_scans_the_whole_history(self):
        self.merge_branch_with_removed_secret()
        self.commit("later", "later\n")
        for before in ("0" * 40, "1" * 40):
            self.assertEqual(self.scan(before).returncode, 2)

    def test_nothing_to_scan_and_a_missing_end_fail(self):
        self.assertEqual(self.scan(self.start).returncode, 1)
        self.assertNotIn(self.scan(self.start, "1" * 40).returncode, (0, 2))


if __name__ == "__main__":
    unittest.main()
