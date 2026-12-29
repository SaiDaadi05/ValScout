"""Who carries the Operator at every moment of every round, and where it came from.

The feed has no pick-up event for weapons, but it records enough to follow one:
  - complete inventories of all ten players when the buy phase starts, when the barriers drop,
    at the plant and when the round is over
  - the live value of every player's weapons, armor and abilities with every other event: a rifle
    swapped for an Operator adds 1,800 credits, an empty hand that picks one up adds 4,700
  - every hit and kill with the Operator
This step puts the three together. A carrier is "seen" when an inventory or a shot proves it and "read"
when only the change in value says so. What nothing explains stays "unknown" instead of being guessed.

Output: data/generated/operator/{game_id}.json  (gitignored, never commit), see write_game()

Usage: npm run positions writes these files along with the positions. To redo only these: npm run operator
"""
from __future__ import annotations

import math
import sys
from concurrent.futures import ProcessPoolExecutor

import orjson
import zstandard

from aggregate import load_geo
from common import load_json, mark_built, write_json
from config import DATA_DIR, EXTRACT_DIR, GEN_DIR
from extract import PRIMARY, first_key, pos, ts

VERSION = 2
OPERATOR = 4700
PRICE = {
    None: 0, "stinger": 1100, "spectre": 1600, "bucky": 850, "judge": 1850, "bulldog": 2050, "guardian": 2250,
    "phantom": 2900, "vandal": 2900, "marshal": 950, "outlaw": 2400, "operator": OPERATOR, "ares": 1600, "odin": 3200,
}
# armor that was shot off or an ability that was used moves the value at the same moment as a weapon
SLACK = 420
# a dropped Operator and the player who takes it: metres apart, positions are up to a second old
REACH = 12.0
BUYS = ["pistol", "eco", "half", "full"]
SNAP = {
    "round-started-freezetime": "a", "round-ended-freezetime": "b", "player-completed-plantBomb": "p", "game-ended-round": "e",
}


class Collector:
    """Takes the events of one series in order and keeps what is needed to follow the Operator."""

    def __init__(self):
        self.games: dict[str, dict] = {}
        self.last: dict[tuple, int] = {}

    def add(self, t: float, e: dict) -> None:
        games = (e.get("seriesState") or {}).get("games") or []
        if not games:
            return
        g = games[-1]
        G = self.games.setdefault(g["id"], {"patch": None, "rounds": {}, "now": None, "teams": {}})
        if g.get("titleVersion"):
            G["patch"] = g["titleVersion"].get("name")
        kind = e["type"]
        full = bool(e.get("includesFullState"))
        segs = g.get("segments") or []
        if kind == "round-started-freezetime" and segs:
            G["now"] = segs[-1]["sequenceNumber"]
        rn = G["now"]
        if rn is None:
            return
        R = G["rounds"].setdefault(rn, {"snap": {}, "value": [], "kills": [], "hits": [], "timeouts": 0, "won": None})
        spot = {}
        for tm in g.get("teams", []):
            for p in tm.get("players", []):
                pid = p["id"]
                G["teams"][pid] = tm["id"]
                at = p.get("position")
                spot[pid] = (at["x"], at["y"]) if at else None
                value = p.get("loadoutValue")
                if value is None:
                    continue
                key = (g["id"], pid)
                old = self.last.get(key)
                if old != value:
                    self.last[key] = value
                    if old is not None:
                        R["value"].append((t, pid, value - old, spot[pid]))
        if full and kind in SNAP:
            R["snap"][SNAP[kind]] = (t, {
                p["id"]: {
                    "w": next((i["id"] for i in (p.get("inventory") or {}).get("items", []) if i["id"] in PRIMARY), None),
                    "money": p.get("money") or 0, "value": p.get("loadoutValue") or 0, "alive": p.get("alive"),
                }
                for tm in g.get("teams", []) for p in tm.get("players", [])
            })
        a, v = e.get("actor") or {}, e.get("target") or {}
        if kind == "team-won-round":
            R["won"] = t
        elif kind == "freezetime-started-timeout":
            R["timeouts"] += 1
        elif kind in ("player-killed-player", "player-selfkilled-player"):
            w = first_key(((a.get("stateDelta") or {}).get("round") or {}).get("weaponKills"))
            R["kills"].append((t, a.get("id"), v.get("id"), w, pos(a.get("state")), pos(v.get("state"))))
        elif kind == "player-damaged-player":
            d = (a.get("stateDelta") or {}).get("round") or {}
            if any(s["source"]["name"] == "operator" for s in d.get("damageDealtSources", [])):
                R["hits"].append((t, a.get("id"), v.get("id"), d.get("damageDealt") or 0, pos(a.get("state")), pos(v.get("state"))))


