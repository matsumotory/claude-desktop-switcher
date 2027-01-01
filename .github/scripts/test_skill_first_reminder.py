"""Run .claude/hooks/skill-first-reminder.sh the way Claude Code runs it.

Claude Code passes the tool call to a hook as JSON on stdin. The hook has to print the
reminder for the surfaces it names, stay silent for other files, and report an input it
cannot read instead of ending as if there were nothing to say.
"""

import json
import os
import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
HOOK = ROOT / ".claude" / "hooks" / "skill-first-reminder.sh"
SETTINGS = ROOT / ".claude" / "settings.json"


def run(stdin, **env):
    return subprocess.run(
        ["bash", str(HOOK)],
        input=stdin,
        capture_output=True,
        encoding="utf-8",
        env={**os.environ, **env},
    )


def edit(path, tool="Edit"):
    return json.dumps(
        {"hook_event_name": "PreToolUse", "tool_name": tool, "tool_input": {"file_path": path}}
    )


class SkillFirstReminder(unittest.TestCase):
    def test_reminds_for_each_surface(self):
        for path in (
            "/repo/website/index.html",
            "/repo/website/script.js",
            "/repo/docs/SPECIFICATION.md",
            "/repo/README.md",
            "/repo/crates/desktop/ui/main.js",
            "/repo/with space/docs/USER_GUIDE.md",
        ):
            with self.subTest(path=path):
                result = run(edit(path))
                self.assertEqual(result.returncode, 0, result.stderr)
                output = json.loads(result.stdout)["hookSpecificOutput"]
                self.assertEqual(output["hookEventName"], "PreToolUse")
                self.assertIn("Skill-First", output["additionalContext"])
                # A reminder only: it must not allow or deny the edit.
                self.assertNotIn("permissionDecision", output)

    def test_stays_silent_for_other_files(self):
        for path in ("/repo/crates/core/src/lib.rs", "/repo/Cargo.toml", "/repo/scripts/sandbox-test.sh"):
            with self.subTest(path=path):
                result = run(edit(path))
                self.assertEqual((result.returncode, result.stdout, result.stderr), (0, "", ""))

    def test_reads_stdin_and_not_an_environment_variable(self):
        result = run(edit("/repo/crates/core/src/lib.rs"), CLAUDE_TOOL_INPUT_FILE_PATH="/repo/README.md")
        self.assertEqual((result.returncode, result.stdout), (0, ""))

    def test_reports_an_input_it_cannot_read(self):
        for stdin in ("", "not json", "{}", json.dumps({"tool_input": {}})):
            with self.subTest(stdin=stdin):
                result = run(stdin)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(result.stdout, "")
                self.assertIn("skill-first-reminder", result.stderr)

    def test_settings_run_the_hook_before_edits(self):
        hooks = json.loads(SETTINGS.read_text(encoding="utf-8"))["hooks"]["PreToolUse"]
        matchers = [
            entry["matcher"].split("|")
            for entry in hooks
            if any("skill-first-reminder.sh" in hook["command"] for hook in entry["hooks"])
        ]
        self.assertEqual(len(matchers), 1)
        self.assertLessEqual({"Edit", "Write"}, set(matchers[0]))


if __name__ == "__main__":
    unittest.main()
