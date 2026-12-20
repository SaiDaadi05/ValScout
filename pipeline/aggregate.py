"""Turn per-series extracts into per-team scouting profiles, league baselines and round replays.

Output (all under data/generated/, gitignored):
  index.json               teams, players, maps, events covered
  teams/{team_id}.json     full scouting profile for one team
  league/{circuit}.json    league averages and spreads for "What's unusual"
  games/{game_id}.json     round-by-round replay data for the round explorer
  tracks/{team}-{map}.json movement samples of one team on one map, per round
"""
from __future__ import annotations

import bisect
import collections
import math
import statistics as st
from collections import Counter, defaultdict

from common import (
    SIGNATURE_SLOT, SNIPERS, ULT_SLOT, WEAPONS, circuit, iter_extracts, load_json, series_index, title, write_json,
)
from config import GEN_DIR

TRADE_WINDOW = 5.0
PLAYER_KEYS = ["kpr", "adr", "kast", "hs", "fkpr", "fdpr", "utilPr", "kd", "abilDmgPr"]
TIME_BINS = [0, 10, 20, 30, 45, 60, 80, 100]  # seconds after barriers drop
TIME_LABELS = ["Buy", "0-10s", "10-20s", "20-30s", "30-45s", "45-60s", "60-80s", "80-100s", "100s+"]
BUYS = ["pistol", "eco", "half", "full"]
MIN_MAPS_FOR_LEAGUE = 6


def buy_class(rn: int, lv: float | None) -> str:
    if rn in (1, 13):
        return "pistol"
    lv = lv or 0
    if lv < 6000:
        return "eco"
    if lv < 18500:
        return "half"
    return "full"


def tbin(t: float) -> int:
    if t < 0:
        return 0
    return bisect.bisect_right(TIME_BINS, t)


class MapGeo:
    def __init__(self, meta):
        self.m = meta

    def uv(self, p):
        if not p or not self.m:
            return None
        x, y = p
        api = self.m.get("api")
        if api:  # official minimap transform from valorant-api.com, then quarter turns clockwise
            u, v = y * api["xm"] + api["xa"], x * api["ym"] + api["ya"]
            for _ in range(self.m.get("rot", 0)):
                u, v = 1 - v, u
            return [round(u, 4), round(v, 4)]
        u, v = y, -x
        for _ in range(self.m["rot"]):
            u, v = -v, u
        lo, span = self.m["lo"], self.m["span"]
        return [round((u - lo[0]) / span, 4), round((v - lo[1]) / span, 4)]

    def site(self, uvp):
        if not uvp or not self.m or not self.m["sites"]:
            return None
        best = min(self.m["sites"], key=lambda s: math.hypot(uvp[0] - s["u"], uvp[1] - s["v"]))
        return best["name"]

    def zone(self, uvp):
        if not uvp or not self.m:
            return "Unknown"
        u, v = uvp
        if self.m.get("callouts"):  # nearest named callout on the real map
            return min(self.m["callouts"], key=lambda c: (c["u"] - u) ** 2 + (c["v"] - v) ** 2)["name"]
        if not self.m["sites"]:
            return "Unknown"
        ds = sorted(((math.hypot(u - s["u"], v - s["v"]), s) for s in self.m["sites"]), key=lambda x: x[0])
        d0, s0 = ds[0]
        if d0 < s0["r"] * 1.15:
            return f"{s0['name']} Site"
        sp = self.m["spawn"]
        da = math.hypot(u - sp["attacker"][0], v - sp["attacker"][1])
        dd = math.hypot(u - sp["defender"][0], v - sp["defender"][1])
        if dd < 0.1:
            return "Defender Spawn"
        if da < 0.1:
            return "Attacker Spawn"
        if len(ds) > 1 and ds[1][0] - d0 < 0.08 and abs(u - (ds[0][1]["u"] + ds[1][1]["u"]) / 2) < 0.12:
            return "Mid"
        return f"{s0['name']} Main" if v > s0["v"] else f"{s0['name']} Back"


def load_geo():
    geo = {}
    for p in (GEN_DIR / "maps").glob("*.json"):
        geo[p.stem] = MapGeo(load_json(p))
    return geo


def rate(a, b):
    return round(a / b, 4) if b else None


def new_team():
    return {
        "games": [], "rounds": [], "veto": [], "players": defaultdict(lambda: defaultdict(float)),
        "player_agents": defaultdict(Counter), "player_abil": defaultdict(lambda: defaultdict(lambda: [0, 0, 0])),
        "spatial": defaultdict(lambda: {"kills": [], "deaths": [], "casts": [], "plants": [], "setup": [], "op": [], "orbs": [], "duels": []}),
        "abil": defaultdict(lambda: {"casts": 0, "atk": 0, "def": 0, "time": [0] * len(TIME_LABELS), "postPlant": 0,
                                       "preContact": 0, "dmg": 0, "kills": 0, "winWhenUsed": [0, 0], "situ": Counter(), "zones": Counter()}),
        "agent_rounds": Counter(), "agent_rounds_side": Counter(), "agent_maps": Counter(), "comps": defaultdict(Counter),
        "op": {"holders": defaultdict(lambda: defaultdict(float)), "byBuy": defaultdict(lambda: [0, 0]), "kills_t": [0] * len(TIME_LABELS),
               "deaths_to_op": 0, "enemy_op_rounds": 0, "pickups": 0, "lost": 0, "kills_zone": Counter(), "byMapSide": defaultdict(lambda: [0, 0]),
               "src": Counter()},
        "orbs": 0, "names": Counter(), "tracks": defaultdict(list),
        # every non-passive cast, so the app can recount abilities under any round filter
        "castlog": [], "castkeys": {}, "zones": {},
    }


