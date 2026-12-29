"""Loadouts of all ten players in every round, for the Economy, Player Stats and Map Video pages.

The feed holds complete inventories when the buy phase starts, when the barriers drop, at the plant and at the end.
From them this writes, per team, one file with every round on every map:

  data/generated/loadouts/{team}.json  (gitignored, never commit)

How a player got the weapon held at the barrier drop:
  k kept        already held at the start of the buy phase, and held at the last barrier drop too
  r recovered   already held at the start of the buy phase, but not at the last barrier drop: picked up during the last round
  b bought      new, and the player's own credits fell by at least its price
  h handed      new, a teammate held one at the start of the buy phase and holds it no more
  t teammate    new, the player did not pay for it and a teammate's credits fell by more than their own kit explains (inferred)
  u unknown     none of these explains it

Usage: npm run loadouts, after npm run pipeline (which runs it too)
"""
from __future__ import annotations

import os
import sys
from concurrent.futures import ProcessPoolExecutor

import orjson
import zstandard

from common import mark_built
from config import DATA_DIR, EXTRACT_DIR, GEN_DIR

PRICE = {
    "stinger": 1100, "spectre": 1600, "bucky": 850, "judge": 1850, "bulldog": 2050, "guardian": 2250, "phantom": 2900,
    "vandal": 2900, "marshal": 950, "outlaw": 2400, "operator": 4700, "ares": 1600, "odin": 3200,
}
SIDE = {"classic", "shorty", "frenzy", "ghost", "sheriff", "bandit"}
ARMOR = {"lightshield": 1, "regenshield": 2, "regenerationshield": 2, "heavyshield": 3}
KINDS = {
    "round-started-freezetime": "a", "round-ended-freezetime": "b", "player-completed-plantBomb": "p", "game-ended-round": "e",
}
NEEDLES = tuple(f'"{k}"' for k in KINDS)
BUYS = ["pistol", "eco", "half", "full"]
SLACK = 150


def person(p: dict) -> dict:
    items = [i["id"] for i in (p.get("inventory") or {}).get("items", [])]
    ab = p.get("abilities") or []
    return {
        "m": p.get("money") or 0, "v": p.get("loadoutValue") or 0,
        "w": next((i for i in items if i in PRICE), None), "s": next((i for i in items if i in SIDE), None),
        "ar": max((ARMOR.get(i, 0) for i in items), default=0), "al": bool(p.get("alive")),
        "ut": sum(a.get("charges") or 0 for a in ab), "odd": [i for i in items if i not in PRICE and i not in SIDE and i not in ARMOR and i not in ("melee", "bomb", "spike")],
    }


