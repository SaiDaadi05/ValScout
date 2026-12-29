"""Stream one GRID series feed (plus its ability supplement) into a compact per-series extract.

Output: data/extract/{series_id}.json  (gitignored, never commit)

Usage: python pipeline/extract.py [series_id ...]   (no ids = every series selected in config)
"""
from __future__ import annotations

import os
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime

import orjson
import zstandard

from config import DATA_DIR, EXTRACT_DIR, selected_series

WANT = (
    '"player-killed-player"', '"game-started-round"', '"team-won-round"', '"round-ended-freezetime"',
    '"player-completed-plantBomb"', '"player-completed-defuseBomb"', '"team-banned-map"', '"team-picked-map"',
    '"series-picked-map"', '"series-!started-game"', '"player-used-ability"', '"team-won-game"',
    '"player-damaged-player"', '"player-pickedUp-item"', '"player-dropped-item"',
    '"player-completed-captureUltimateOrb"', '"series-started-game"', '"player-selfkilled-player"',
    '"game-ended-round"', '"player-completed-beginDefuseBomb"', '"player-completed-stopDefuseBomb"',
)

PRIMARY = {
    "operator", "vandal", "phantom", "outlaw", "marshal", "guardian", "bulldog", "spectre", "stinger",
    "judge", "bucky", "ares", "odin",
}
SIDEARM = {"classic", "shorty", "frenzy", "ghost", "sheriff", "bandit"}


def ts(s: str) -> float:
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def pos(st: dict | None):
    p = ((st or {}).get("game") or {}).get("position")
    return [round(p["x"]), round(p["y"])] if p else None


def first_key(d: dict | None):
    return next(iter(d), None) if d else None


# seconds a supplement row may be away from the feed event it names; wide on purpose, rejects are logged
SUPPLEMENT_TOLERANCE = 2.0


def mismatch(row: dict, gid: str, cast: list) -> str | None:
    """What a supplement row disagrees on with the feed cast it names, or None when they are the same cast."""
    if row.get("game_id") != gid:
        return "game"
    if row.get("player_id") != cast[1]:
        return "player"
    if abs(ts(row["occurred_at"]) - cast[0]) > SUPPLEMENT_TOLERANCE:
        return "time"
    return None