def main():
    sidx = series_index()
    geo = load_geo()
    teams: dict[str, dict] = defaultdict(new_team)
    team_circuit: dict[str, Counter] = defaultdict(Counter)
    team_events: dict[str, set] = defaultdict(set)
    pnames: dict[str, Counter] = defaultdict(Counter)
    pteam: dict[str, Counter] = defaultdict(Counter)
    events_seen = Counter()
    # league-level agent ability baselines: (circuit, agent, ability) -> casts, and (circuit, agent) -> player-rounds
    lg_abil = Counter()
    lg_agent_rounds = Counter()

    for d in iter_extracts():
        sid = d["sid"]
        si = sidx.get(sid, {})
        event = si.get("event", "")
        date = (si.get("scheduled_start") or "")[:10]
        circ = circuit(event)
        events_seen[event] += 1
        series_tids = set()
        for g in d["games"].values():
            series_tids |= set(g["teams"])
        for tid in series_tids:
            for vv in d["veto"]:
                pass
            teams[tid]["veto"].append({"sid": sid, "date": date, "event": event, "steps": d["veto"], "teams": sorted(series_tids)})

        for gi, g in enumerate(d["games"].values()):
            m = g["map"]
            gg = geo.get(m) or MapGeo(None)
            tids = list(g["teams"])
            if len(tids) != 2:
                continue
            for tid, nm in g["teams"].items():
                teams[tid]["names"][nm] += 1
                team_circuit[tid][circ] += 1
                team_events[tid].add(event)
            players = g["players"]
            for pid, p in players.items():
                pnames[pid][p["name"]] += 1
                pteam[pid][p["team"]] += 1
            rounds = sorted(((int(k), r) for k, r in g["rounds"].items() if r.get("teams") and r.get("win") and r.get("ft")), key=lambda x: x[0])
            if len(rounds) < 10:
                continue
            # assign supplement-only casts (no round number) to rounds by time
            starts = [(r.get("start") or r["ft"] - 30, r.get("end") or r["ft"] + 120, rn) for rn, r in rounds]
            casts_by_round = defaultdict(list)
            for c in g["casts"]:
                rn = c[6]
                if rn is None:
                    for s0, e0, rr in starts:
                        if s0 - 1 <= c[0] <= e0 + 1:
                            rn = rr
                            break
                if rn is not None:
                    casts_by_round[int(rn)].append(c)

            sup = sorted(g.get("trk_sup", []), key=lambda x: x[0])
            sup_t = [x[0] for x in sup]

            score = Counter()
            side_wins = {t: Counter() for t in tids}
            start_side = {}
            replay_rounds = []
            agents = {pid: p.get("agent") for pid, p in players.items()}
            for pid, p in players.items():
                if p.get("agent"):
                    teams[p["team"]]["agent_maps"][p["agent"]] += 1
            for t in tids:
                comp = tuple(sorted(title(agents[p]) for p in players if players[p]["team"] == t and agents.get(p)))
                if len(comp) == 5:
                    teams[t]["comps"][m][comp] += 1

            prev_win = {}
            # previous round, for working out where an Operator came from
            prev = None  # {"rn", "sides", "op", "died", "op_died"}
            for rn, r in rounds:
                ft = r["ft"]
                sides = {t: r["teams"][t]["side"] for t in tids if t in r["teams"]}
                if len(sides) != 2:
                    continue
                if rn == 1:
                    start_side = dict(sides)
                win = r["win"]
                score[win] += 1
                lv = {t: r["teams"][t].get("lv") or 0 for t in tids}
                buys = {t: buy_class(rn, lv[t]) for t in tids}
                pl = r.get("pl") or {}
                kills = sorted([k for k in r["kills"] if not k.get("self")], key=lambda k: k["t"])
                plant = r.get("plant")
                plant_t = plant["t"] - ft if plant else None
                plant_uv = gg.uv(plant.get("p")) if plant else None
                plant_site = gg.site(plant_uv) if plant_uv else None
                rcasts = casts_by_round.get(rn, [])
                trk = round_tracks(gg, r, sup, sup_t, ft, (r.get("end") or ft + 100), kills)
                # Operator holders: bought (in inventory at barrier drop) or picked up later
                op_hold = {pid for pid, s in pl.items() if s.get("w") == "operator"}
                for it in r.get("items", []):
                    if it[3] == "operator" and it[2] == "up":
                        op_hold.add(it[1])
                op_bought = {pid for pid, s in pl.items() if s.get("w") == "operator"}
                # The feed has no pickup events, so the source of each Operator is inferred:
                #   k = kept: had it last round on the same side and survived
                #   a = picked up after last round: survived last round, an Operator holder died in it, no Operator last round
                #   m = picked up mid-round: an Operator kill by a player who had no Operator at barrier drop
                #   b = bought: everything else at barrier drop
                died_now = {k["v"] for k in kills}
                mid_op = {k["k"] for k in kills if k["w"] == "operator" and k["k"] not in op_bought}
                op_hold |= mid_op
                op_src = {}
                for pid in op_hold:
                    if pid in mid_op:
                        op_src[pid] = "m"
                        continue
                    team_id = players.get(pid, {}).get("team")
                    same = bool(prev and prev["rn"] == rn - 1 and prev["sides"].get(team_id) == sides.get(team_id))
                    if same and pid in prev["op"] and pid not in prev["died"]:
                        op_src[pid] = "k"
                    elif same and pid not in prev["died"] and prev["op_died"]:
                        op_src[pid] = "a"
                    else:
                        op_src[pid] = "b"
                # alive tracking for clutches + trades
                alive = {t: {pid for pid in pl if players.get(pid, {}).get("team") == t} for t in tids}
                deaths_t = {}
                clutch = {}
                traded = set()
                first = kills[0] if kills else None
                for i, k in enumerate(kills):
                    vt = k["vt"]
                    if k["v"] in alive.get(vt, set()):
                        alive[vt].discard(k["v"])
                    deaths_t[k["v"]] = k["t"]
                    # trade: the victim's killer dies to the victim's team within the window
                    for k2 in kills[i + 1:]:
                        if k2["t"] - k["t"] > TRADE_WINDOW:
                            break
                        if k2["v"] == k["k"] and k2["kt"] == vt:
                            traded.add(k["v"])
                            break
                    for t in tids:
                        if len(alive[t]) == 1 and t not in clutch:
                            o = [x for x in tids if x != t][0]
                            if len(alive[o]) >= 1:
                                clutch[t] = (next(iter(alive[t])), len(alive[o]))
                round_rec_by_team = {}
                for t in tids:
                    o = [x for x in tids if x != t][0]
                    side = sides[t]
                    tm = teams[t]
                    won = win == t
                    side_wins[t][(side, won)] += 1
                    tk = [k for k in kills if k["kt"] == t]
                    td = [k for k in kills if k["vt"] == t]
                    t_casts = [c for c in rcasts if players.get(c[1], {}).get("team") == t]
                    fk_us = bool(first and first["kt"] == t)
                    fk_uv = gg.uv(first["vp"]) if first else None
                    rec = {
                        "g": len(tm["games"]), "gid": g["id"], "m": m, "rn": rn, "side": side, "won": won, "wt": r.get("wtype"),
                        "buy": buys[t], "obuy": buys[o], "lv": lv[t], "olv": lv[o],
                        "fk": None if not first else (1 if fk_us else 0), "fkt": round(first["t"] - ft, 1) if first else None,
                        "fkw": first["w"] if first else None, "fkz": gg.zone(fk_uv) if first else None,
                        "plant": plant_site if plant else None, "pt": round(plant_t, 1) if plant_t is not None else None,
                        "defuse": bool(r.get("defuse")), "op": len([p for p in op_bought if players.get(p, {}).get("team") == t]),
                        "oop": len([p for p in op_bought if players.get(p, {}).get("team") == o]),
                        "k": len(tk), "d": len(td), "util": len([c for c in t_casts if c[3] != "PASSIVE"]),
                        "ult": len([c for c in t_casts if c[3] == ULT_SLOT]),
                        "clutch": (clutch[t][1] if t in clutch else None), "cw": (won if t in clutch else None),
                        "after": prev_win.get(t),
                    }
                    tm["rounds"].append(rec)
                    ri = len(tm["rounds"]) - 1
                    if first:
                        tm["spatial"][m]["duels"].append(duel_row(first, t, side, ri, ft, trk, gg))
                    tm["tracks"][m].append([ri, 0 if side == "attacker" else 1, {p: v for p, v in trk.items() if players.get(p, {}).get("team") == t}])
                    rec["oph"] = sorted(p for p in op_hold if players.get(p, {}).get("team") == t)
                    rec["ops"] = "".join(op_src[p] for p in rec["oph"])
                    for p in rec["oph"]:
                        tm["op"]["src"][op_src[p]] += 1
                    # per-player line for this round: [pid, k, died, fk, fd, kast, traded, dmg, hs, hits, util, ult, clutch, opk]
                    rps = {}
                    rec["ps"] = rps
                    round_rec_by_team[t] = rec
                    # --- abilities
                    pre_contact_t = first["t"] if first else 1e18
                    for c in t_casts:
                        if c[3] == "PASSIVE":
                            continue
                        ag = agents.get(c[1])
                        key = (ag, c[2], c[3])
                        a = tm["abil"][key]
                        a["casts"] += 1
                        a["atk" if side == "attacker" else "def"] += 1
                        rt = c[0] - ft
                        a["time"][tbin(rt)] += 1
                        if plant and c[0] >= plant["t"]:
                            a["postPlant"] += 1
                        if c[0] < pre_contact_t:
                            a["preContact"] += 1
                        cuv = gg.uv(c[4])
                        if cuv:
                            a["zones"][gg.zone(cuv)] += 1
                        if c[3] == ULT_SLOT:
                            if side == "attacker":
                                situ = "Post-plant" if plant and c[0] >= plant["t"] else "Execute / entry"
                            else:
                                situ = "Retake" if plant and c[0] >= plant["t"] else "Site hold"
                            a["situ"][situ] += 1
                        lg_abil[(circ, ag, c[2], c[3])] += 1
                        ck = tm["castkeys"].setdefault((ag, c[2], c[3]), len(tm["castkeys"]))
                        zi = tm["zones"].setdefault(gg.zone(cuv), len(tm["zones"])) if cuv else -1
                        flags = (1 if c[0] < pre_contact_t else 0) | (2 if plant and c[0] >= plant["t"] else 0)
                        tm["castlog"].append([ri, c[1], ck, round(rt, 1), flags, zi])
                        tm["player_abil"][c[1]][(ag, c[2], c[3])][0] += 1
                        if cuv:
                            dv = [round(c[5][0], 2), round(c[5][1], 2)] if c[5] else None
                            tm["spatial"][m]["casts"].append([cuv[0], cuv[1], round(rt, 1), 0 if side == "attacker" else 1, c[2], agents.get(c[1]), c[1], c[3], dv and gg_dir(gg, c[5]), ri])
                            if side == "defender" and 0 <= rt <= 20:
                                tm["spatial"][m]["setup"].append([cuv[0], cuv[1], round(rt, 1), c[1], ri])
                    used = {(agents.get(c[1]), c[2], c[3]) for c in t_casts if c[3] != "PASSIVE"}
                    for key in used:
                        tm["abil"][key]["winWhenUsed"][0] += 1
                        tm["abil"][key]["winWhenUsed"][1] += int(won)
                    # --- spatial kills/deaths
                    for k in tk:
                        kuv = gg.uv(k["kp"])
                        if kuv:
                            tm["spatial"][m]["kills"].append([kuv[0], kuv[1], round(k["t"] - ft, 1), 0 if side == "attacker" else 1, k["w"], k["k"], int(k["fk"]), won, ri])
                    for k in td:
                        vuv = gg.uv(k["vp"])
                        if vuv:
                            tm["spatial"][m]["deaths"].append([vuv[0], vuv[1], round(k["t"] - ft, 1), 0 if side == "attacker" else 1, k["w"], k["v"], int(k["fk"]), won, ri])
                            if side == "defender" and k["t"] - ft <= 25:
                                tm["spatial"][m]["setup"].append([vuv[0], vuv[1], round(k["t"] - ft, 1), k["v"], ri])
                    if plant and plant_uv and side == "attacker":
                        tm["spatial"][m]["plants"].append([plant_uv[0], plant_uv[1], round(plant_t, 1), plant_site, won, ri])
                    # --- per-player
                    for pid in [p for p in pl if players.get(p, {}).get("team") == t]:
                        ps = tm["players"][pid]
                        ag = agents.get(pid)
                        tm["player_agents"][pid][ag] += 1
                        tm["agent_rounds"][ag] += 1
                        tm["agent_rounds_side"][(ag, side)] += 1
                        lg_agent_rounds[(circ, ag)] += 1
                        ps["rounds"] += 1
                        ps["r_" + side] += 1
                        nk = len([k for k in tk if k["k"] == pid])
                        died = pid in deaths_t
                        ps["k"] += nk
                        ps["d"] += int(died)
                        if nk >= 2:
                            ps["mk"] += 1
                        if nk >= 3:
                            ps["mk3"] += 1
                        if first and first["k"] == pid:
                            ps["fk"] += 1
                        if first and first["v"] == pid:
                            ps["fd"] += 1
                        if nk or not died or pid in traded:
                            ps["kast"] += 1
                        if died and pid in traded:
                            ps["traded"] += 1
                        if t in clutch and clutch[t][0] == pid:
                            ps["clutch"] += 1
                            ps["clutch_w"] += int(won)
                        ps["ult_c"] += len([c for c in t_casts if c[1] == pid and c[3] == ULT_SLOT])
                        ps["util"] += len([c for c in t_casts if c[1] == pid and c[3] != "PASSIVE"])
                        tm["player_abil"][pid]["__rounds__"][0] += 1
                        rps[pid] = [pid, nk, int(died), int(bool(first and first["k"] == pid)), int(bool(first and first["v"] == pid)),
                                    int(bool(nk or not died or pid in traded)), int(died and pid in traded), 0, 0, 0,
                                    len([c for c in t_casts if c[1] == pid and c[3] != "PASSIVE"]),
                                    len([c for c in t_casts if c[1] == pid and c[3] == ULT_SLOT]),
                                    int(t in clutch and clutch[t][0] == pid),
                                    len([k for k in tk if k["k"] == pid and k["w"] == "operator"])]
                        if pid in op_hold:
                            oh = tm["op"]["holders"][pid]
                            oh["rounds"] += 1
                            oh["r_" + side] += 1
                            oh["won"] += int(won)
                            ok = [k for k in tk if k["k"] == pid and k["w"] == "operator"]
                            oh["kills"] += len(ok)
                            oh["deaths"] += int(died)
                            oh["fk"] += int(bool(first and first["k"] == pid and first["w"] == "operator"))
                            oh["fd"] += int(bool(first and first["v"] == pid))
                            if pid in op_bought:
                                oh["bought"] += 1
                            oh["src_" + op_src[pid]] += 1
                    # --- damage
                    for dm in r["dmg"]:
                        a_id, v_id, src, part, amt = dm[1], dm[2], dm[3], dm[4], dm[5]
                        if players.get(a_id, {}).get("team") != t or players.get(v_id, {}).get("team") == t:
                            continue
                        ps = tm["players"][a_id]
                        ps["dmg"] += amt
                        line = rps.get(a_id)
                        if line:
                            line[7] += amt
                        if src in WEAPONS:
                            ps["hits"] += 1
                            ps["hs"] += int(part == "head")
                            if line:
                                line[9] += 1
                                line[8] += int(part == "head")
                        elif src and src not in ("spike", "unknown"):
                            ps["admg"] += amt
                            ag = agents.get(a_id)
                            for key in list(tm["abil"].keys()):
                                pass
                            k2 = next((kk for kk in tm["abil"] if kk[0] == ag and kk[1] == src), None)
                            if k2:
                                tm["abil"][k2]["dmg"] += amt
                    for k in tk:
                        if k["w"] and k["w"] not in WEAPONS and k["w"] not in ("spike", "unknown"):
                            ag = agents.get(k["k"])
                            k2 = next((kk for kk in tm["abil"] if kk[0] == ag and kk[1] == k["w"]), None)
                            if k2:
                                tm["abil"][k2]["kills"] += 1
                            tm["players"][k["k"]]["akills"] += 1
                    rec["ps"] = [v[:7] + [round(v[7])] + v[8:] for v in rps.values()]
                    # --- operator, team level
                    opn = rec["op"]
                    tm["op"]["byBuy"][buys[t]][0] += 1
                    tm["op"]["byBuy"][buys[t]][1] += int(opn > 0)
                    tm["op"]["byMapSide"][(m, side)][0] += 1
                    tm["op"]["byMapSide"][(m, side)][1] += int(opn > 0)
                    for k in tk:
                        if k["w"] == "operator":
                            tm["op"]["kills_t"][tbin(k["t"] - ft)] += 1
                            kuv = gg.uv(k["kp"])
                            if kuv:
                                tm["spatial"][m]["op"].append([kuv[0], kuv[1], round(k["t"] - ft, 1), 0 if side == "attacker" else 1, k["k"], 1, ri])
                                tm["op"]["kills_zone"][(side, gg.zone(kuv))] += 1
                    for k in td:
                        if k["v"] in op_hold:
                            vuv = gg.uv(k["vp"])
                            if vuv:
                                tm["spatial"][m]["op"].append([vuv[0], vuv[1], round(k["t"] - ft, 1), 0 if side == "attacker" else 1, k["v"], 0, ri])
                        if k["w"] == "operator":
                            tm["op"]["deaths_to_op"] += 1
                    if rec["oop"]:
                        tm["op"]["enemy_op_rounds"] += 1
                    for it in r.get("items", []):
                        if it[3] == "operator" and it[2] == "up" and players.get(it[1], {}).get("team") == t and it[1] not in op_bought:
                            tm["op"]["pickups"] += 1
                        if it[3] == "operator" and it[2] == "up" and players.get(it[1], {}).get("team") == o and it[1] not in op_bought:
                            tm["op"]["lost"] += 1
                for t in tids:
                    prev_win[t] = win == t
                prev = {"rn": rn, "sides": dict(sides), "op": set(op_hold), "died": died_now, "op_died": bool(op_hold & died_now)}
                # replay round (both teams)
                replay_rounds.append({
                    "rn": rn, "sides": sides, "win": win, "wt": r.get("wtype"), "dur": round((r.get("end") or ft) - ft, 1),
                    "lv": lv, "buy": buys, "plant": {"t": round(plant_t, 1), "uv": plant_uv, "site": plant_site, "by": plant.get("by")} if plant else None,
                    "defuse": {"t": round(r["defuse"]["t"] - ft, 1), "by": r["defuse"].get("by")} if r.get("defuse") else None,
                    "kills": [[round(k["t"] - ft, 1), k["k"], k["v"], k["w"], gg.uv(k["kp"]), gg.uv(k["vp"])] for k in kills],
                    "casts": [[round(c[0] - ft, 1), c[1], c[2], c[3], gg.uv(c[4]), gg_dir(gg, c[5]) if c[5] else None] for c in sorted(rcasts, key=lambda c: c[0]) if c[3] != "PASSIVE"],
                    "weapons": {pid: s.get("w") for pid, s in pl.items()},
                    "opsrc": op_src,
                    "trk": trk,
                })
            for o in g.get("orbs", []):
                p = players.get(o[1])
                if p:
                    teams[p["team"]]["orbs"] += 1
                    ouv = gg.uv(o[3])
                    if ouv:
                        teams[p["team"]]["spatial"][m]["orbs"].append([ouv[0], ouv[1], o[1]])
            for t in tids:
                o = [x for x in tids if x != t][0]
                sw = side_wins[t]
                pick_by = None
                for vstep in d["veto"]:
                    if vstep["map"] == m and vstep["a"] == "picked":
                        pick_by = "us" if vstep["tid"] == t else "them"
                    elif vstep["map"] == m and vstep["a"] == "decider":
                        pick_by = "decider"
                teams[t]["games"].append({
                    "gid": g["id"], "sid": sid, "date": date, "event": event, "stage": si.get("stage"), "map": m,
                    "opp": g["teams"][o], "oppId": o, "score": score[t], "oscore": score[o], "won": score[t] > score[o],
                    "start": start_side.get(t), "atkW": sw[("attacker", True)], "atkL": sw[("attacker", False)],
                    "defW": sw[("defender", True)], "defL": sw[("defender", False)], "pick": pick_by,
                    "players": [{"id": pid, "name": p["name"], "agent": p.get("agent")} for pid, p in players.items() if p["team"] == t],
                })
            write_json(f"games/{g['id']}.json", {
                "gid": g["id"], "sid": sid, "date": date, "event": event, "map": m, "teams": g["teams"],
                "players": {pid: {"name": p["name"], "team": p["team"], "agent": p.get("agent")} for pid, p in players.items()},
                "rounds": replay_rounds,
            })

    # ------------------------------------------------------------------ outputs
    team_meta = {}
    for tid, tm in teams.items():
        if not tm["games"]:
            continue
        team_meta[tid] = {
            "id": tid, "name": tm["names"].most_common(1)[0][0], "circuit": team_circuit[tid].most_common(1)[0][0],
            "maps": len(tm["games"]), "series": len({g["sid"] for g in tm["games"]}),
            "events": sorted(team_events[tid]), "last": max(g["date"] for g in tm["games"]),
        }
    metrics = {tid: team_metrics(tm) for tid, tm in teams.items() if tid in team_meta}
    # league baselines per circuit
    for circ in ("vct", "gc"):
        ids = [t for t, mt in team_meta.items() if mt["circuit"] == circ and mt["maps"] >= MIN_MAPS_FOR_LEAGUE]
        base = {}
        keys = set().union(*[metrics[t].keys() for t in ids]) if ids else set()
        for k in keys:
            vals = [metrics[t][k] for t in ids if metrics[t].get(k) is not None]
            if len(vals) >= 4:
                base[k] = {"mean": round(st.mean(vals), 4), "sd": round(st.pstdev(vals), 4), "n": len(vals),
                           "min": round(min(vals), 4), "max": round(max(vals), 4),
                           "values": {t: metrics[t][k] for t in ids if metrics[t].get(k) is not None}}
        agent_base = {}
        for (c, ag, ab, slot), n in lg_abil.items():
            if c != circ or not ag:
                continue
            rr = lg_agent_rounds[(c, ag)]
            agent_base[f"{ag}|{ab}|{slot}"] = round(n / rr, 4) if rr else None
        write_json(f"league/{circ}.json", {"circuit": circ, "teams": ids, "metrics": base, "abilityPerRound": agent_base})

    players_index = {}
    pdist = {"vct": defaultdict(list), "gc": defaultdict(list)}
    for tid, tm in teams.items():
        if tid not in team_meta:
            continue
        prof = build_profile(tid, tm, team_meta[tid], metrics[tid], pnames)
        write_json(f"teams/{tid}.json", prof)
        for mp, rows in tm["tracks"].items():
            write_json(f"tracks/{tid}-{mp}.json", {"team": tid, "map": mp, "rounds": rows})
        for p in prof["players"]:
            players_index[p["id"]] = {"id": p["id"], "name": p["name"], "team": tid}
            if p["rounds"] >= 150:
                d = pdist[team_meta[tid]["circuit"]]
                for k in PLAYER_KEYS:
                    if p.get(k) is not None:
                        d[k].append(p[k])
                d["opRate"].append(p["op"]["rate"] or 0)
                d["clutchWr"].append(p["clutchW"] / p["clutch"] if p["clutch"] else 0)
    for circ, d in pdist.items():
        path = GEN_DIR / "league" / f"{circ}.json"
        if path.exists():
            lg = load_json(path)
            lg["players"] = {k: sorted(v) for k, v in d.items()}
            write_json(f"league/{circ}.json", lg)
    write_json("index.json", {
        # bump with the app's DATA_VERSION when the output format changes
        "dataVersion": 2,
        "teams": sorted(team_meta.values(), key=lambda t: (-t["maps"], t["name"])),
        "maps": sorted(p.stem for p in (GEN_DIR / "maps").glob("*.json")),
        "events": dict(events_seen), "players": players_index,
        "timeLabels": TIME_LABELS,
    })
    print("teams", len(team_meta), "players", len(players_index))


