"""Plain-language team patterns per map, for coaches and the Coach AI.

Reads what aggregate.py wrote (teams/, games/, maps/) and writes, for every team:
  patterns/{team_id}.json = {
    team: {id, name}, generatedFrom: {...},
    maps: {map: {games, rounds, findings: [Finding], tables: {...}}},
    overall: [Finding],
  }
  Finding = {id, map, side: "attacker"|"defender", kind, text, n, rate, lo, hi, base, against}

kind is one of: opening, first-kill-rotation, rotation, setup, utility, retake, post-plant, vs-opponent, economy, tempo.
`n` is the number of rounds behind the finding, `rate` the share of them it talks about, `lo` to `hi` the 90% range of
that share, and `base` what it is compared with, which `against` names: the team's own other rounds, or the other teams
of its circuit on the same map and side. A finding is written only when it passes clear(), the rule of the browser
engine (src/lib/playcall). Positions come from sparse event samples, so every finding about where players stand is an
estimate.
"""
from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from typing import NamedTuple

from common import load_json, mark_built, write_json
from config import GEN_DIR

SETUP_T = 15.0  # seconds after barrier drop for defender setups
DEFAULT_T = 20.0  # attacker default shape
ROTATE_AFTER = 12.0  # seconds after first contact to count rotations
EARLY_T = {"attacker": 22, "defender": 15}  # a first duel before this many seconds is an early one
MIN_N = 5  # rounds needed before a table row
FEW = 8  # fewer rounds than this on either side never make a finding (as in src/lib/playcall/math.ts)
Z90 = 1.645
EVEN = 1 / 5  # one player's even share of what a team of five does
VERSION = 2  # 2: every finding has a 90% range that leaves out its base (src/lib/patterns.ts refuses older files)
PCT = lambda x: f"{round(100 * x)}%"  # noqa: E731


# ----------------------------------------------------------------------------- geometry helpers
class Geo:
    def __init__(self, meta: dict | None):
        self.m = meta or {}
        self.sites = self.m.get("sites") or []
        self.callouts = self.m.get("callouts") or []

    def zone(self, uv) -> str | None:
        if not uv:
            return None
        u, v = uv
        if self.callouts:
            return min(self.callouts, key=lambda c: (c["u"] - u) ** 2 + (c["v"] - v) ** 2)["name"]
        if self.sites:
            s = min(self.sites, key=lambda s: (s["u"] - u) ** 2 + (s["v"] - v) ** 2)
            return f"{s['name']} Site"
        return None

    def region(self, uv) -> str | None:
        """A, B, C (the site and its approaches), Mid, or Spawn."""
        if not uv:
            return None
        return region_of_zone(self.zone(uv), uv, self)

    def site_xy(self, name):
        for s in self.sites:
            if s["name"] == name:
                return s["u"], s["v"]
        return None


def region_of_zone(zone: str | None, uv, geo: Geo | None = None) -> str | None:
    if not zone:
        return None
    m = re.match(r"^([ABC])\b", zone)
    if m:
        return m.group(1)
    z = zone.lower()
    if "spawn" in z:
        return "Spawn"
    if "mid" in z:
        return "Mid"
    if geo and uv and geo.sites:  # named spots without a site letter: nearest site if close, else Mid
        s = min(geo.sites, key=lambda s: math.hypot(s["u"] - uv[0], s["v"] - uv[1]))
        if math.hypot(s["u"] - uv[0], s["v"] - uv[1]) < 0.16:
            return s["name"]
    return "Mid"


def pos_at(f: list, t: float, died_at: float | None):
    """Linear position on a [t,u,v,...] track; None once the player is dead."""
    if not f:
        return None
    if died_at is not None and t > died_at:
        return None
    if t <= f[0]:
        return f[1], f[2]
    for i in range(3, len(f), 3):
        if f[i] >= t:
            t0, t1 = f[i - 3], f[i]
            a = (t - t0) / (t1 - t0) if t1 > t0 else 1
            return f[i - 2] + a * (f[i + 1] - f[i - 2]), f[i - 1] + a * (f[i + 2] - f[i - 1])
    return f[-2], f[-1]


# ----------------------------------------------------------------------------- finding helpers
OTHERS = "other teams on this map and side"


def interval(k: float, n: float) -> tuple[float, float]:
    """Wilson 90% range of a share, the same as interval() in src/lib/playcall/math.ts."""
    if not n:
        return 0.0, 1.0
    p, z2 = k / n, Z90 * Z90
    d = 1 + z2 / n
    c = p + z2 / 2 / n
    h = Z90 * math.sqrt(p * (1 - p) / n + z2 / 4 / n / n)
    return max(0.0, (c - h) / d), min(1.0, (c + h) / d)