def undo_early(prev: dict, start: dict, team: dict) -> tuple[dict, dict[str, str]]:
    """Inventories at the start of the buy phase, without what was bought before the feed took them, and who paid for
    every Operator among it.

    That record comes a second or so into the buy phase. Everybody earns at least 1,000 credits between two rounds, so a
    player with less money than at the end of the last round has already paid for something.
    """
    out, paid_by = dict(start), {}
    for x in {team.get(p) for p in start}:
        five = [p for p in start if team.get(p) == x and p in prev]
        gains = [start[p]["money"] - prev[p]["money"] for p in five]
        income = min((g for g in gains if g >= 1000), default=None)
        if income is None:
            continue
        for p in [p for p, g in zip(five, gains) if g < 0]:
            had = min(9000, prev[p]["money"] + income)
            paid = had - start[p]["money"]
            new = start[p]["w"] == "operator" and prev[p]["w"] != "operator"
            out[p] = {**start[p], "money": had}
            if paid < OPERATOR - SLACK:
                continue
            # their own, or one for a teammate who had none
            q = p if new else next((q for q in five if start[q]["w"] == "operator" and out[q]["w"] == "operator" and not any(prev[m]["w"] == "operator" for m in five)), None)
            if q:
                out[q] = {**out[q], "w": None, "value": max(0, start[q]["value"] - OPERATOR)}
                paid_by[q] = p
    return out, paid_by


def bought(r: dict, team: dict) -> dict[str, tuple[str, str | None]]:
    """How every player who holds an Operator when the barriers drop got it: {player: (how, by whom)}.

    kept      had it in the inventory when the buy phase started
    handed    a teammate had it at that moment and does not have it any more
    bought    new, and the player spent at least its price
    given     new, and the player cannot have paid for it: a teammate's money went down instead
    unknown   no inventory from the start of the buy phase
    """
    if "b" not in r["snap"]:
        return {}
    end = r["snap"]["b"][1]
    start = r["snap"].get("a", (0, {}))[1]
    early = r.get("early", {})
    out: dict[str, tuple[str, str | None]] = {}
    has = [p for p, s in end.items() if s["w"] == "operator"]
    gave = [p for p, s in start.items() if s["w"] == "operator" and end.get(p, {}).get("w") != "operator"]
    spent = {p: start[p]["money"] - end[p]["money"] for p in end if p in start}
    # what a player paid beyond what they own more of now went to somebody else
    away = {p: spent[p] - (end[p]["value"] - start[p]["value"]) for p in spent}
    payers: set[str] = set()
    for p in has:
        if p not in start:
            out[p] = ("unknown", None)
        elif p in early:
            out[p] = ("bought" if early[p] == p else "given", early[p])
            payers.add(early[p])
        elif start[p]["w"] == "operator":
            out[p] = ("kept", p)
    for p in [q for q in has if q not in out]:
        mates = [q for q in gave if team.get(q) == team.get(p)]
        if mates:
            gave.remove(mates[0])
            out[p] = ("handed", mates[0])
        elif spent[p] >= OPERATOR:
            out[p] = ("bought", p)
            payers.add(p)
    for p in [q for q in has if q not in out]:
        mates = sorted((q for q in spent if team.get(q) == team.get(p) and q != p and q not in payers and spent[q] >= OPERATOR), key=lambda q: -away[q])
        if mates:
            payers.add(mates[0])
        out[p] = ("given", mates[0] if mates else None)
    return out


def swap(w: str | None, delta: int) -> str | None:
    """The weapon class after a change in value: "operator", "other" for any other weapon, None when it was not a weapon."""
    if w != "operator" and -SLACK <= delta - (OPERATOR - PRICE.get(w, 0)) <= 100:
        return "operator"
    if w == "operator" and delta < 0:
        for x in ("vandal", "outlaw", "guardian", "bulldog", "judge", "spectre", "marshal", "odin", None):
            if -SLACK <= delta - (PRICE[x] - OPERATOR) <= 60:
                return "other"
    return None