def approach(f, t_end, span=12.0):
    """Samples of one track in the `span` seconds up to t_end, plus the last one before them (where the
    player was coming from), with times relative to t_end."""
    out = []
    before = None
    for i in range(0, len(f), 3):
        if f[i] < t_end - span:
            before = i
        elif f[i] <= t_end + 0.3:
            if before is not None and not out:
                out += [round(f[before] - t_end, 1), f[before + 1], f[before + 2]]
            out += [round(f[i] - t_end, 1), f[i + 1], f[i + 2]]
    if not out and before is not None:
        out = [round(f[before] - t_end, 1), f[before + 1], f[before + 2]]
    return out


def duel_row(first, t, side, ri, ft, trk, gg):
    """Opening duel seen from team t:
    [roundIndex, t, side, won, weapon, theirPlayer, otherPlayer, theirUV, otherUV, theirApproach, otherApproach]."""
    won = first["kt"] == t
    kuv, vuv = gg.uv(first["kp"]), gg.uv(first["vp"])
    ours, theirs = (first["k"], first["v"]) if won else (first["v"], first["k"])
    ouv, tuv = (kuv, vuv) if won else (vuv, kuv)
    tk = round(first["t"] - ft, 1)
    return [ri, tk, 0 if side == "attacker" else 1, int(won), first["w"], ours, theirs, ouv, tuv,
            approach(trk.get(ours, []), tk), approach(trk.get(theirs, []), tk)]


