"""How the ability supplement is joined to the feed, on made-up rows. Run: python -m unittest discover -s tests"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import zstandard

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

import extract as ex  # noqa: E402

SID = "s1"
STATE = {"games": [{"id": "g1", "map": {"name": "ascent"}, "segments": [{"sequenceNumber": 1}], "teams": []}]}


def at(second):
    return f"2026-01-01T00:00:{second:06.3f}Z"


def event(eid, kind, second, player=None, ability=None):
    e = {"id": eid, "type": kind, "seriesState": STATE, "actor": {"id": player}, "target": {"id": ability}}
    return {"occurredAt": at(second), "events": [e]}


def row(second, player="p1", ability="smoke", game="g1", event_id=None, x=100):
    return {
        "game_id": game, "player_id": player, "ability": ability, "slot": "GRENADE", "occurred_at": at(second),
        "in_grid": event_id is not None, "grid_event_id": event_id, "quality": "ok",
        "interpolated": {"position": {"x": x, "y": 200}, "view": {"x": 1.0, "y": 0.0}},
    }


FEED = [event("e0", "game-started-round", 1), event("e1", "player-used-ability", 10, "p1", "smoke")]


def run(rows):
    """The casts and position samples of the one game, and what was logged, for a feed with a single cast."""
    with tempfile.TemporaryDirectory() as d:
        for rel, lines in ((f"val/events_{SID}_grid.jsonl.zst", FEED), (f"val-ability-supplements/{SID}.jsonl.zst", rows)):
            p = Path(d) / rel
            p.parent.mkdir(parents=True)
            text = "".join(json.dumps(x) + "\n" for x in lines)
            p.write_bytes(zstandard.ZstdCompressor().compress(text.encode()))
        log = io.StringIO()
        with mock.patch.object(ex, "DATA_DIR", Path(d)), contextlib.redirect_stderr(log):
            game = ex.extract(SID)["games"]["g1"]
    return game["casts"], game.get("trk_sup", []), log.getvalue()


class SupplementRows(unittest.TestCase):
    def test_a_matching_row_fills_in_the_cast(self):
        casts, _, log = run([row(10.5, event_id="e1")])
        self.assertEqual(len(casts), 1)
        self.assertEqual(casts[0][3:6], ["GRENADE", [100, 200], [1.0, 0.0]])
        self.assertEqual(log, "")

    def test_a_row_that_contradicts_its_event_is_not_used(self):
        for why, bad in (
            ("game", row(10, game="g2", event_id="e1")),
            ("player", row(10, player="p2", event_id="e1")),
            ("time", row(20, event_id="e1")),
        ):
            with self.subTest(why):
                casts, samples, log = run([bad])
                self.assertEqual(len(casts), 1)
                self.assertEqual(casts[0][3:6], [None, None, None])
                self.assertEqual(samples, [])
                self.assertIn(f"1 different {why}", log)

    def test_a_repeated_row_adds_one_cast(self):
        casts, _, log = run([row(30), row(30)])
        self.assertEqual(len(casts), 2)  # the feed's own and one from the supplement
        self.assertIn("1 duplicate cast", log)

    def test_a_row_for_a_cast_the_feed_has_adds_none(self):
        casts, _, _ = run([row(10)])
        self.assertEqual(len(casts), 1)

    def test_different_casts_are_all_kept(self):
        casts, _, log = run([row(30), row(31), row(30, player="p2"), row(30, ability="flash")])
        self.assertEqual(len(casts), 5)
        self.assertEqual(log, "")


if __name__ == "__main__":
    unittest.main()