def gap_clear(k1: float, n1: float, k2: float, n2: float) -> bool:
    """Whether the 90% range of the difference of two shares leaves out zero (Newcombe), as gap() in math.ts."""
    if min(n1, n2) < FEW:
        return False
    (l1, h1), (l2, h2), p, q = interval(k1, n1), interval(k2, n2), k1 / n1, k2 / n2
    return p - q > math.hypot(p - l1, h2 - q) or q - p > math.hypot(h1 - p, q - l2)


def clear(k: float, n: float, base: float | tuple[float, float]) -> bool:
    """The one rule for a finding: 8 rounds or more, at least 3 hits for "more than usual", and a 90% range that leaves
    out the base. A base counted from rounds, given as (k, n), has a range too, so the gap to it must be clear as well."""
    counted = isinstance(base, tuple)
    if n < FEW or (counted and not base[1]):
        return False
    b = base[0] / base[1] if counted else base
    if k / n > b and k < 3:
        return False
    lo, hi = interval(k, n)
    return (lo > b or hi < b) and (not counted or gap_clear(k, n, *base))


def yes_no(k: int, n: int) -> Counter:
    return Counter({True: k, False: n - k})


class League(NamedTuple):
    """A base: the share of `item` in a tally, over the other teams on the same map and side."""
    tally: str
    item: object


class Findings:
    """Candidate findings of one team on one map. settle() keeps the clear ones once every team has been counted."""

    def __init__(self, map_name: str):
        self.rows: list[dict] = []
        self.map = map_name
        self.tallies: dict[tuple, Counter] = defaultdict(Counter)

    def tally(self, side: str, name: str, c: Counter):
        """Counts that the other teams are compared with."""
        self.tallies[(self.map, side, name)].update(c)

    def add(self, kind, side, text, k, n, base, against, key, above=False):
        """base: a League tally, the (k, n) of the team's other rounds, or a fixed even share.
        above: the sentence only makes sense when the share is higher than the base."""
        if n < FEW:
            return
        self.rows.append({
            "id": f"{self.map}:{side}:{kind}:{key}", "map": self.map, "side": side, "kind": kind, "text": text,
            "n": n, "against": against, "_k": k, "_base": base, "_above": above,
        })


def settled(f: dict, others) -> dict | None:
    """A candidate with its range and base, or None when it is not clear."""
    k, n, base = f["_k"], f["n"], f["_base"]
    if isinstance(base, League):
        c = others((f["map"], f["side"], base.tally))
        base = (c[base.item], sum(c.values()))
    if not clear(k, n, base):
        return None
    b = base[0] / base[1] if isinstance(base, tuple) else base
    if f["_above"] and k / n < b:
        return None
    lo, hi = (round(x, 3) for x in interval(k, n))
    b = round(b, 3)
    if lo <= b <= hi:  # the written numbers must show it too, not only the unrounded ones
        return None
    return {key: v for key, v in f.items() if key[0] != "_"} | {"rate": round(k / n, 3), "lo": lo, "hi": hi, "base": b}


def score(f: dict) -> float:
    return -abs(f["rate"] - f["base"]) * math.sqrt(f["n"])


def settle(docs: list[dict]) -> None:
    """Keeps the clear findings of all teams of one circuit, clearest gap first, and drops the working counts."""
    tallies = [d.pop("_tallies", {}) for d in docs]
    total: dict[tuple, Counter] = defaultdict(Counter)
    for t in tallies:
        for key, c in t.items():
            total[key].update(c)
    for doc, own in zip(docs, tallies):
        def others(key, _own=own):
            c = Counter(total[key])
            c.subtract(_own.get(key, {}))
            return c

        kept = []
        for m in doc.get("maps", {}).values():
            m["findings"] = sorted(filter(None, (settled(f, others) for f in m["findings"])), key=score)
            kept += m["findings"]
        # overall: the clearest findings across maps, at most two of a kind
        doc["overall"], per_kind = [], Counter()
        for f in sorted(kept, key=score):
            if per_kind[f["kind"]] < 2 and len(doc["overall"]) < 12:
                doc["overall"].append(f)
                per_kind[f["kind"]] += 1


def share(c: Counter, key) -> float:
    tot = sum(c.values())
    return c[key] / tot if tot else 0.0


def top(c: Counter):
    return c.most_common(1)[0] if c else (None, 0)


def split_text(c: Counter, k=3) -> str:
    tot = sum(c.values())
    return ", ".join(f"{name} {PCT(n / tot)}" for name, n in c.most_common(k)) if tot else ""


def title(s: str | None) -> str:
    if not s:
        return "?"
    s = s.replace("_", " ").replace("-", " ")
    return s.title() if s.islower() or s.isupper() else s