def round_tracks(gg: MapGeo, r, sup, sup_t, ft, end, kills):
    """Movement samples per player for one round: {pid: [t, u, v, t, u, v, ...]}, t from barrier drop.

    The feed has no movement stream. Samples come from player positions on game events (a player's
    position changes only when they are part of an event) and from the supplement frames around casts,
    so gaps of several seconds are normal and the app interpolates between samples."""
    died = {}
    for k in kills:
        died.setdefault(k["v"], k["t"])
    pts = defaultdict(list)
    for t, pid, x, y in r.get("trk", []):
        pts[pid].append((t, x, y))
    i = bisect.bisect_left(sup_t, ft - 1)
    while i < len(sup) and sup[i][0] <= end:
        t, pid, x, y = sup[i]
        pts[pid].append((t, x, y))
        i += 1
    out = {}
    for pid, arr in pts.items():
        arr.sort()
        stop = min(end, died.get(pid, end))
        flat = []
        last = None
        for t, x, y in arr:
            if t > stop + 0.3:
                break
            rt = t - ft
            if rt < -0.5:
                # before barrier drop: keep only the latest spawn position
                last = (x, y)
                continue
            if not flat and last and rt > 0.5:
                uv0 = gg.uv(last)
                if uv0:
                    flat += [0.0, round(uv0[0], 3), round(uv0[1], 3)]
            uv = gg.uv((x, y))
            if not uv:
                continue
            u, v = round(uv[0], 3), round(uv[1], 3)
            if flat and abs(flat[-2] - u) < 0.002 and abs(flat[-1] - v) < 0.002:
                continue
            if flat and rt - flat[-3] < 0.15:
                flat[-3:] = [round(max(rt, 0), 1), u, v]
                continue
            flat += [round(max(rt, 0), 1), u, v]
        if flat:
            out[pid] = flat
    return out