def snaps(sid: str) -> dict:
    out: dict[str, dict] = {}
    with zstandard.open(DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst", "rt", encoding="utf-8") as f:
        for line in f:
            if not any(n in line for n in NEEDLES):
                continue
            for e in orjson.loads(line)["events"]:
                k = KINDS.get(e["type"])
                if not k or not e.get("includesFullState"):
                    continue
                games = (e.get("seriesState") or {}).get("games") or []
                if not games:
                    continue
                g = games[-1]
                G = out.setdefault(g["id"], {"now": None, "r": {}})
                segs = g.get("segments") or []
                if k == "a" and segs:
                    G["now"] = segs[-1]["sequenceNumber"]
                if G["now"] is None:
                    continue
                R = G["r"].setdefault(G["now"], {})
                if k in R and k in ("a", "b"):  # a second freeze time later in the round is not the barrier drop
                    continue
                R[k] = {p["id"]: person(p) for t in g.get("teams", []) for p in t.get("players", [])}
    return out


def how(a: dict | None, b: dict, prev: dict | None, five: list[str]) -> dict[str, str]:
    """One letter per player who holds a primary weapon at the barrier drop."""
    out: dict[str, str] = {}
    if a is None:
        return {p: "u" for p in five if p in b and b[p]["w"]}
    pb, pe = (prev or {}).get("b") or {}, (prev or {}).get("e") or {}
    # the first inventory comes a second into the buy phase: credits lower than at the end of the last round were already spent
    gains = [a[p]["m"] - pe[p]["m"] for p in five if p in a and p in pe]
    income = min((g for g in gains if g >= 1000), default=None)
    had = {p: (min(9000, pe[p]["m"] + income) if income and p in pe and a[p]["m"] < pe[p]["m"] else a[p]["m"]) for p in five if p in a}
    gave = [p for p in five if p in a and a[p]["w"] and p in b and b[p]["w"] != a[p]["w"]]
    spent = {p: had[p] - b[p]["m"] for p in five if p in had and p in b}
    used: set[str] = set()
    for p in five:
        if p not in b or not b[p]["w"]:
            continue
        w = b[p]["w"]
        if p in a and a[p]["w"] == w:
            early = had[p] > a[p]["m"] and had[p] - a[p]["m"] >= PRICE[w] - SLACK
            out[p] = "b" if early else "k" if pb.get(p, {}).get("w") == w else "r" if prev else "k"
        elif p in spent and spent[p] >= PRICE[w] - SLACK:
            out[p] = "b"
    for p in five:
        if p in out or p not in b or not b[p]["w"]:
            continue
        w = b[p]["w"]
        q = next((q for q in gave if q != p and q not in used and a[q]["w"] == w), None)
        if q:
            used.add(q)
            out[p] = "h"
            continue
        # a teammate who paid for more than the own kit grew by
        own = lambda q: max(0, b[q]["v"] - a[q]["v"])  # noqa: E731
        payer = next((q for q in five if q != p and q in spent and q in a and spent[q] - own(q) >= PRICE[w] - 400), None)
        out[p] = "t" if payer else "u"
    return out


def one(sid: str) -> list[dict]:
    file = EXTRACT_DIR / f"{sid}.json"
    if not file.exists():
        return []
    S = snaps(sid)
    out = []
    for gid, G in S.items():
        f = GEN_DIR / "games" / f"{gid}.json"
        if not f.exists():
            continue
        R = orjson.loads(f.read_bytes())
        told = {r["rn"]: r for r in R["rounds"]}
        teams = list(R["teams"])
        five = {t: [p for p, x in R["players"].items() if x["team"] == t] for t in teams}
        rows = []
        for rn in sorted(told):
            r, s = told[rn], G["r"].get(rn)
            if not s or "b" not in s or not r.get("win"):
                continue
            prev = G["r"].get(rn - 1) if rn not in (1, 13) else None
            row = {"rn": rn, "win": r["win"], "sides": r["sides"], "buy": r["buy"], "plant": (r.get("plant") or {}).get("site"),
                   "wt": r.get("wt"), "p": {}}
            for t in teams:
                h = how(s.get("a"), s["b"], prev, five[t])
                for p in five[t]:
                    b = s["b"].get(p)
                    if not b:
                        continue
                    a, e = (s.get("a") or {}).get(p), (s.get("e") or {}).get(p)
                    row["p"][p] = [
                        b["w"], b["s"], b["ar"], b["m"], b["v"], b["ut"], h.get(p, ""),
                        a["m"] if a else None, a["w"] if a else None, a["ar"] if a else None,
                        (e["w"] if e["al"] else "") if e else None,
                    ]
            rows.append(row)
        out.append({"gid": gid, "date": R["date"], "event": R["event"], "map": R["map"], "teams": R["teams"],
                    "players": {p: [x["name"], x["agent"], x["team"]] for p, x in R["players"].items()}, "rounds": rows,
                    "odd": sorted({o for g in G["r"].values() for k in g.values() for q in k.values() for o in q["odd"]})})
    return out


def main() -> None:
    ids = sys.argv[1:] or sorted(p.stem for p in EXTRACT_DIR.glob("*.json"))
    by: dict[str, list] = {}
    odd: set[str] = set()
    weapons: list[str] = [""]

    def ix(w):
        w = w or ""
        if w not in weapons:
            weapons.append(w)
        return weapons.index(w)

    with ProcessPoolExecutor(max_workers=max(2, (os.cpu_count() or 4))) as ex:
        for games in ex.map(one, ids, chunksize=4):
            for g in games:
                odd |= set(g.pop("odd"))
                for t in g["teams"]:
                    by.setdefault(t, []).append(g)
    if odd:
        print("other items:", sorted(odd)[:20])
    (GEN_DIR / "loadouts").mkdir(exist_ok=True)
    for t, games in by.items():
        games.sort(key=lambda g: (g["date"], g["gid"]))
        names: list[str] = []
        G, R = [], []
        for gi, g in enumerate(games):
            foe = next(x for x in g["teams"] if x != t)
            own = [p for p, x in g["players"].items() if x[2] == t]
            opp = [p for p, x in g["players"].items() if x[2] == foe]
            nm = lambda p: g["players"][p][0]  # noqa: E731, B023
            for p in own + opp:
                if nm(p) not in names:
                    names.append(nm(p))
            sc = [0, 0]
            G.append({"gid": g["gid"], "date": g["date"], "event": g["event"], "map": g["map"], "opp": g["teams"][foe], "oppId": foe,
                      "pn": [names.index(nm(p)) for p in own + opp], "ag": [g["players"][p][1] for p in own + opp]})
            for r in g["rounds"]:
                w = 1 if r["win"] == t else 0
                pl = []
                for p in own + opp:
                    x = r["p"].get(p)
                    pl.append(None if not x else [ix(x[0]), ix(x[1]), x[2], x[3], x[4], x[5], x[6], x[7], ix(x[8]) if x[7] is not None else None, x[9], None if x[10] is None else (-1 if x[10] == "" else ix(x[10]))])
                R.append({"g": gi, "rn": r["rn"], "s": 0 if r["sides"][t] == "attacker" else 1, "w": w, "b": BUYS.index(r["buy"][t]),
                          "o": BUYS.index(r["buy"][foe]), "sc": list(sc), "site": r["plant"], "wt": r["wt"], "P": pl})
                sc[0 if w else 1] += 1
        (GEN_DIR / "loadouts" / f"{t}.json").write_bytes(orjson.dumps({"team": t, "weapons": weapons, "names": names, "games": G, "rounds": R}))
    mark_built()
    print(f"loadouts: {len(ids)} series, {len(by)} teams")


if __name__ == "__main__":
    main()
