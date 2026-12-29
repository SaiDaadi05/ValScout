"""Last step: every moment at which the feed records where all ten players stand, and who carries the Operator.

Every event in the GRID feed carries the position of all ten players, also the ability events that name
no round. This step reads them once more and keeps one snapshot a second, so the Playcall pages rest on
recorded positions instead of estimated ones. It only reads what the other steps wrote and adds files of
its own. Without them the app works from the tracks in games/{game_id}.json, and the Operator page has nothing
to show. The events are only read once: ownership.py follows the Operator through the same pass.

Output: data/generated/positions/{game_id}.json  (gitignored, never commit)
  players: ids in the order of the snapshots
  rounds:  {round: {"p": [[t, u, v, u, v, ...]], "d": [[t, attacker, victim, damage, weapon]]}}
           t in tenths of a second after barrier drop, u and v in thousandths of the map image,
           -1 for a player without a position
        data/generated/operator/{game_id}.json, see ownership.py

Usage: npm run positions   (after npm run pipeline)
"""
from __future__ import annotations

import bisect
import sys
from concurrent.futures import ProcessPoolExecutor

import orjson
import zstandard

from aggregate import load_geo
from common import load_json, mark_built, write_json
from config import DATA_DIR, EXTRACT_DIR, GEN_DIR
from extract import ts
from ownership import Collector, write_series

GAP = 1.0  # seconds between two snapshots
AFTER = 8.0  # seconds kept after the round is won


def snapshots(sid: str, weapons: Collector | None = None) -> dict[str, list]:
    """All ten positions per event of a series: {game id: [(time, {player: (x, y)})]}. Hands every event to the Operator collector."""
    out: dict[str, list] = {}
    with zstandard.open(DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst", "rt", encoding="utf-8") as f:
        for line in f:
            if '"position"' not in line and '"team-won-round"' not in line:
                continue
            env = orjson.loads(line)
            t = ts(env["occurredAt"])
            for e in env["events"]:
                if weapons:
                    weapons.add(t, e)
                games = (e.get("seriesState") or {}).get("games") or []
                if not games:
                    continue
                game = out.setdefault(games[-1]["id"], [])
                if game and t - game[-1][0] < 0.25:
                    continue
                row = {
                    p["id"]: (p["position"]["x"], p["position"]["y"])
                    for team in games[-1].get("teams", [])
                    for p in team.get("players", [])
                    if p.get("position")
                }
                if len(row) >= 8:
                    game.append((t, row))
    return out


def one(sid: str) -> int:
    extract = load_json(EXTRACT_DIR / f"{sid}.json")
    geo = load_geo()
    weapons = Collector()
    snaps = snapshots(sid, weapons)
    written = 0
    for gid, g in extract["games"].items():
        gg = geo.get(g["map"])
        if not gg or not (GEN_DIR / "games" / f"{gid}.json").exists():
            continue
        rows = snaps.get(gid, [])
        times = [t for t, _ in rows]
        players = sorted({p for _, row in rows for p in row})
        index = {p: i for i, p in enumerate(players)}
        rounds = {}
        for rn, r in g["rounds"].items():
            if not r.get("ft"):
                continue
            ft, end = r["ft"], (r.get("end") or r["ft"] + 150) + AFTER
            kept, last = [], -9.0
            for t, row in rows[bisect.bisect_left(times, ft - 1):bisect.bisect_right(times, end)]:
                if t - last < GAP:
                    continue
                last = t
                flat = [max(0, round((t - ft) * 10))]
                for p in players:
                    uv = gg.uv(row[p]) if p in row else None
                    flat += [round(uv[0] * 1000), round(uv[1] * 1000)] if uv else [-1, -1]
                kept.append(flat)
            hurt = [
                [round((t - ft) * 10), index[a], index[v], dmg, weapon]
                for t, a, v, weapon, _part, dmg in r.get("dmg", [])
                if a in index and v in index and a != v and dmg
            ]
            rounds[rn] = {"p": kept, "d": hurt}
        write_json(f"positions/{gid}.json", {"players": players, "rounds": rounds})
        written += 1
    write_series(sid, weapons)
    return written


def main() -> None:
    ids = sys.argv[1:] or sorted(p.stem for p in EXTRACT_DIR.glob("*.json"))
    ids = [i for i in ids if (DATA_DIR / "val" / f"events_{i}_grid.jsonl.zst").exists()]
    total = 0
    with ProcessPoolExecutor() as pool:
        for n, written in enumerate(pool.map(one, ids), 1):
            total += written
            if n % 50 == 0 or n == len(ids):
                print(f"positions: {n}/{len(ids)} series, {total} maps", flush=True)
    mark_built()


if __name__ == "__main__":
    main()
