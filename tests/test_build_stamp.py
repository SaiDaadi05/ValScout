"""Every step after aggregate.py marks a new build when it is done. Run: python -m unittest discover -s tests"""
import contextlib
import io
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

import common  # noqa: E402
import loadouts  # noqa: E402
import ownership  # noqa: E402
import patterns  # noqa: E402
import positions  # noqa: E402


class BuildStamp(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        self.stamp = self.dir / "built"
        self.worked = False

    def work(self, result):
        """Stands in for the work of a step, during which the stamp must not be there yet."""
        def job(*_):
            self.assertFalse(self.stamp.exists(), "the stamp came before the files")
            self.worked = True
            return result
        return job

    def check(self, step, **patches):
        """Runs main() of a step in the temporary folder, with threads so that the patches hold for its workers."""
        with (
            mock.patch.object(common, "GEN_DIR", self.dir),
            mock.patch.multiple(step, GEN_DIR=self.dir, **patches),
            mock.patch.object(sys, "argv", ["step", "s1"]),
            contextlib.redirect_stdout(io.StringIO()),
        ):
            step.main()
        self.assertTrue(self.worked)
        self.assertTrue(self.stamp.exists())

    def feed(self):
        (self.dir / "val").mkdir()
        (self.dir / "val" / "events_s1_grid.jsonl.zst").touch()

    def test_positions(self):
        self.feed()
        self.check(positions, DATA_DIR=self.dir, ProcessPoolExecutor=ThreadPoolExecutor, one=self.work(1))

    def test_operator(self):
        self.feed()
        self.check(ownership, DATA_DIR=self.dir, ProcessPoolExecutor=ThreadPoolExecutor, one=self.work(1))

    def test_loadouts(self):
        self.check(loadouts, ProcessPoolExecutor=ThreadPoolExecutor, one=self.work([]))

    def test_patterns(self):
        (self.dir / "teams").mkdir()
        (self.dir / "teams" / "1.json").write_text("{}")
        (self.dir / "index.json").write_text('{"teams": [{"id": "1"}]}')
        self.check(patterns, analyze_team=self.work({}))


if __name__ == "__main__":
    unittest.main()