def gg_dir(gg: MapGeo, view):
    """Rotate an aim vector into screen space."""
    if not view or not gg.m:
        return None
    x, y = view
    u, v = y, -x
    for _ in range(gg.m["rot"]):
        u, v = -v, u
    return [round(u, 2), round(v, 2)]


def team_metrics(tm) -> dict:
    R = tm["rounds"]
    if not R:
        return {}

    def wr(sel):
        s = [r for r in R if sel(r)]
        return rate(sum(r["won"] for r in s), len(s)) if len(s) >= 5 else None

    m = {}
    m["atk_rw"] = wr(lambda r: r["side"] == "attacker")
    m["def_rw"] = wr(lambda r: r["side"] == "defender")
    m["pistol_wr"] = wr(lambda r: r["buy"] == "pistol")
    m["conv_after_pistol"] = wr(lambda r: r["rn"] in (2, 14) and r["after"] is True)
    m["break_after_pistol_loss"] = wr(lambda r: r["rn"] in (2, 14) and r["after"] is False)
    m["eco_wr"] = wr(lambda r: r["buy"] == "eco")
    m["half_wr"] = wr(lambda r: r["buy"] == "half")
    m["full_wr"] = wr(lambda r: r["buy"] == "full")
    m["anti_eco_wr"] = wr(lambda r: r["obuy"] == "eco" and r["buy"] == "full")
    second = [r for r in R if r["rn"] in (2, 14) and r["after"] is False]
    m["force_after_pistol_loss"] = rate(sum(r["buy"] in ("half", "full") for r in second), len(second)) if len(second) >= 4 else None
    fk = [r for r in R if r["fk"] is not None]
    m["fk_share"] = rate(sum(r["fk"] for r in fk), len(fk))
    m["fk_atk"] = rate(sum(r["fk"] for r in fk if r["side"] == "attacker"), len([r for r in fk if r["side"] == "attacker"]))
    m["fk_def"] = rate(sum(r["fk"] for r in fk if r["side"] == "defender"), len([r for r in fk if r["side"] == "defender"]))
    m["fk_conv"] = wr(lambda r: r["fk"] == 1)
    m["fd_recover"] = wr(lambda r: r["fk"] == 0)
    atk = [r for r in R if r["side"] == "attacker"]
    m["plant_rate"] = rate(sum(r["plant"] is not None for r in atk), len(atk))
    m["post_plant_wr"] = wr(lambda r: r["side"] == "attacker" and r["plant"] is not None)
    m["retake_wr"] = wr(lambda r: r["side"] == "defender" and r["plant"] is not None)
    pts = [r["pt"] for r in atk if r["pt"] is not None]
    m["plant_time"] = round(st.median(pts), 1) if len(pts) >= 5 else None
    fkt = [r["fkt"] for r in R if r["fkt"] is not None and r["side"] == "attacker"]
    m["first_contact_atk"] = round(st.median(fkt), 1) if len(fkt) >= 5 else None
    m["op_rate_atk"] = rate(sum(r["op"] > 0 for r in atk), len(atk))
    dfd = [r for r in R if r["side"] == "defender"]
    m["op_rate_def"] = rate(sum(r["op"] > 0 for r in dfd), len(dfd))
    m["op_round_wr"] = wr(lambda r: r["op"] > 0 and r["buy"] == "full")
    m["no_op_round_wr"] = wr(lambda r: r["op"] == 0 and r["buy"] == "full")
    m["util_atk"] = rate(sum(r["util"] for r in atk), len(atk))
    m["util_def"] = rate(sum(r["util"] for r in dfd), len(dfd))
    maps = len(tm["games"])
    m["ult_per_map"] = rate(sum(r["ult"] for r in R), maps)
    m["orbs_per_map"] = rate(tm["orbs"], maps)
    cl = [r for r in R if r["clutch"] is not None]
    m["clutch_wr"] = rate(sum(bool(r["cw"]) for r in cl), len(cl)) if len(cl) >= 5 else None
    P = tm["players"].values()
    hits = sum(p["hits"] for p in P)
    m["hs_pct"] = rate(sum(p["hs"] for p in P), hits)
    dmg = sum(p["dmg"] for p in P)
    m["ability_dmg_share"] = rate(sum(p["admg"] for p in P), dmg)
    deaths = sum(p["d"] for p in P)
    m["trade_rate"] = rate(sum(p["traded"] for p in P), deaths)
    m["map_wr"] = rate(sum(g["won"] for g in tm["games"]), maps)
    return m