def extract(sid: str) -> dict:
    out = {"sid": sid, "veto": [], "games": {}}
    rolled: set[str] = set()
    gmeta: dict[str, dict] = {}

    def G(gid: str) -> dict:
        return out["games"].setdefault(gid, {"id": gid, "map": None, "rounds": {}, "players": {}, "teams": {}, "casts": [], "orbs": []})

    def R(gd: dict, rn) -> dict:
        return gd["rounds"].setdefault(str(rn), {"kills": [], "dmg": [], "items": [], "trk": []})

    # last position seen per (game, player): every event carries all ten players, but a position
    # only changes when that player is involved, so a new value is a fresh movement sample
    last_pos: dict[tuple, tuple] = {}

    cast_ix: dict[str, tuple] = {}
    path = f"{DATA_DIR}/val/events_{sid}_grid.jsonl.zst"
    with zstandard.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            if not any(w in line for w in WANT):
                continue
            env = orjson.loads(line)
            t_env = ts(env["occurredAt"])
            for e in env["events"]:
                t = e["type"]
                if t in ("team-banned-map", "team-picked-map"):
                    tg = e["target"]
                    out["veto"].append({"a": t.split("-")[1], "tid": e["actor"]["id"], "map": (tg.get("state") or {}).get("name") or tg["id"]})
                    continue
                if t == "series-picked-map":
                    tg = e["target"]
                    out["veto"].append({"a": "decider", "tid": None, "map": (tg.get("state") or {}).get("name") or tg["id"]})
                    continue
                if t == "series-!started-game":
                    rolled.add(e["target"]["id"])
                    continue
                ss = e.get("seriesState") or {}
                games = ss.get("games") or []
                if not games:
                    continue
                g = games[-1]
                gid = g["id"]
                gd = G(gid)
                if (g.get("map") or {}).get("name"):
                    gd["map"] = g["map"]["name"]
                segs = g.get("segments") or []
                rn = segs[-1]["sequenceNumber"] if segs else None
                if rn is not None:
                    trk = None
                    for tm_ in g.get("teams", []):
                        for p_ in tm_.get("players", []):
                            pp = p_.get("position")
                            if not pp:
                                continue
                            xy = (round(pp["x"]), round(pp["y"]))
                            key = (gid, p_["id"])
                            if last_pos.get(key) != xy or e.get("includesFullState"):
                                last_pos[key] = xy
                                if trk is None:
                                    trk = R(gd, rn)["trk"]
                                trk.append([round(t_env, 2), p_["id"], xy[0], xy[1]])
                a = e.get("actor") or {}
                ast = a.get("state") or {}
                tg = e.get("target") or {}
                tst = tg.get("state") or {}

                if t == "round-ended-freezetime" and e.get("includesFullState") and rn is not None:
                    r = R(gd, rn)
                    r["ft"] = t_env
                    r["teams"] = {}
                    r["pl"] = {}
                    for tm in g.get("teams", []):
                        gd["teams"][tm["id"]] = tm["name"]
                        r["teams"][tm["id"]] = {"side": tm.get("side"), "lv": tm.get("loadoutValue"), "money": tm.get("money"), "score": tm.get("score")}
                        for p in tm.get("players", []):
                            gd["players"][p["id"]] = {"name": p["name"], "team": tm["id"], "agent": (p.get("character") or {}).get("name")}
                            inv = [i["id"] for i in (p.get("inventory") or {}).get("items", [])]
                            prim = next((i for i in inv if i in PRIMARY), None)
                            side_w = next((i for i in inv if i in SIDEARM), None)
                            r["pl"][p["id"]] = {
                                "lv": p.get("loadoutValue"), "money": p.get("money"), "w": prim, "s": side_w,
                                "arm": p.get("currentArmor"), "ult": p.get("ultimatePoints"),
                            }
                elif t == "game-started-round" and rn is not None:
                    R(gd, rn)["start"] = t_env
                elif t == "team-won-round" and rn is not None:
                    r = R(gd, rn)
                    rd = ((a.get("stateDelta") or {}).get("round") or {})
                    r["win"] = a.get("id")
                    r["wside"] = ast.get("side")
                    r["wtype"] = rd.get("winType") or ((ast.get("round") or {}).get("winType"))
                    r["end"] = t_env
                    # positions of the winning team's players at round end
                elif t == "player-completed-plantBomb" and rn is not None:
                    R(gd, rn)["plant"] = {"t": t_env, "p": pos(ast), "by": a.get("id")}
                elif t == "player-completed-defuseBomb" and rn is not None:
                    R(gd, rn)["defuse"] = {"t": t_env, "p": pos(ast), "by": a.get("id")}
                elif t in ("player-killed-player", "player-selfkilled-player") and rn is not None:
                    r = R(gd, rn)
                    rd = ((a.get("stateDelta") or {}).get("round") or {})
                    r["kills"].append({
                        "t": t_env, "k": a.get("id"), "kt": ast.get("teamId"), "v": tg.get("id"), "vt": tst.get("teamId"),
                        "kp": pos(ast), "vp": pos(tst), "w": first_key(rd.get("weaponKills")), "fk": bool(rd.get("firstKill")),
                        "self": t == "player-selfkilled-player",
                    })
                elif t == "player-damaged-player" and rn is not None:
                    gdl = ((a.get("stateDelta") or {}).get("round") or {})
                    src = first_key({s["source"]["name"]: 1 for s in gdl.get("damageDealtSources", [])})
                    part = first_key({s["target"]["name"]: 1 for s in gdl.get("damageDealtTargets", [])})
                    R(gd, rn)["dmg"].append([round(t_env, 2), a.get("id"), tg.get("id"), src, part, gdl.get("damageDealt") or 0])
                elif t in ("player-pickedUp-item", "player-dropped-item") and rn is not None:
                    item = tg.get("id")
                    if item in PRIMARY:
                        R(gd, rn)["items"].append([round(t_env, 2), a.get("id"), "up" if "picked" in t else "drop", item, pos(ast)])
                elif t == "player-completed-captureUltimateOrb":
                    gd["orbs"].append([round(t_env, 2), a.get("id"), rn, pos(ast)])
                elif t == "player-used-ability":
                    c = [round(t_env, 2), a.get("id"), tg.get("id"), None, pos(ast), None, rn]
                    gd["casts"].append(c)
                    cast_ix[e["id"]] = (gid, c)
                elif t == "team-won-game":
                    gd["winner"] = a.get("id")

    for gid in rolled:
        out["games"].pop(gid, None)

    # Ability supplement: precise caster position, aim and the ability slot (ULTIMATE etc.)
    sp = f"{DATA_DIR}/val-ability-supplements/{sid}.jsonl.zst"
    if os.path.exists(sp):
        # casts already counted, by game, player, ability and time: a repeated row must not add another
        seen = {(gid, c[1], c[2], c[0]) for gid, gd in out["games"].items() for c in gd["casts"]}
        rejects: Counter[str] = Counter()
        with zstandard.open(sp, "rt", encoding="utf-8") as f:
            for line in f:
                c = orjson.loads(line)
                joined = cast_ix.get(c.get("grid_event_id")) if c.get("in_grid") else None
                if joined:
                    why = mismatch(c, *joined)
                    if why:
                        # the row contradicts the event it names, so nothing in it is used
                        rejects[f"different {why}"] += 1
                        continue
                ip = c.get("interpolated")
                good = ip and c.get("quality") in ("ok", "missing_after", "missing_before")
                # the caster's position at the cast and the movement frames around it (5 Hz, 1 Hz in
                # VCT Americas 2025) are extra position samples; a frame far from the cast is still a
                # real position at its own time
                gdx = out["games"].get(c.get("game_id"))
                if gdx is not None:
                    t0 = ts(c["occurred_at"])
                    sup = gdx.setdefault("trk_sup", [])
                    if good:
                        sup.append([round(t0, 2), c["player_id"], round(ip["position"]["x"]), round(ip["position"]["y"])])
                    for fr in (c.get("frame_before"), c.get("frame_after")):
                        if fr and fr.get("position") and abs(fr.get("offset_ms") or 0) <= 120000:
                            sup.append([round(t0 + fr["offset_ms"] / 1000, 2), c["player_id"], round(fr["position"]["x"]), round(fr["position"]["y"])])
                if joined:
                    row = joined[1]
                    row[3] = c.get("slot")
                    if good:
                        row[4] = [round(ip["position"]["x"]), round(ip["position"]["y"])]
                        row[5] = [round(ip["view"]["x"], 3), round(ip["view"]["y"], 3)]
                elif not c.get("in_grid") and c.get("game_id") in out["games"] and good:
                    # buy-phase / between-round casts that GRID does not report
                    t_cast = round(ts(c["occurred_at"]), 2)
                    key = (c["game_id"], c["player_id"], c.get("ability"), t_cast)
                    if key in seen:
                        rejects["duplicate cast"] += 1
                        continue
                    seen.add(key)
                    out["games"][c["game_id"]]["casts"].append([
                        t_cast, c["player_id"], c.get("ability"), c.get("slot"),
                        [round(ip["position"]["x"]), round(ip["position"]["y"])],
                        [round(ip["view"]["x"], 3), round(ip["view"]["y"], 3)], None,
                    ])
        if rejects:
            print(f"{sid} supplement rows rejected: " + ", ".join(f"{n} {why}" for why, n in rejects.items()), file=sys.stderr, flush=True)
    # drop games that never got a map or rounds (feed gaps)
    out["games"] = {k: v for k, v in out["games"].items() if v["map"] and v["rounds"]}
    return out