def stints(r: dict, team: dict) -> list[dict]:
    """Every stretch in which somebody carries an Operator, from the barrier drop to the end of the round."""
    if "b" not in r["snap"]:
        return []
    t0, inv = r["snap"]["b"]
    end = r["snap"]["e"][0] if "e" in r["snap"] else (r["won"] or t0 + 160)
    how = bought(r, team)
    weapon = {p: s["w"] for p, s in inv.items()}
    alive = {p for p, s in inv.items() if s["alive"] is not False}
    out: list[dict] = []
    held: dict[str, dict] = {}
    floor: list[dict] = []  # Operators on the ground: from whom, when and where

    def take(p, t, at, sure, why=None, by=None):
        s = {"p": p, "a": t, "b": None, "how": why, "by": by, "end": None, "sure": sure, "at": at, "lost": None}
        if why is None:
            near = [f for f in floor if f["t"] <= t + 0.5]
            if at:
                near = sorted(near, key=lambda f: math.dist(at, f["at"]) if f["at"] else 1e9)
                near = [f for f in near if not f["at"] or math.dist(at, f["at"]) <= REACH * 100] or near[:1]
            if near:
                f = near[0]
                floor.remove(f)
                s["by"] = f["p"]
                s["how"] = "own" if f["p"] == p else "team" if team.get(f["p"]) == team.get(p) else "enemy"
            else:
                s["how"] = "unknown"
        held[p] = s
        out.append(s)

    def leave(p, t, at, why):
        s = held.pop(p, None)
        if s:
            s.update(b=t, end=why, lost=at)
            floor.append({"p": p, "t": t, "at": at})

    for p, w in weapon.items():
        if w == "operator":
            take(p, t0, None, 1, *how.get(p, ("unknown", None)))

    # everything that can move an Operator, in order; at one moment a death comes before a change in value
    steps = [(k[0], 0, "kill", k) for k in r["kills"]] + [(h[0], 1, "hit", h) for h in r["hits"]]
    steps += [(v[0], 2, "value", v) for v in r["value"] if v[0] > t0]
    steps += [(r["snap"][k][0], 3, "look", r["snap"][k][1]) for k in ("p", "e") if k in r["snap"]]
    for t, _, what, x in sorted((s for s in steps if t0 <= s[0] <= end + 0.01), key=lambda s: (s[0], s[1])):
        if what == "kill":
            _, k, v, w, kp, vp = x
            if w == "operator" and k in weapon and k not in held and k in alive:
                take(k, t, kp, 1)
            if v in weapon:
                alive.discard(v)
                if v in held:
                    leave(v, t, vp, "died")
                weapon[v] = None
        elif what == "hit":
            _, k, _v, _d, kp, _vp = x
            if k in held:
                held[k]["sure"] = 1
            elif k in alive:
                take(k, t, kp, 1)
                weapon[k] = "operator"
        elif what == "value":
            _, p, delta, at = x
            if p not in alive or p not in weapon:
                continue
            new = swap("operator" if p in held else weapon[p], delta)
            if new == "operator" and p not in held:
                weapon[p] = "operator"
                take(p, t, at, 0)
            elif new == "other" and p in held:
                weapon[p] = "vandal" if delta > -2400 else None
                leave(p, t, at, "left")
            elif new is None and p not in held and delta >= 500:
                # some other weapon: remember its value, so a later swap adds up
                worth = PRICE.get(weapon[p], 0) + delta
                weapon[p] = min((w for w in PRICE if w != "operator"), key=lambda w: abs(PRICE[w] - worth))
        else:
            for p, s in x.items():
                if p not in weapon:
                    continue
                if s["w"] == "operator":
                    if p in held:
                        held[p]["sure"] = 1
                    else:
                        # nothing gave the moment away: some time since the last look, so the latest it can be is now
                        take(p, t, None, 1)
                        held[p]["late"] = 1
                elif p in held:
                    s0 = held[p]
                    if s0["sure"]:
                        leave(p, t, None, "left")
                        s0["late"] = 1
                    else:
                        # the value moved like an Operator and the inventory says it was not one
                        out.remove(s0)
                        held.pop(p)
                weapon[p] = s["w"]
    for s in held.values():
        s["end"] = "kept"
    # a change in value that fits, with no Operator lying around and none seen later, is no evidence
    return [s for s in out if s["sure"] or s["how"] != "unknown"]


