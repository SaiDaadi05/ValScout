"""How the Operator is followed through a round, on made-up events. Run: python -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

from ownership import bought, stints, swap, undo_early  # noqa: E402

TEAM = {"a": "x", "b": "x", "c": "x", "v": "y", "w": "y"}


def look(**players):
    """One inventory of everybody: a=("operator", money, value)."""
    out = {p: {"w": None, "money": 1000, "value": 0, "alive": True} for p in TEAM}
    for p, (w, money, value) in players.items():
        out[p] = {"w": w, "money": money, "value": value, "alive": True}
    return out


def round_of(start, drop, end=None, kills=(), hits=(), value=(), plant=None):
    snap = {"a": (0.0, start), "b": (30.0, drop)}
    if plant:
        snap["p"] = plant
    if end:
        snap["e"] = (130.0, end)
    return {"snap": snap, "kills": list(kills), "hits": list(hits), "value": list(value), "won": 125.0}


class HowItWasBought(unittest.TestCase):
    def test_paid_for_it(self):
        r = round_of(look(a=(None, 6000, 0)), look(a=("operator", 300, 5700)))
        self.assertEqual(bought(r, TEAM), {"a": ("bought", "a")})

    def test_a_teammate_paid(self):
        r = round_of(look(a=(None, 1200, 0), b=(None, 7000, 0)), look(a=("operator", 200, 5700), b=("vandal", 100, 2900)))
        self.assertEqual(bought(r, TEAM), {"a": ("given", "b")})

    def test_kept_and_handed_over(self):
        r = round_of(look(a=("operator", 3000, 4700), v=("operator", 3000, 4700)), look(b=("operator", 1000, 4700), v=("operator", 100, 5700)))
        self.assertEqual(bought(r, TEAM), {"v": ("kept", "v"), "b": ("handed", "a")})

    def test_an_enemy_never_hands_one_over(self):
        r = round_of(look(v=("operator", 3000, 4700), a=(None, 1000, 0)), look(a=("operator", 900, 4700)))
        self.assertNotEqual(bought(r, TEAM)["a"][0], "handed")


class BoughtBeforeTheFirstLook(unittest.TestCase):
    """The feed looks at inventories a second into the buy phase, so an Operator can already be there."""

    def test_new_not_kept(self):
        last = look(a=(None, 2200, 0), b=(None, 1600, 0), c=(None, 2100, 0))
        start = look(a=("operator", 600, 4850), b=(None, 4500, 700), c=(None, 5000, 700))
        fixed, paid_by = undo_early(last, start, TEAM)
        self.assertEqual(paid_by, {"a": "a"})
        self.assertEqual((fixed["a"]["w"], fixed["a"]["money"]), (None, 5100))
        r = round_of(fixed, look(a=("operator", 200, 5250)))
        r["early"] = paid_by
        self.assertEqual(bought(r, TEAM)["a"], ("bought", "a"))

    def test_kept_stays_kept(self):
        last = look(a=("operator", 1500, 4700), b=(None, 1600, 0), c=(None, 2100, 0))
        start = look(a=("operator", 4500, 4700), b=(None, 4600, 0), c=(None, 5100, 0))
        fixed, paid_by = undo_early(last, start, TEAM)
        self.assertEqual(paid_by, {})
        self.assertEqual(fixed, start)

    def test_a_rifle_bought_early_is_no_operator(self):
        last = look(a=("vandal", 4200, 2900), b=(None, 1600, 0), c=(None, 2100, 0))
        start = look(a=("vandal", 2900, 5000), b=(None, 4600, 0), c=(None, 5100, 0))
        self.assertEqual(undo_early(last, start, TEAM)[1], {})


class ThroughTheRound(unittest.TestCase):
    def setUp(self):
        self.r = lambda **k: round_of(look(a=(None, 6000, 0)), look(a=("operator", 300, 5700), v=("vandal", 0, 3900)), **k)

    def test_kept_to_the_end(self):
        [s] = stints(self.r(end=look(a=("operator", 300, 5700))), TEAM)
        self.assertEqual((s["p"], s["b"], s["end"], s["sure"]), ("a", None, "kept", 1))

    def test_death_drops_it_and_an_enemy_takes_it(self):
        kills = [(50.0, "v", "a", "vandal", (0, 0), (500, 0)), (80.0, "v", "b", "operator", (550, 0), (900, 0))]
        first, second = stints(self.r(kills=kills), TEAM)
        self.assertEqual((first["p"], first["b"], first["end"]), ("a", 50.0, "died"))
        self.assertEqual((second["p"], second["how"], second["by"], second["sure"]), ("v", "enemy", "a", 1))

    def test_a_teammate_picks_it_up(self):
        kills = [(50.0, "v", "a", "vandal", (0, 0), (500, 0))]
        found = stints(self.r(kills=kills, value=[(60.0, "b", 4700, (520, 0))], end=look(b=("operator", 0, 4700))), TEAM)
        self.assertEqual((found[1]["p"], found[1]["how"], found[1]["a"]), ("b", "team", 60.0))

    def test_a_value_that_only_looks_like_one_is_dropped(self):
        # nobody lost an Operator, and the inventory at the end says it was none
        found = stints(round_of(look(), look(b=("vandal", 0, 2900)), value=[(60.0, "b", 1800, (0, 0))], end=look(b=("vandal", 0, 2900))), TEAM)
        self.assertEqual(found, [])

    def test_worth_of_a_swap(self):
        self.assertEqual(swap("vandal", 1800), "operator")
        self.assertEqual(swap(None, 4700), "operator")
        self.assertEqual(swap("operator", -1800), "other")
        self.assertIsNone(swap("vandal", 200))


if __name__ == "__main__":
    unittest.main()