# bump when the extract format or the rows it accepts change, so cached extracts from an older version are rebuilt
EXTRACT_VERSION = 3
VERSION_FILE = EXTRACT_DIR / "VERSION"


def run_one(sid: str, fresh: bool = False) -> str:
    dst = EXTRACT_DIR / f"{sid}.json"
    if dst.exists() and not fresh:
        return f"{sid} cached"
    data = extract(sid)
    # a finished file is taken as cached, so an interrupted run must never leave half of one under that name
    tmp = EXTRACT_DIR / f"{sid}.json.tmp"
    tmp.write_bytes(orjson.dumps(data))
    os.replace(tmp, dst)
    return f"{sid} " + ", ".join(f"{g['map']}:{len(g['rounds'])}" for g in data["games"].values())


def main() -> None:
    EXTRACT_DIR.mkdir(parents=True, exist_ok=True)
    ids = sys.argv[1:] or [s["series_id"] for s in selected_series()]
    old = VERSION_FILE.read_text().strip() if VERSION_FILE.exists() else "1"
    fresh = old != str(EXTRACT_VERSION)
    if fresh:
        print(f"extract format changed ({old} -> {EXTRACT_VERSION}): rebuilding every series", flush=True)
    with ProcessPoolExecutor(max_workers=os.cpu_count()) as ex:
        for i, msg in enumerate(ex.map(run_one, ids, [fresh] * len(ids)), 1):
            print(f"[{i}/{len(ids)}] {msg}", flush=True)
    if not sys.argv[1:]:
        VERSION_FILE.write_text(str(EXTRACT_VERSION))


if __name__ == "__main__":
    main()