def write_game(gid: str, g: dict, G: dict, gg, replay: dict) -> None:
    """One file per map: match, players and teams once, then every round. Enough on its own to count every match at once.

    d, w   index of the team that defends and of the team that won
    y      buy of both teams: 0 pistol, 1 eco, 2 half, 3 full
    a, b   [money, value of everything carried, primary weapon] per player when the buy phase starts and when the barriers drop
    s      Operator carriers: [player, from, to, how, by, end, seen, uv where it was taken, uv where it was lost, late]
           times in tenths of a second after barrier drop; to is null when the player still has it at the end
    h      hits with the Operator: [t, shooter, target, damage, killed, u, v, target u, target v], uv in thousandths
    o      1 when a timeout was taken in the buy phase
    e      tenths of a second at which the round was won
    """
    ids = sorted(p for p in G["teams"] if p in replay["players"])
    sides = sorted(replay["teams"])
    told = {str(r["rn"]): r for r in replay["rounds"]}
    ix = {p: i for i, p in enumerate(ids)}
    uv = lambda q: [round(1000 * c) for c in gg.uv(q)] if q and gg.uv(q) else None  # noqa: E731
    rounds = {}
    for rn, x in g["rounds"].items():
        r, known = G["rounds"].get(int(rn)), told.get(str(rn))
        if not r or not known or "b" not in r["snap"] or not known.get("win"):
            continue
        last = G["rounds"].get(int(rn) - 1, {}).get("snap", {}).get("e")
        if last and "a" in r["snap"]:
            at, inv = r["snap"]["a"]
            inv, r["early"] = undo_early(last[1], inv, G["teams"])
            r["snap"]["a"] = (at, inv)
        t0 = r["snap"]["b"][0]
        tenth = lambda t: max(0, round((t - t0) * 10))  # noqa: E731, B023
        row = {
            "d": next(i for i, x in enumerate(sides) if known["sides"].get(x) == "defender"),
            "w": sides.index(known["win"]),
            "y": [BUYS.index(known["buy"][x]) for x in sides],
        }
        for k in ("a", "b"):
            if k in r["snap"]:
                inv = r["snap"][k][1]
                row[k] = [[inv[p]["money"], inv[p]["value"], inv[p]["w"]] if p in inv else None for p in ids]
        row["s"] = [
            [ix[s["p"]], tenth(s["a"]), None if s["b"] is None else tenth(s["b"]), s["how"], ix.get(s["by"]), s["end"], s["sure"],
             uv(s["at"]), uv(s["lost"]), s.get("late", 0)]
            for s in stints(r, G["teams"]) if s["p"] in ix
        ]
        dead = [(k[0], k[1], k[2], k[4], k[5]) for k in r["kills"] if k[3] == "operator" and k[1] in ix and k[2] in ix and k[1] != k[2]]
        hits = [[tenth(t), ix[a], ix[v], 0, 1, *(uv(p) or [-1, -1]), *(uv(q) or [-1, -1])] for t, a, v, p, q in dead]
        for t, a, v, d, p, q in r["hits"]:
            if a not in ix or v not in ix or G["teams"][a] == G["teams"][v]:
                continue
            same = next((h for h in hits if h[1] == ix[a] and h[2] == ix[v] and abs(h[0] - tenth(t)) <= 5), None)
            if same:
                same[3] += d
            else:
                hits.append([tenth(t), ix[a], ix[v], d, 0, *(uv(p) or [-1, -1]), *(uv(q) or [-1, -1])])
        row["h"] = sorted(hits)
        if r["timeouts"]:
            row["o"] = r["timeouts"]
        if r["won"]:
            row["e"] = tenth(r["won"])
        rounds[rn] = row
    write_json(f"operator/{gid}.json", {
        "v": VERSION, "gid": gid, "date": replay["date"], "event": replay["event"], "map": replay["map"], "patch": G["patch"],
        "teams": [[x, replay["teams"][x]] for x in sides],
        "players": [[p, replay["players"][p]["name"], replay["players"][p]["agent"], sides.index(replay["players"][p]["team"])] for p in ids],
        "rounds": rounds,
    })


def write_series(sid: str, seen: Collector) -> int:
    extract = load_json(EXTRACT_DIR / f"{sid}.json")
    geo = load_geo()
    n = 0
    for gid, g in extract["games"].items():
        gg = geo.get(g["map"])
        G = seen.games.get(gid)
        file = GEN_DIR / "games" / f"{gid}.json"
        if gg and G and file.exists():
            write_game(gid, g, G, gg, load_json(file))
            n += 1
    return n


def one(sid: str) -> int:
    seen = Collector()
    with zstandard.open(DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst", "rt", encoding="utf-8") as f:
        for line in f:
            if '"loadoutValue"' not in line and '"team-won-round"' not in line:
                continue
            env = orjson.loads(line)
            t = ts(env["occurredAt"])
            for e in env["events"]:
                seen.add(t, e)
    return write_series(sid, seen)


def main() -> None:
    ids = sys.argv[1:] or sorted(p.stem for p in EXTRACT_DIR.glob("*.json"))
    ids = [i for i in ids if (DATA_DIR / "val" / f"events_{i}_grid.jsonl.zst").exists()]
    total = 0
    with ProcessPoolExecutor() as pool:
        for n, written in enumerate(pool.map(one, ids), 1):
            total += written
            if n % 50 == 0 or n == len(ids):
                print(f"operator: {n}/{len(ids)} series, {total} maps", flush=True)
    mark_built()


if __name__ == "__main__":
    main()
