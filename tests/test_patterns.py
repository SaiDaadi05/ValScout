"""A pattern is only stated when its 90% range leaves out what it is compared with. Run: python -m unittest discover -s tests"""
import random
import sys
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

import patterns  # noqa: E402
from patterns import EVEN, Findings, League, analyze_team, clear, interval, settle, yes_no  # noqa: E402

SITES = {"A": (0.2, 0.3), "B": (0.8, 0.3)}
GEO = patterns.Geo({"sites": [{"name": s, "u": u, "v": v} for s, (u, v) in SITES.items()]})


def made_up_team(tid: str, seed: int, site_a: float = 0.5, games: int = 6, per_side: int = 12):
    """A team that plants A with chance site_a and does everything else by the toss of a coin."""
    rng = random.Random(seed)
    five, foes = [f"{tid}p{i}" for i in range(5)], [f"x{i}" for i in range(5)]
    prof = {"team": {"name": tid}, "names": {}, "rounds": [], "games": [], "castKeys": [["sova", "recon-bolt", "SIGNATURE"], ["sova", "fury", "ULTIMATE"]],
            "zones": ["A Main", "B Main"], "castLog": []}
    cache = {}
    for g in range(games):
        gid, m = f"{tid}g{g}", ("haven", "bind")[g % 2]
        prof["games"].append({"gid": gid, "map": m, "opp": "X", "won": rng.random() < 0.5})
        file = {"players": {p: {"team": tid} for p in five} | {p: {"team": "x"} for p in foes}, "rounds": []}
        for rn in range(1, 2 * per_side + 1):
            fk, t, us, foe = rng.randrange(2), rng.uniform(5, 45), rng.choice(five), rng.choice(foes)
            spot = SITES[rng.choice("AB")]
            plant = None if rng.random() < 0.3 else "A" if rng.random() < site_a else "B"
            buy = "pistol" if rn in (1, per_side + 1) else rng.choice(["eco", "full", "full", "full"])
            ri = len(prof["rounds"])
            prof["rounds"].append({
                "gid": gid, "m": m, "rn": rn, "side": "attacker" if rn <= per_side else "defender", "won": rng.randrange(2), "buy": buy,
                "fk": fk, "fkt": t, "fkz": rng.choice(prof["zones"]), "plant": plant, "pt": 50 if plant else None,
                "op": rng.randrange(2), "oop": rng.randrange(2), "ps": [[p, 0, 0, int(p == us and fk), int(p == us and not fk)] for p in five]})
            prof["castLog"] += [[ri, us, ck, 10, rng.randrange(4), rng.randrange(2)] for ck in (0, 1) if rng.random() < 0.5]
            file["rounds"].append({
                "rn": rn, "kills": [[t, *((us, foe) if fk else (foe, us)), "vandal", spot, spot]],
                "trk": {p: [0, *rng.choice(list(SITES.values())), 60, *rng.choice(list(SITES.values()))] for p in five}})
        cache[gid] = file
    return analyze_team(tid, prof, {"haven": GEO, "bind": GEO}, cache, {})


def findings(doc: dict) -> list[dict]:
    return [f for m in doc["maps"].values() for f in m["findings"]]


class Rule(unittest.TestCase):
    def test_range_is_the_one_of_the_app(self):
        # tests/patterns.test.ts holds interval() in src/lib/playcall/math.ts to the same numbers
        for (k, n), (lo, hi) in {(12, 15): (0.5912, 0.9171), (0, 10): (0, 0.2130), (0, 0): (0, 1)}.items():
            got = interval(k, n)
            self.assertAlmostEqual(got[0], lo, 3)
            self.assertAlmostEqual(got[1], hi, 3)

    def test_what_used_to_be_strong_is_not_enough(self):
        # 15 rounds and a gap of 0.15 were "strong"
        self.assertFalse(clear(7, 15, 0.3))
        self.assertTrue(clear(70, 150, 0.3))

    def test_few_rounds_or_hits_are_never_a_finding(self):
        self.assertFalse(clear(7, 7, 0.2))
        self.assertTrue(clear(8, 8, 0.2))
        self.assertFalse(clear(2, 8, 0.01))
        self.assertFalse(clear(8, 8, (0, 0)))
        self.assertFalse(clear(8, 8, (0, 7)))

    def test_a_base_from_few_rounds_has_a_range_too(self):
        self.assertTrue(clear(15, 20, 0.5))
        self.assertFalse(clear(15, 20, (5, 10)))
        self.assertTrue(clear(15, 20, (500, 1000)))


class Settle(unittest.TestCase):
    def doc(self, k, n, base=League("t", True), **kw):
        F = Findings("haven")
        F.tally("attacker", "t", yes_no(k, n))
        F.add("opening", "attacker", "text", k, n, base, "others", key="x", **kw)
        return {"maps": {"haven": {"findings": F.rows}}, "_tallies": F.tallies}

    def test_a_team_is_compared_with_the_others_and_not_with_itself(self):
        docs = [self.doc(90, 100), self.doc(20, 100), self.doc(30, 100)]
        settle(docs)
        [f] = findings(docs[0])
        self.assertEqual((f["n"], f["rate"], f["base"]), (100, 0.9, 0.25))
        self.assertNotIn("_tallies", docs[0])
        self.assertFalse([k for k in f if k[0] == "_"])

    def test_without_other_teams_there_is_nothing_to_say(self):
        docs = [self.doc(90, 100)]
        settle(docs)
        self.assertEqual(findings(docs[0]), [])
        self.assertEqual(docs[0]["overall"], [])

    def test_a_sentence_about_more_is_not_used_for_less(self):
        for above, left in ((True, 0), (False, 1)):
            docs = [self.doc(1, 100, EVEN, above=above)]
            settle(docs)
            self.assertEqual(len(findings(docs[0])), left)


class Teams(unittest.TestCase):
    def test_every_finding_leaves_out_its_base(self):
        docs = [made_up_team(f"t{i}", i, 0.95 if i == 0 else 0.5) for i in range(8)]
        candidates = sum(len(findings(d)) for d in docs)
        settle(docs)
        kept = [f for d in docs for f in findings(d) + d["overall"]]
        self.assertTrue(kept)
        for f in kept:
            self.assertTrue(f["base"] < f["lo"] or f["base"] > f["hi"], f)
            self.assertGreaterEqual(f["n"], 8)
            self.assertLessEqual(f["lo"], f["rate"])
            self.assertLessEqual(f["rate"], f["hi"])
            self.assertTrue(f["against"])
            self.assertNotIn("strength", f)
        # a real habit is found, and most of what the coin did is not
        self.assertIn("haven:attacker:post-plant:split", [f["id"] for f in findings(docs[0])])
        self.assertLess(sum(len(findings(d)) for d in docs), candidates * 0.25)
        self.assertLessEqual(max(Counter(f["kind"] for f in docs[0]["overall"]).values()), 2)


if __name__ == "__main__":
    unittest.main()