METRIC_INFO = {
    "atk_rw": ("Attack round win %", "pct", "Rounds"),
    "def_rw": ("Defense round win %", "pct", "Rounds"),
    "pistol_wr": ("Pistol round win %", "pct", "Economy"),
    "conv_after_pistol": ("Win round after pistol win", "pct", "Economy"),
    "break_after_pistol_loss": ("Win round after pistol loss", "pct", "Economy"),
    "eco_wr": ("Eco round win %", "pct", "Economy"),
    "half_wr": ("Half-buy round win %", "pct", "Economy"),
    "full_wr": ("Full-buy round win %", "pct", "Economy"),
    "anti_eco_wr": ("Full buy vs eco win %", "pct", "Economy"),
    "force_after_pistol_loss": ("Force-buy after pistol loss", "pct", "Economy"),
    "fk_share": ("First kill share", "pct", "Duels"),
    "fk_atk": ("First kill share on attack", "pct", "Duels"),
    "fk_def": ("First kill share on defense", "pct", "Duels"),
    "fk_conv": ("Round win after first kill", "pct", "Duels"),
    "fd_recover": ("Round win after first death", "pct", "Duels"),
    "plant_rate": ("Plant rate on attack", "pct", "Tempo"),
    "post_plant_wr": ("Post-plant win %", "pct", "Tempo"),
    "retake_wr": ("Retake win %", "pct", "Tempo"),
    "plant_time": ("Median plant time", "sec", "Tempo"),
    "first_contact_atk": ("First kill time on attack", "sec", "Tempo"),
    "op_rate_atk": ("Rounds with an Operator, attack", "pct", "Operator"),
    "op_rate_def": ("Rounds with an Operator, defense", "pct", "Operator"),
    "op_round_wr": ("Full-buy win % with an Operator", "pct", "Operator"),
    "no_op_round_wr": ("Full-buy win % without an Operator", "pct", "Operator"),
    "util_atk": ("Utility casts per attack round", "num", "Utility"),
    "util_def": ("Utility casts per defense round", "num", "Utility"),
    "ult_per_map": ("Ultimates used per map", "num", "Utility"),
    "orbs_per_map": ("Ult orbs taken per map", "num", "Utility"),
    "ability_dmg_share": ("Damage dealt by abilities", "pct", "Utility"),
    "clutch_wr": ("Clutch win %", "pct", "Duels"),
    "hs_pct": ("Headshot %", "pct", "Duels"),
    "trade_rate": ("Deaths traded within 5s", "pct", "Duels"),
    "map_wr": ("Map win %", "pct", "Rounds"),
}