# ----------------------------------------------------------------------------- per team
def analyze_team(tid: str, prof: dict, geos: dict, game_cache: dict, opp_round_index: dict) -> dict:
    name = prof["team"]["name"]
    names = prof.get("names", {})
    pname = lambda p: names.get(p, p)  # noqa: E731
    rounds = prof["rounds"]
    games_by_id = {g["gid"]: g for g in prof["games"]}
    cast_keys = prof.get("castKeys", [])
    zones = prof.get("zones", [])
    casts_by_ri = defaultdict(list)
    for row in prof.get("castLog", []):
        casts_by_ri[row[0]].append(row)

    by_map = defaultdict(list)
    for ri, r in enumerate(rounds):
        by_map[r["m"]].append(ri)

    out_maps = {}
    tallies = {}
    for m, ris in by_map.items():
        geo = geos.get(m, Geo(None))
        F = Findings(m)
        n_games = len({rounds[ri]["gid"] for ri in ris})
        if n_games < 2:
            continue
        # ---------------------------------------------------------------- per-round derived facts
        info = {}
        for ri in ris:
            r = rounds[ri]
            g = game_cache.get(r["gid"])
            if g is None:
                p = GEN_DIR / "games" / f"{r['gid']}.json"
                g = load_json(p) if p.exists() else {}
                game_cache[r["gid"]] = g
            rr = next((x for x in g.get("rounds", []) if x["rn"] == r["rn"]), None)
            if not rr:
                continue
            team_p = [p for p, pp in g["players"].items() if pp["team"] == tid]
            died = {}
            for k in rr["kills"]:
                died.setdefault(k[2], k[0])
            trk = rr.get("trk") or {}

            def regions_at(t, _trk=trk, _died=died, _team=team_p):
                res = {}
                for p in _team:
                    pos = pos_at(_trk.get(p, []), t, _died.get(p))
                    if pos:
                        res[p] = geo.region(pos)
                return res

            first = rr["kills"][0] if rr["kills"] else None
            contact_region = None
            if first:
                # where the first duel happened: midway between killer and victim
                a, b = first[4], first[5]
                mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] if a and b else (b or a)
                contact_region = geo.region(mid)
            info[ri] = {"rr": rr, "team": team_p, "died": died, "regions_at": regions_at, "first": first,
                        "contact": contact_region, "fkreg": region_of_zone(r.get("fkz"), None, geo)}

        tables = {}
        for side in ("attacker", "defender"):
            S = [ri for ri in ris if rounds[ri]["side"] == side and ri in info]
            if len(S) < MIN_N:
                continue
            all_side = [ri for ri, r in enumerate(rounds) if r["side"] == side]
            sl = "attack" if side == "attacker" else "defense"
            wr = sum(rounds[ri]["won"] for ri in S) / len(S)
            fkr = [ri for ri in S if rounds[ri]["fk"] is not None]
            fk_share = sum(rounds[ri]["fk"] for ri in fkr) / len(fkr) if fkr else 0
            fk_else = [rounds[ri]["fk"] for ri in all_side if rounds[ri]["m"] != m and rounds[ri]["fk"] is not None]
            tab = {"rounds": len(S), "winRate": round(wr, 3), "fkShare": round(fk_share, 3)}

            # ---------------- opening duels
            if fkr:
                F.add("opening", side, f"On {m.title()} {sl} they win the opening duel in {PCT(fk_share)} of rounds.",
                      sum(rounds[ri]["fk"] for ri in fkr), len(fkr), (sum(fk_else), len(fk_else)), f"their {sl} on other maps", key="share")
                won_z = Counter(rounds[ri]["fkz"] for ri in fkr if rounds[ri]["fk"] == 1 and rounds[ri]["fkz"])
                lost_z = Counter(rounds[ri]["fkz"] for ri in fkr if rounds[ri]["fk"] == 0 and rounds[ri]["fkz"])
                F.tally(side, "fkzone", won_z)
                F.tally(side, "fdzone", lost_z)
                z, c = top(won_z)
                if z:
                    F.add("opening", side, f"Their opening kills on {sl} happen most at {z} ({PCT(c / sum(won_z.values()))} of them; {split_text(won_z)}).",
                          c, sum(won_z.values()), League("fkzone", z), OTHERS, key="fkzone", above=True)
                z, c = top(lost_z)
                if z:
                    F.add("opening", side, f"When they lose the opening duel on {sl}, it is most often at {z} ({PCT(c / sum(lost_z.values()))}).",
                          c, sum(lost_z.values()), League("fdzone", z), OTHERS, key="fdzone", above=True)
                tab["fkZones"] = [{"zone": z, "won": won_z[z], "lost": lost_z[z]} for z, _ in (won_z + lost_z).most_common(8)]
                # who takes the duels
                duels, wins = Counter(), Counter()
                for ri in fkr:
                    for line in rounds[ri].get("ps") or []:
                        if line[3] or line[4]:
                            duels[line[0]] += 1
                            wins[line[0]] += line[3]
                p, c = top(duels)
                if p and c >= MIN_N:
                    sh = c / len(fkr)
                    F.add("opening", side, f"{pname(p)} takes {PCT(sh)} of their {sl} opening duels and wins {PCT(wins[p] / c)} of them.",
                          c, len(fkr), EVEN, "an even share of five players", key="opener", above=True)
                tab["openers"] = [{"player": pname(p), "duels": c, "won": wins[p]} for p, c in duels.most_common(5)]
                # conversion
                fkw = [rounds[ri]["won"] for ri in fkr if rounds[ri]["fk"] == 1]
                fdw = [rounds[ri]["won"] for ri in fkr if rounds[ri]["fk"] == 0]
                F.tally(side, "recover", yes_no(sum(fdw), len(fdw)))
                F.tally(side, "convert", yes_no(sum(fkw), len(fkw)))
                if fdw:
                    F.add("opening", side, f"After losing the opening duel on {sl} they win {PCT(sum(fdw) / len(fdw))} of rounds.",
                          sum(fdw), len(fdw), League("recover", True), OTHERS, key="recover")
                if fkw:
                    F.add("opening", side, f"After getting the first kill on {sl} they win {PCT(sum(fkw) / len(fkw))} of rounds.",
                          sum(fkw), len(fkw), League("convert", True), OTHERS, key="convert")
                fkt = sorted(rounds[ri]["fkt"] for ri in fkr if rounds[ri]["fkt"] is not None)
                if fkt:
                    med = fkt[len(fkt) // 2]
                    limit = EARLY_T[side]
                    early = sum(t < limit for t in fkt)
                    F.tally(side, "early", yes_no(early, len(fkt)))
                    tab["firstContact"] = med
                    if side == "defender":
                        ez = Counter(rounds[ri]["fkz"] for ri in fkr if (rounds[ri]["fkt"] or 99) < limit and rounds[ri]["fkz"])
                        F.add("tempo", side, f"They play aggressive on {sl}: {PCT(early / len(fkt))} of first duels happen in the first {limit} s"
                              + (f", mostly at {top(ez)[0]}." if ez else "."), early, len(fkt), League("early", True), OTHERS, key="early", above=True)
                    else:
                        F.add("tempo", side, f"First contact on attack comes before {limit} s in {PCT(early / len(fkt))} of rounds (median {round(med)} s).",
                              early, len(fkt), League("early", True), OTHERS, key="contact")

            if side == "attacker":
                plants = Counter(rounds[ri]["plant"] for ri in S if rounds[ri]["plant"])
                n_pl = sum(plants.values())
                pr = n_pl / len(S)
                tab["plants"] = dict(plants)
                tab["plantRate"] = round(pr, 3)
                F.tally(side, "plants", plants)
                for site in sorted(plants):
                    Sp = [ri for ri in S if rounds[ri]["plant"] == site]
                    w = sum(rounds[ri]["won"] for ri in Sp)
                    F.tally(side, f"pp{site}", yes_no(w, len(Sp)))
                    F.add("post-plant", side, f"Once they plant {site} they win {PCT(w / len(Sp))} of those rounds.",
                          w, len(Sp), League(f"pp{site}", True), OTHERS, key=f"pp{site}")
                if n_pl >= MIN_N:
                    s0, c0 = top(plants)
                    F.add("post-plant", side, f"When they plant, it is {s0} {PCT(c0 / n_pl)} of the time; site split {split_text(plants)} (plant rate {PCT(pr)}).",
                          c0, n_pl, League("plants", s0), OTHERS, key="split")
                    pts = sorted(rounds[ri]["pt"] for ri in S if rounds[ri]["pt"] is not None)
                    if pts:
                        tab["plantTime"] = pts[len(pts) // 2]
                # pistol
                pis = [ri for ri in S if rounds[ri]["buy"] == "pistol"]
                pp = Counter(rounds[ri]["plant"] for ri in pis if rounds[ri]["plant"])
                if sum(pp.values()) >= 3:
                    s0, c0 = top(pp)
                    F.add("economy", side, f"On the attack pistol round they went {s0} {c0} of {sum(pp.values())} times they planted.",
                          c0, sum(pp.values()), (plants[s0] - c0, n_pl - sum(pp.values())), "their other attack rounds", key="pistol")

                # ---------------- first kill -> where they end up (rotation off the opener)
                rot_rows = []
                for outcome, label in ((1, "win"), (0, "lose")):
                    groups = defaultdict(list)
                    for ri in S:
                        r = rounds[ri]
                        if r["fk"] == outcome and info[ri]["contact"] in ("A", "B", "C", "Mid"):
                            groups[info[ri]["contact"]].append(ri)
                    for reg, G in groups.items():
                        if len(G) < MIN_N:
                            continue
                        pl = Counter(rounds[ri]["plant"] for ri in G if rounds[ri]["plant"])
                        prr = sum(pl.values()) / len(G)
                        w = sum(rounds[ri]["won"] for ri in G) / len(G)
                        rot_rows.append({"opening": label, "where": reg, "n": len(G), "plantRate": round(prr, 3), "plants": dict(pl), "winRate": round(w, 3)})
                        if not pl:
                            continue
                        s0, c0 = top(pl)
                        sh = c0 / sum(pl.values())
                        where = "in Mid" if reg == "Mid" else f"on the {reg} side"
                        if reg in ("A", "B", "C") and s0 != reg and sh >= 0.5:
                            txt = (f"When they {label} the opening duel {where}, they rotate off it and plant {s0} {PCT(sh)} of the time"
                                   f" (plant rate {PCT(prr)}).")
                        elif reg in ("A", "B", "C") and s0 == reg:
                            txt = (f"When they {label} the opening duel {where}, they stay and plant {reg} {PCT(sh)} of the time"
                                   f" (plant rate {PCT(prr)}, round win {PCT(w)}).")
                        else:
                            txt = f"When they {label} the opening duel {where}, they plant {split_text(pl, 2)} (plant rate {PCT(prr)})."
                        F.add("first-kill-rotation", side, txt, c0, sum(pl.values()), (plants[s0] - c0, n_pl - sum(pl.values())),
                              f"{s0} in their other plants", key=f"{label}{reg}")
                tab["afterOpening"] = rot_rows

                # ---------------- default shape at 20 s and lurkers
                shapes = Counter()
                lurk = Counter()
                seen = Counter()  # player -> rounds in which we know where they stood
                stacked = {}  # round -> 4+ players on one site
                for ri in S:
                    reg = info[ri]["regions_at"](DEFAULT_T)
                    if len(reg) < 4:
                        continue
                    c = Counter(x for x in reg.values() if x in ("A", "B", "C", "Mid"))
                    main, mc = top(c)
                    seen.update(reg.keys())
                    stacked[ri] = mc >= 4
                    if mc >= 4:
                        shapes[f"stack {main}"] += 1
                    else:
                        shapes["spread"] += 1
                    if mc >= 3:
                        for p, x in reg.items():
                            if x in ("A", "B", "C") and x != main:
                                lurk[p] += 1
                n_sh = sum(shapes.values())
                tab["defaultShapes"] = dict(shapes)
                st = n_sh - shapes["spread"]
                F.tally(side, "stack", yes_no(st, n_sh))
                F.tally(side, "lurk", yes_no(sum(lurk.values()), sum(seen.values())))
                if n_sh >= MIN_N:
                    F.add("rotation", side, f"By {int(DEFAULT_T)} s into attack rounds they have 4+ players on one site in {PCT(st / n_sh)} of rounds"
                          + (f" ({split_text(Counter({k: v for k, v in shapes.items() if k != 'spread'}), 3)})." if st else "; they default spread out."),
                          st, n_sh, League("stack", True), OTHERS, key="stack")
                    for p, c in lurk.most_common(2):
                        if c / seen[p] >= 0.25:
                            F.add("rotation", side, f"{pname(p)} often plays away from the team on attack (alone on another site at {int(DEFAULT_T)} s in {PCT(c / seen[p])} of rounds): watch for the lurk.",
                                  c, seen[p], League("lurk", True), f"the average player of {OTHERS}", key=f"lurk{p}", above=True)
                    eco = [x for ri, x in stacked.items() if rounds[ri]["buy"] in ("eco", "half")]
                    if eco:
                        F.add("economy", side, f"On eco and half-buy attack rounds they stack one site {PCT(sum(eco) / len(eco))} of the time.",
                              sum(eco), len(eco), (st - sum(eco), n_sh - len(eco)), "their other buys", key="ecostack")

                # ---------------- reactions: next attack round after a lost or won hit
                by_game = defaultdict(list)
                for ri in S:
                    by_game[rounds[ri]["gid"]].append(ri)
                after_fail_same, after_fail = 0, 0
                after_win_same, after_win = 0, 0
                for G in by_game.values():
                    G.sort(key=lambda ri: rounds[ri]["rn"])
                    for a, b in zip(G, G[1:]):
                        ra, rb = rounds[a], rounds[b]
                        if rb["rn"] != ra["rn"] + 1 or not ra["plant"] or not rb["plant"]:
                            continue
                        if ra["won"]:
                            after_win += 1
                            after_win_same += ra["plant"] == rb["plant"]
                        else:
                            after_fail += 1
                            after_fail_same += ra["plant"] == rb["plant"]
                if after_fail >= MIN_N:
                    sw = 1 - after_fail_same / after_fail
                    F.add("vs-opponent", side, f"After a failed hit (planted and lost) they switch to a different site next round {PCT(sw)} of the time"
                          + (f"; after a successful hit they go back to the same site {PCT(after_win_same / after_win)}." if after_win >= MIN_N else "."),
                          after_fail - after_fail_same, after_fail, (after_win - after_win_same, after_win), "after a successful hit", key="switch")
                tab["afterHit"] = {"failed": after_fail, "failedSameSite": after_fail_same, "won": after_win, "wonSameSite": after_win_same}
                # against an enemy Operator
                full = [ri for ri in S if rounds[ri]["buy"] == "full"]
                vs_op = [ri for ri in full if rounds[ri]["oop"]]
                no_op = [ri for ri in full if not rounds[ri]["oop"]]
                if len(vs_op) >= MIN_N and len(no_op) >= MIN_N:
                    fa = [ri for ri in vs_op if rounds[ri]["fk"] is not None]
                    fb = [ri for ri in no_op if rounds[ri]["fk"] is not None]
                    a1 = sum(rounds[ri]["fk"] for ri in fa)
                    b1 = sum(rounds[ri]["fk"] for ri in fb)
                    pa = Counter(rounds[ri]["plant"] for ri in vs_op if rounds[ri]["plant"])
                    pb = Counter(rounds[ri]["plant"] for ri in no_op if rounds[ri]["plant"])
                    s0, c0 = top(pa)
                    without = "their full buys without an enemy Operator"
                    F.add("vs-opponent", side, f"Against a defending Operator they win the opening duel {PCT(a1 / max(len(fa), 1))} of the time (vs {PCT(b1 / max(len(fb), 1))} without one).",
                          a1, len(fa), (b1, len(fb)), without, key="vsop")
                    F.add("vs-opponent", side, f"Against a defending Operator they plant {s0} {PCT(share(pa, s0))} of the time they plant (usually {PCT(share(pb, s0))}).",
                          c0, sum(pa.values()), (pb[s0], sum(pb.values())), without, key="vsopsite")

            else:  # defender
                # ---------------- setups at 15 s
                forms = Counter()
                anchor = defaultdict(Counter)
                site_count = defaultdict(list)
                for ri in S:
                    reg = info[ri]["regions_at"](SETUP_T)
                    if len(reg) < 4:
                        continue
                    c = Counter(x for x in reg.values() if x in ("A", "B", "C", "Mid"))
                    forms[" · ".join(f"{k}{c[k]}" for k in ("A", "Mid", "B", "C") if c[k])] += 1
                    for p, x in reg.items():
                        anchor[p][x] += 1
                    for s in ("A", "B", "C"):
                        if geo.site_xy(s):
                            site_count[s].append((ri, c[s]))
                n_f = sum(forms.values())
                F.tally(side, "form", forms)
                for c in anchor.values():
                    F.tally(side, "anchor", c)
                tab["setups"] = [{"setup": k, "n": v} for k, v in forms.most_common(6)]
                if n_f >= MIN_N:
                    f0, c0 = top(forms)
                    F.add("setup", side, f"Most common defense setup at {int(SETUP_T)} s: {f0} ({PCT(c0 / n_f)} of rounds). Next: {', '.join(k for k, _ in forms.most_common(3)[1:]) or 'none'}.",
                          c0, n_f, League("form", f0), OTHERS, key="form", above=True)
                    anchors = []
                    for p, c in anchor.items():
                        tot = sum(c.values())
                        x, cx = top(c)
                        anchors.append({"player": pname(p), "region": x, "share": round(cx / tot, 3), "n": tot})
                        if tot >= MIN_N and cx / tot >= 0.6 and x in ("A", "B", "C", "Mid"):
                            F.add("setup", side, f"{pname(p)} plays {x if x == 'Mid' else x + ' site'} on defense in {PCT(cx / tot)} of rounds.",
                                  cx, tot, League("anchor", x), f"the average player of {OTHERS}", key=f"anchor{p}", above=True)
                    tab["anchors"] = sorted(anchors, key=lambda a: -a["n"])
                    for s, rows in site_count.items():
                        avg = sum(c for _, c in rows) / len(rows)
                        tab.setdefault("avgOnSite", {})[s] = round(avg, 2)
                # ---------------- rotations after first contact
                rot_rows = []
                for reg in ("A", "B", "C"):
                    G = [ri for ri in S if info[ri]["contact"] == reg and info[ri]["first"]]
                    adds, full_rot = [], 0
                    for ri in G:
                        t0 = info[ri]["first"][0]
                        before = info[ri]["regions_at"](max(t0 - 1, 0))
                        after = info[ri]["regions_at"](t0 + ROTATE_AFTER)
                        # rotators: alive defenders who were elsewhere before contact and are on that site after
                        adds.append(sum(1 for p, x in after.items() if x == reg and before.get(p) not in (reg, None)))
                        full_rot += sum(x == reg for x in after.values()) >= 3
                    F.tally(side, f"rot{reg}", yes_no(full_rot, len(G)))
                    if len(G) < MIN_N:
                        continue
                    avg = sum(adds) / len(adds)
                    fr = full_rot / len(G)
                    rot_rows.append({"where": reg, "n": len(G), "avgAdded": round(avg, 2), "threePlus": round(fr, 3)})
                    F.add("rotation", side, f"When first contact is on {reg}, 3+ defenders are on {reg} {int(ROTATE_AFTER)} s later in {PCT(fr)} of those rounds"
                          f" (on average {avg:.1f} rotate there).", full_rot, len(G), League(f"rot{reg}", True), OTHERS, key=f"rot{reg}")
                tab["rotations"] = rot_rows
                # ---------------- retakes
                ret = Counter()
                retw = Counter()
                for ri in S:
                    p = rounds[ri]["plant"]
                    if p:
                        ret[p] += 1
                        retw[p] += rounds[ri]["won"]
                tab["retakes"] = {s: {"n": ret[s], "won": retw[s]} for s in ret}
                n_ret = sum(ret.values())
                F.tally(side, "retake", yes_no(sum(retw.values()), n_ret))
                F.tally(side, "hit", ret)
                if n_ret >= MIN_N:
                    w = sum(retw.values()) / n_ret
                    parts = ", ".join(f"{s} {PCT(retw[s] / ret[s])} ({ret[s]})" for s in sorted(ret) if ret[s] >= 3)
                    F.add("retake", side, f"They win {PCT(w)} of rounds after the spike is planted against them; by site: {parts}.",
                          sum(retw.values()), n_ret, League("retake", True), OTHERS, key="retake")
                    s0, c0 = top(ret)
                    F.add("retake", side, f"Opponents plant {s0} against them most often ({PCT(c0 / n_ret)} of plants), and they win {PCT(retw[s0] / c0)} of those rounds.",
                          c0, n_ret, League("hit", s0), OTHERS, key="hit")
                # ---------------- reaction: stack the site they were just hit on
                by_game = defaultdict(list)
                for ri in S:
                    by_game[rounds[ri]["gid"]].append(ri)
                sc = {s: dict(rows) for s, rows in site_count.items()}
                react = []
                for G in by_game.values():
                    G.sort(key=lambda ri: rounds[ri]["rn"])
                    for a, b in zip(G, G[1:]):
                        ra, rb = rounds[a], rounds[b]
                        s = ra["plant"]
                        if rb["rn"] != ra["rn"] + 1 or not s or s not in sc or b not in sc[s]:
                            continue
                        react.append((s, b))
                # compared with the same sites in the rounds that did not follow a hit there, each site weighted as often as it was hit
                usual = {}
                for s in {s for s, _ in react}:
                    after = {b for x, b in react if x == s}
                    usual[s] = [c >= 2 for ri, c in sc[s].items() if ri not in after]
                react = [(s, b) for s, b in react if usual[s]]
                if react:
                    k = sum(sc[s][b] >= 2 for s, b in react)
                    w = {s: c / len(react) for s, c in Counter(s for s, _ in react).items()}
                    q = sum(w[s] * sum(usual[s]) / len(usual[s]) for s in w)
                    n_q = 1 / sum(w[s] ** 2 / len(usual[s]) for s in w)  # how many rounds a plain share this certain would have
                    F.add("vs-opponent", side, f"After a site is hit (spike planted there), they have 2+ defenders on it at {int(SETUP_T)} s of the next round"
                          f" {PCT(k / len(react))} of the time (vs {PCT(q)} usually).", k, len(react), (q * n_q, n_q), "the same sites in their other rounds", key="stackback")
                # their own Operator
                opr = [ri for ri in S if rounds[ri]["op"]]
                if len(opr) >= MIN_N:
                    won = sum(rounds[ri]["won"] for ri in opr)
                    nop = [ri for ri in S if not rounds[ri]["op"] and rounds[ri]["buy"] == "full"]
                    F.add("setup", side, f"They have an Operator in {PCT(len(opr) / len(S))} of defense rounds and win {PCT(won / len(opr))} of them.",
                          won, len(opr), (sum(rounds[ri]["won"] for ri in nop), len(nop)), "their full buys without it", key="op")

            # ---------------- utility on this map and side
            nS = len(S)
            used = defaultdict(set)
            pre = defaultdict(set)
            zone_c = defaultdict(Counter)
            ult_phase = defaultdict(Counter)
            for ri in S:
                for row in casts_by_ri.get(ri, []):
                    ck = row[2]
                    used[ck].add(ri)
                    if row[4] & 1:
                        pre[ck].add(ri)
                    if row[5] >= 0 and row[5] < len(zones):
                        zone_c[ck][zones[row[5]]] += 1
                    if ck < len(cast_keys) and cast_keys[ck][2] == "ULTIMATE":
                        ph = "after the plant" if row[4] & 2 else "before first contact" if row[4] & 1 else "mid-round"
                        ult_phase[ck][ph] += 1
            util_rows = []
            lifts = []
            for ck, rset in used.items():
                if ck >= len(cast_keys):
                    continue
                ag, ab, slot = cast_keys[ck]
                rate = len(rset) / nS
                notused = [ri for ri in S if ri not in rset]
                won = sum(rounds[ri]["won"] for ri in rset)
                won_not = sum(rounds[ri]["won"] for ri in notused)
                w_used = won / len(rset)
                w_not = won_not / len(notused) if len(notused) >= 10 else None
                if w_not is not None and slot != "ULTIMATE" and clear(won, len(rset), (won_not, len(notused))):
                    lifts.append((abs(w_used - w_not), ag, ab, won, len(rset), won_not, len(notused)))
                z, _ = top(zone_c[ck])
                util_rows.append({"agent": ag, "ability": ab, "slot": slot, "rounds": len(rset), "rate": round(rate, 3),
                                  "early": round(len(pre[ck]) / nS, 3), "winUsed": round(w_used, 3),
                                  "winNot": None if w_not is None else round(w_not, 3), "zone": z})
            util_rows.sort(key=lambda x: -x["early"])
            tab["utility"] = util_rows[:12]
            if lifts:
                _, ag, ab, won, n_used, won_not, n_not = max(lifts)
                F.add("utility", side, f"On {sl} they win {PCT(won / n_used)} of rounds when {title(ag)}'s {title(ab)} is used vs {PCT(won_not / n_not)} when it is not.",
                      won, n_used, (won_not, n_not), "their rounds without it", key=f"lift{ab}")
            for ck, ph in ult_phase.items():
                tot = sum(ph.values())
                p0, c0 = top(ph)
                ag, ab, _ = cast_keys[ck]
                F.tally(side, f"ult {ag} {ab}", ph)
                if c0 / tot >= 0.55:
                    F.add("utility", side, f"{title(ag)}'s ultimate ({title(ab)}) on {sl} is used {p0} {PCT(c0 / tot)} of the time.",
                          c0, tot, League(f"ult {ag} {ab}", p0), OTHERS, key=f"ult{ck}", above=True)
            tables[side] = tab

        # ---------------------------------------------------------------- opponents faced on this map
        opp = Counter()
        for gid in {rounds[ri]["gid"] for ri in ris}:
            g = games_by_id.get(gid)
            if g:
                opp[(g["opp"], g["won"])] += 1
        tables["opponents"] = [{"opp": o, "won": w, "n": n} for (o, w), n in opp.most_common()]
        tallies.update(F.tallies)
        out_maps[m] = {"games": n_games, "rounds": len(ris), "findings": F.rows, "tables": tables}

    # the findings are candidates until settle() has seen every team; it also fills "overall"
    return {
        "team": {"id": tid, "name": name}, "version": VERSION,
        "notes": "Positions come from sparse event samples and are estimates. rate is a share of the n rounds, lo to hi its 90% range, "
                 "base the share it is compared with (named by against). Findings whose range includes the base are left out.",
        "maps": out_maps, "overall": [], "_tallies": tallies,
    }


def main():
    geos = {}
    for p in (GEN_DIR / "maps").glob("*.json"):
        geos[p.stem] = Geo(load_json(p))
    idx = load_json(GEN_DIR / "index.json")
    game_cache: dict = {}
    circuits: dict[str | None, dict[str, dict]] = defaultdict(dict)  # circuit -> team -> its patterns
    for t in idx["teams"]:
        p = GEN_DIR / "teams" / f"{t['id']}.json"
        if not p.exists():
            continue
        prof = load_json(p)
        circuits[t.get("circuit")][t["id"]] = analyze_team(t["id"], prof, geos, game_cache, {})
        if len(game_cache) > 400:
            game_cache.clear()
    for docs in circuits.values():
        settle(list(docs.values()))
        for tid, doc in docs.items():
            write_json(f"patterns/{tid}.json", doc)
    mark_built()
    print("patterns", sum(map(len, circuits.values())), "teams")


if __name__ == "__main__":
    main()