def build_profile(tid, tm, meta, metrics, pnames):
    R = tm["rounds"]
    games = sorted(tm["games"], key=lambda g: g["date"], reverse=True)
    # map pool
    pool = defaultdict(lambda: {"w": 0, "l": 0, "rw": 0, "rl": 0, "atkW": 0, "atkL": 0, "defW": 0, "defL": 0, "picked": 0, "banned": 0, "oppPicked": 0, "decider": 0})
    for g in tm["games"]:
        p = pool[g["map"]]
        p["w" if g["won"] else "l"] += 1
        p["rw"] += g["score"]
        p["rl"] += g["oscore"]
        for k in ("atkW", "atkL", "defW", "defL"):
            p[k] += g[k]
    # veto
    first_ban, second_ban, first_pick, all_bans, all_picks = Counter(), Counter(), Counter(), Counter(), Counter()
    vseries = 0
    veto_hist = []
    for v in tm["veto"]:
        steps = v["steps"]
        if not steps:
            continue
        vseries += 1
        mine = [s for s in steps if s["tid"] == tid]
        bans = [s["map"] for s in mine if s["a"] == "banned"]
        picks = [s["map"] for s in mine if s["a"] == "picked"]
        if bans:
            first_ban[bans[0]] += 1
            all_bans.update(bans)
            if len(bans) > 1:
                second_ban[bans[1]] += 1
        if picks:
            first_pick[picks[0]] += 1
            all_picks.update(picks)
        for b in bans:
            pool[b]["banned"] += 1
        for pk in picks:
            pool[pk]["picked"] += 1
        for s in steps:
            if s["a"] == "picked" and s["tid"] != tid:
                pool[s["map"]]["oppPicked"] += 1
            if s["a"] == "decider":
                pool[s["map"]]["decider"] += 1
        opp = [t for t in v["teams"] if t != tid]
        veto_hist.append({"sid": v["sid"], "date": v["date"], "event": v["event"], "opp": opp[0] if opp else None,
                          "steps": [{"a": s["a"], "us": s["tid"] == tid if s["tid"] else None, "map": s["map"]} for s in steps]})
    veto = {"series": vseries, "firstBan": dict(first_ban), "secondBan": dict(second_ban), "firstPick": dict(first_pick),
            "bans": dict(all_bans), "picks": dict(all_picks), "history": sorted(veto_hist, key=lambda x: x["date"], reverse=True)}

    # players
    players = []
    for pid, ps in tm["players"].items():
        if ps["rounds"] < 20:
            continue
        rds = ps["rounds"]
        ag = tm["player_agents"][pid]
        oh = tm["op"]["holders"].get(pid, {})
        abil_rows = []
        prr = tm["player_abil"][pid]["__rounds__"][0] or 1
        for key, val in tm["player_abil"][pid].items():
            if key == "__rounds__":
                continue
            abil_rows.append({"agent": key[0], "ability": key[1], "slot": key[2], "casts": val[0]})
        abil_rows.sort(key=lambda x: -x["casts"])
        players.append({
            "id": pid, "name": pnames[pid].most_common(1)[0][0], "rounds": rds,
            "agents": [{"agent": a, "rounds": n} for a, n in ag.most_common() if a],
            "k": int(ps["k"]), "d": int(ps["d"]), "kpr": rate(ps["k"], rds), "dpr": rate(ps["d"], rds), "adr": round(ps["dmg"] / rds, 1),
            "kd": rate(ps["k"], ps["d"]), "hs": rate(ps["hs"], ps["hits"]), "fk": int(ps["fk"]), "fd": int(ps["fd"]),
            "fkpr": rate(ps["fk"], rds), "fdpr": rate(ps["fd"], rds), "kast": rate(ps["kast"], rds), "mk": int(ps["mk"]), "mk3": int(ps["mk3"]),
            "clutch": int(ps["clutch"]), "clutchW": int(ps["clutch_w"]), "traded": rate(ps["traded"], ps["d"]),
            "utilPr": rate(ps["util"], rds), "ultPr": rate(ps["ult_c"], rds), "abilDmgPr": round(ps["admg"] / rds, 1), "abilKills": int(ps["akills"]),
            "atkRounds": int(ps["r_attacker"]), "defRounds": int(ps["r_defender"]),
            "op": {"rounds": int(oh.get("rounds", 0)), "rate": rate(oh.get("rounds", 0), rds), "kills": int(oh.get("kills", 0)),
                   "fk": int(oh.get("fk", 0)), "deaths": int(oh.get("deaths", 0)), "won": int(oh.get("won", 0)),
                   "atk": int(oh.get("r_attacker", 0)), "def": int(oh.get("r_defender", 0))},
            "abilities": abil_rows[:8],
        })
    players.sort(key=lambda p: -p["rounds"])
    players = players[:7]
    keep_ids = {p["id"] for p in players}

    # abilities (team)
    abilities = []
    for (ag, ab, slot), a in tm["abil"].items():
        if not ag or a["casts"] < 5:
            continue
        rr = tm["agent_rounds"][ag]
        ra = tm["agent_rounds_side"][(ag, "attacker")]
        rd = tm["agent_rounds_side"][(ag, "defender")]
        abilities.append({
            "agent": ag, "ability": ab, "slot": slot, "casts": a["casts"], "perRound": rate(a["casts"], rr),
            "atkPerRound": rate(a["atk"], ra), "defPerRound": rate(a["def"], rd), "time": a["time"],
            "postPlant": a["postPlant"], "preContact": a["preContact"], "dmg": a["dmg"], "kills": a["kills"],
            "usedRounds": a["winWhenUsed"][0], "usedWon": a["winWhenUsed"][1], "situ": dict(a["situ"]),
            "zones": dict(a["zones"].most_common(6)),
        })
    abilities.sort(key=lambda x: (-tm["agent_rounds"][x["agent"]], x["slot"] or "", -x["casts"]))

    # operator (team)
    op = tm["op"]
    op_holders = []
    for pid, oh in op["holders"].items():
        if oh["rounds"] < 3:
            continue
        op_holders.append({"id": pid, "name": pnames[pid].most_common(1)[0][0], **{k: int(v) for k, v in oh.items()}})
    op_holders.sort(key=lambda x: -x["rounds"])
    op_out = {
        "holders": op_holders, "byBuy": {k: v for k, v in op["byBuy"].items()}, "killsTime": op["kills_t"],
        "deathsToOp": op["deaths_to_op"], "enemyOpRounds": op["enemy_op_rounds"], "pickups": op["pickups"], "lost": op["lost"],
        "src": {k: op["src"][k] for k in "bkam"},
        "killZones": [{"side": s, "zone": z, "n": n} for (s, z), n in op["kills_zone"].most_common(14)],
        "byMapSide": [{"map": m, "side": s, "rounds": v[0], "op": v[1]} for (m, s), v in op["byMapSide"].items()],
    }
    spatial = {}
    for m, sp in tm["spatial"].items():
        spatial[m] = sp
    comps = {m: [{"agents": list(c), "n": n} for c, n in cnt.most_common(4)] for m, cnt in tm["comps"].items()}
    agent_pool = [{"agent": a, "maps": n} for a, n in tm["agent_maps"].most_common() if a]
    return {
        "team": meta, "metrics": metrics, "metricInfo": METRIC_INFO, "games": games, "rounds": R,
        "pool": dict(pool), "veto": veto, "players": players, "abilities": abilities, "operator": op_out,
        "spatial": spatial, "comps": comps, "agentPool": agent_pool, "orbs": tm["orbs"],
        "names": {pid: pnames[pid].most_common(1)[0][0] for pid in tm["players"]},
        "core": sorted(keep_ids),
        "castKeys": [list(k) for k, _ in sorted(tm["castkeys"].items(), key=lambda kv: kv[1])],
        "zones": [z for z, _ in sorted(tm["zones"].items(), key=lambda kv: kv[1])],
        "castLog": tm["castlog"],
    }


if __name__ == "__main__":
    main()
