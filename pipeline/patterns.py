"""Plain-language team patterns per map, for coaches and the Coach AI.

Reads what aggregate.py wrote (teams/, games/, maps/) and writes, for every team:
  patterns/{team_id}.json = {
    team: {id, name}, generatedFrom: {...},
    maps: {map: {games, rounds, findings: [Finding], tables: {...}}},
    overall: [Finding],
  }
  Finding = {id, map, side: "attacker"|"defender"|null, kind, text, n, rate?, base?, strength}

kind is one of: opening, first-kill-rotation, rotation, setup, utility, retake, post-plant, vs-opponent, economy, tempo, map-pool.
`n` is the number of rounds behind the finding, `rate` the share it talks about and `base` what it is compared with
(usually the same team's own average on that map). Positions come from sparse event samples, so every finding
about where players stand is an estimate.
"""
from __future__ import annotations

import math
import re
from collections import Counter, defaultdict

from common import load_json, mark_built, write_json
from config import GEN_DIR

SETUP_T = 15.0  # seconds after barrier drop for defender setups
DEFAULT_T = 20.0  # attacker default shape
ROTATE_AFTER = 12.0  # seconds after first contact to count rotations
MIN_N = 5  # rounds needed before we state anything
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
def strength(n: int, effect: float) -> str:
    if n >= 15 and effect >= 0.15:
        return "strong"
    if n >= 8 and effect >= 0.1:
        return "moderate"
    return "weak"


class Findings:
    def __init__(self, team_name: str, map_name: str):
        self.rows: list[dict] = []
        self.team = team_name
        self.map = map_name

    def add(self, kind, side, text, n, rate=None, base=None, effect=None, key=""):
        if n < MIN_N:
            return
        if effect is None:
            effect = abs((rate or 0) - (base or 0)) if base is not None else (rate or 0) - 0.4
        self.rows.append({
            "id": f"{self.map}:{side or 'both'}:{kind}:{key or len(self.rows)}", "map": self.map, "side": side, "kind": kind,
            "text": text, "n": n, "rate": None if rate is None else round(rate, 3), "base": None if base is None else round(base, 3),
            "strength": strength(n, max(effect, 0)), "_score": max(effect, 0) * math.sqrt(n),
        })

    def sorted(self):
        out = sorted(self.rows, key=lambda r: -r["_score"])
        return out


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
    all_findings = []
    for m, ris in by_map.items():
        geo = geos.get(m, Geo(None))
        F = Findings(name, m)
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
            fk_base_rows = [r for r in all_side if rounds[r]["fk"] is not None]
            fk_base = sum(rounds[r]["fk"] for r in fk_base_rows) / len(fk_base_rows) if fk_base_rows else 0
            tab = {"rounds": len(S), "winRate": round(wr, 3), "fkShare": round(fk_share, 3)}

            # ---------------- opening duels
            if fkr:
                diff = fk_share - fk_base
                word = "win" if fk_share >= 0.5 else "lose"
                F.add("opening", side, f"On {m.title()} {sl} they {word} the opening duel in {PCT(fk_share)} of rounds"
                      + (f" ({'more' if diff > 0 else 'less'} than their {PCT(fk_base)} on {sl} across all maps)." if abs(diff) >= 0.05 else "."),
                      len(fkr), fk_share, fk_base, key="share")
                won_z = Counter(rounds[ri]["fkz"] for ri in fkr if rounds[ri]["fk"] == 1 and rounds[ri]["fkz"])
                lost_z = Counter(rounds[ri]["fkz"] for ri in fkr if rounds[ri]["fk"] == 0 and rounds[ri]["fkz"])
                z, c = top(won_z)
                if z:
                    F.add("opening", side, f"Their opening kills on {sl} happen most at {z} ({PCT(c / sum(won_z.values()))} of them; {split_text(won_z)}).",
                          sum(won_z.values()), c / sum(won_z.values()), None, effect=c / sum(won_z.values()) - 0.2, key="fkzone")
                z, c = top(lost_z)
                if z:
                    F.add("opening", side, f"When they lose the opening duel on {sl}, it is usually at {z} ({PCT(c / sum(lost_z.values()))}).",
                          sum(lost_z.values()), c / sum(lost_z.values()), None, effect=c / sum(lost_z.values()) - 0.2, key="fdzone")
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
                          len(fkr), sh, 0.2, key="opener")
                tab["openers"] = [{"player": pname(p), "duels": c, "won": wins[p]} for p, c in duels.most_common(5)]
                # conversion
                fkw = [rounds[ri]["won"] for ri in fkr if rounds[ri]["fk"] == 1]
                fdw = [rounds[ri]["won"] for ri in fkr if rounds[ri]["fk"] == 0]
                if len(fdw) >= MIN_N:
                    rec = sum(fdw) / len(fdw)
                    if rec >= 0.35 or rec <= 0.15:
                        F.add("opening", side, f"After losing the opening duel on {sl} they still win {PCT(rec)} of rounds"
                              + (" — they do not fold after the first death." if rec >= 0.35 else " — punish them hard when you get the first kill."),
                              len(fdw), rec, 0.25, key="recover")
                if len(fkw) >= MIN_N:
                    conv = sum(fkw) / len(fkw)
                    if conv <= 0.62:
                        F.add("opening", side, f"Even after getting the first kill on {sl} they only win {PCT(conv)} of rounds; the round is not over after their opener.",
                              len(fkw), conv, 0.72, key="convert")
                fkt = sorted(rounds[ri]["fkt"] for ri in fkr if rounds[ri]["fkt"] is not None)
                if fkt:
                    med = fkt[len(fkt) // 2]
                    early = sum(t < 15 for t in fkt) / len(fkt)
                    tab["firstContact"] = med
                    if side == "defender" and early >= 0.3:
                        ez = Counter(rounds[ri]["fkz"] for ri in fkr if (rounds[ri]["fkt"] or 99) < 15 and rounds[ri]["fkz"])
                        F.add("tempo", side, f"They play aggressive on {sl}: {PCT(early)} of first duels happen in the first 15 s"
                              + (f", mostly at {top(ez)[0]}." if ez else "."), len(fkt), early, 0.2, key="early")
                    elif side == "attacker":
                        F.add("tempo", side, f"First contact on attack comes at a median {round(med)} s"
                              + (" — a fast, early-pressure team." if med < 22 else " — a slow, default-heavy team." if med > 35 else "."),
                              len(fkt), None, None, effect=0.15 if (med < 22 or med > 35) else 0.0, key="contact")

            if side == "attacker":
                plants = Counter(rounds[ri]["plant"] for ri in S if rounds[ri]["plant"])
                n_pl = sum(plants.values())
                pr = n_pl / len(S)
                tab["plants"] = dict(plants)
                tab["plantRate"] = round(pr, 3)
                if n_pl >= MIN_N:
                    s0, c0 = top(plants)
                    F.add("post-plant", side, f"They plant in {PCT(pr)} of attack rounds; site split {split_text(plants)}.",
                          len(S), c0 / n_pl, 1 / max(len(plants), 2), key="split")
                    for site in sorted(plants):
                        Sp = [ri for ri in S if rounds[ri]["plant"] == site]
                        if len(Sp) >= MIN_N:
                            w = sum(rounds[ri]["won"] for ri in Sp) / len(Sp)
                            F.add("post-plant", side, f"Once they plant {site} they win {PCT(w)} of those rounds.", len(Sp), w, 0.65, key=f"pp{site}")
                    pts = sorted(rounds[ri]["pt"] for ri in S if rounds[ri]["pt"] is not None)
                    if pts:
                        tab["plantTime"] = pts[len(pts) // 2]
                # pistol
                pis = [ri for ri in S if rounds[ri]["buy"] == "pistol"]
                pp = Counter(rounds[ri]["plant"] for ri in pis if rounds[ri]["plant"])
                if sum(pp.values()) >= 3:
                    s0, c0 = top(pp)
                    F.add("economy", side, f"On the attack pistol round they went {s0} {c0} of {sum(pp.values())} times they planted.",
                          len(pis) + 2, c0 / sum(pp.values()), 0.5, key="pistol")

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
                        F.add("first-kill-rotation", side, txt, len(G), sh, share(plants, s0) if n_pl else None,
                              effect=max(abs(sh - share(plants, s0)), abs(prr - pr)) if n_pl else 0.1, key=f"{label}{reg}")
                tab["afterOpening"] = rot_rows

                # ---------------- default shape at 20 s and lurkers
                shapes = Counter()
                lurk = Counter()
                stacks = []
                for ri in S:
                    reg = info[ri]["regions_at"](DEFAULT_T)
                    if len(reg) < 4:
                        continue
                    c = Counter(x for x in reg.values() if x in ("A", "B", "C", "Mid"))
                    main, mc = top(c)
                    if mc >= 4:
                        shapes[f"stack {main}"] += 1
                        stacks.append(ri)
                    else:
                        shapes["spread"] += 1
                    if mc >= 3:
                        for p, x in reg.items():
                            if x in ("A", "B", "C") and x != main:
                                lurk[p] += 1
                n_sh = sum(shapes.values())
                tab["defaultShapes"] = dict(shapes)
                if n_sh >= MIN_N:
                    st = n_sh - shapes["spread"]
                    F.add("rotation", side, f"By {int(DEFAULT_T)} s into attack rounds they have 4+ players on one site in {PCT(st / n_sh)} of rounds"
                          + (f" ({split_text(Counter({k: v for k, v in shapes.items() if k != 'spread'}), 3)})." if st else "; they default spread out."),
                          n_sh, st / n_sh, 0.3, key="stack")
                    for p, c in lurk.most_common(2):
                        if c / n_sh >= 0.25:
                            F.add("rotation", side, f"{pname(p)} often plays away from the team on attack (alone on another site at {int(DEFAULT_T)} s in {PCT(c / n_sh)} of rounds): watch for the lurk.",
                                  n_sh, c / n_sh, 0.1, key=f"lurk{p}")
                    eco = [ri for ri in S if rounds[ri]["buy"] in ("eco", "half") and ri in info]
                    eco_st = [ri for ri in stacks if rounds[ri]["buy"] in ("eco", "half")]
                    if len(eco) >= MIN_N:
                        F.add("economy", side, f"On eco and half-buy attack rounds they stack one site {PCT(len(eco_st) / len(eco))} of the time (overall {PCT(st / n_sh)}).",
                              len(eco), len(eco_st) / len(eco), st / n_sh, key="ecostack")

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
                          after_fail, sw, 1 - (after_win_same / after_win if after_win else 0.5), key="switch")
                tab["afterHit"] = {"failed": after_fail, "failedSameSite": after_fail_same, "won": after_win, "wonSameSite": after_win_same}
                # against an enemy Operator
                full = [ri for ri in S if rounds[ri]["buy"] == "full"]
                vs_op = [ri for ri in full if rounds[ri]["oop"]]
                no_op = [ri for ri in full if not rounds[ri]["oop"]]
                if len(vs_op) >= MIN_N and len(no_op) >= MIN_N:
                    fa = [ri for ri in vs_op if rounds[ri]["fk"] is not None]
                    fb = [ri for ri in no_op if rounds[ri]["fk"] is not None]
                    a1 = sum(rounds[ri]["fk"] for ri in fa) / max(len(fa), 1)
                    b1 = sum(rounds[ri]["fk"] for ri in fb) / max(len(fb), 1)
                    pa = Counter(rounds[ri]["plant"] for ri in vs_op if rounds[ri]["plant"])
                    pb = Counter(rounds[ri]["plant"] for ri in no_op if rounds[ri]["plant"])
                    s0, _ = top(pa)
                    txt = f"Against a defending Operator they win the opening duel {PCT(a1)} of the time (vs {PCT(b1)} without one)"
                    if s0 and sum(pa.values()) >= 4:
                        txt += f" and plant {s0} {PCT(share(pa, s0))} of the time (usually {PCT(share(pb, s0))})"
                    F.add("vs-opponent", side, txt + ".", len(vs_op), a1, b1,
                          effect=max(abs(a1 - b1), abs(share(pa, s0) - share(pb, s0)) if s0 else 0), key="vsop")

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
                tab["setups"] = [{"setup": k, "n": v} for k, v in forms.most_common(6)]
                if n_f >= MIN_N:
                    f0, c0 = top(forms)
                    F.add("setup", side, f"Most common defense setup at {int(SETUP_T)} s: {f0} ({PCT(c0 / n_f)} of rounds). Next: {', '.join(k for k, _ in forms.most_common(3)[1:]) or 'none'}.",
                          n_f, c0 / n_f, 0.2, key="form")
                    anchors = []
                    for p, c in anchor.items():
                        tot = sum(c.values())
                        x, cx = top(c)
                        anchors.append({"player": pname(p), "region": x, "share": round(cx / tot, 3), "n": tot})
                        if tot >= MIN_N and cx / tot >= 0.6 and x in ("A", "B", "C", "Mid"):
                            F.add("setup", side, f"{pname(p)} plays {x if x == 'Mid' else x + ' site'} on defense in {PCT(cx / tot)} of rounds.",
                                  tot, cx / tot, 0.4, key=f"anchor{p}")
                    tab["anchors"] = sorted(anchors, key=lambda a: -a["n"])
                    for s, rows in site_count.items():
                        avg = sum(c for _, c in rows) / len(rows)
                        tab.setdefault("avgOnSite", {})[s] = round(avg, 2)
                # ---------------- rotations after first contact
                rot_rows = []
                for reg in ("A", "B", "C"):
                    G = [ri for ri in S if info[ri]["contact"] == reg and info[ri]["first"]]
                    if len(G) < MIN_N:
                        continue
                    adds, full_rot = [], 0
                    for ri in G:
                        t0 = info[ri]["first"][0]
                        before = info[ri]["regions_at"](max(t0 - 1, 0))
                        after = info[ri]["regions_at"](t0 + ROTATE_AFTER)
                        # rotators: alive defenders who were elsewhere before contact and are on that site after
                        adds.append(sum(1 for p, x in after.items() if x == reg and before.get(p) not in (reg, None)))
                        full_rot += sum(x == reg for x in after.values()) >= 3
                    avg = sum(adds) / len(adds)
                    fr = full_rot / len(G)
                    rot_rows.append({"where": reg, "n": len(G), "avgAdded": round(avg, 2), "threePlus": round(fr, 3)})
                    word = "heavy" if avg >= 1.5 else "light" if avg < 0.7 else "normal"
                    F.add("rotation", side, f"When first contact is on {reg}, on average {avg:.1f} defenders rotate onto {reg} within {int(ROTATE_AFTER)} s"
                          f" ({word} rotation); 3+ defenders reach {reg} in {PCT(fr)} of those rounds.",
                          len(G), fr, 0.35, effect=abs(avg - 0.9) / 2 + 0.05, key=f"rot{reg}")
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
                if n_ret >= MIN_N:
                    w = sum(retw.values()) / n_ret
                    parts = ", ".join(f"{s} {PCT(retw[s] / ret[s])} ({ret[s]})" for s in sorted(ret) if ret[s] >= 3)
                    F.add("retake", side, f"They win {PCT(w)} of rounds after the spike is planted against them; by site: {parts}.",
                          n_ret, w, 0.3, key="retake")
                    hit = Counter(ret)
                    s0, c0 = top(hit)
                    F.add("retake", side, f"Opponents plant {s0} against them most often ({PCT(c0 / n_ret)} of plants), and they win {PCT(retw[s0] / c0)} of those rounds.",
                          n_ret, c0 / n_ret, 1 / max(len(hit), 2), key="weak")
                # ---------------- reaction: stack the site they were just hit on
                by_game = defaultdict(list)
                for ri in S:
                    by_game[rounds[ri]["gid"]].append(ri)
                sc = {s: dict(rows) for s, rows in site_count.items()}
                react, base_vals = [], []
                for G in by_game.values():
                    G.sort(key=lambda ri: rounds[ri]["rn"])
                    for a, b in zip(G, G[1:]):
                        ra, rb = rounds[a], rounds[b]
                        s = ra["plant"]
                        if rb["rn"] != ra["rn"] + 1 or not s or s not in sc or b not in sc[s]:
                            continue
                        react.append((s, sc[s][b], ra["won"]))
                if len(react) >= MIN_N:
                    avg_after = sum(c for _, c, _ in react) / len(react)
                    avg_base = sum(tab.get("avgOnSite", {}).get(s, 0) for s, _, _ in react) / len(react)
                    lost_only = [c - tab.get("avgOnSite", {}).get(s, 0) for s, c, w in react if not w]
                    diff = avg_after - avg_base
                    txt = (f"After a site is hit (spike planted there), next round they have {avg_after:.1f} defenders on that site at {int(SETUP_T)} s"
                           f" vs {avg_base:.1f} usually")
                    if lost_only:
                        dl = sum(lost_only) / len(lost_only)
                        txt += f"; after losing that round the change is {dl:+.1f} players"
                    txt += " — " + ("they stack the site they just lost." if diff >= 0.3 else "they rotate away from it." if diff <= -0.3 else "they do not adjust their setup.")
                    F.add("vs-opponent", side, txt, len(react), avg_after, avg_base, effect=abs(diff) / 2 + 0.05, key="stackback")
                # their own Operator
                opr = [ri for ri in S if rounds[ri]["op"]]
                if len(opr) >= MIN_N:
                    w1 = sum(rounds[ri]["won"] for ri in opr) / len(opr)
                    nop = [ri for ri in S if not rounds[ri]["op"] and rounds[ri]["buy"] == "full"]
                    w0 = sum(rounds[ri]["won"] for ri in nop) / len(nop) if nop else None
                    F.add("setup", side, f"They have an Operator in {PCT(len(opr) / len(S))} of defense rounds and win {PCT(w1)} of them"
                          + (f" ({PCT(w0)} on full buys without it)." if w0 is not None else "."), len(opr), w1, w0, key="op")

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
            for ck, rset in used.items():
                if ck >= len(cast_keys):
                    continue
                ag, ab, slot = cast_keys[ck]
                rate = len(rset) / nS
                notused = [ri for ri in S if ri not in rset]
                w_used = sum(rounds[ri]["won"] for ri in rset) / len(rset)
                w_not = sum(rounds[ri]["won"] for ri in notused) / len(notused) if len(notused) >= 10 else None
                z, _ = top(zone_c[ck])
                util_rows.append({"agent": ag, "ability": ab, "slot": slot, "rounds": len(rset), "rate": round(rate, 3),
                                  "early": round(len(pre[ck]) / nS, 3), "winUsed": round(w_used, 3),
                                  "winNot": None if w_not is None else round(w_not, 3), "zone": z})
            util_rows.sort(key=lambda x: -x["early"])
            tab["utility"] = util_rows[:12]
            # opening utility: one line naming what comes out before first contact (expected, so low priority)
            ups = [u for u in util_rows if u["early"] >= 0.5 and u["slot"] != "ULTIMATE"][:4]
            if ups:
                F.add("utility", side, f"Utility they use before first contact on {sl}: "
                      + "; ".join(f"{title(u['agent'])} {title(u['ability'])} {PCT(u['early'])}" + (f" at {u['zone']}" if u["zone"] else "") for u in ups) + ".",
                      nS, None, None, effect=0.05, key="early")
            lifts = [u for u in util_rows if u["winNot"] is not None and u["rounds"] >= 8 and u["slot"] != "ULTIMATE"]
            if lifts:
                best = max(lifts, key=lambda u: abs(u["winUsed"] - u["winNot"]))
                d = best["winUsed"] - best["winNot"]
                if abs(d) >= 0.12:
                    F.add("utility", side, f"On {sl} they win {PCT(best['winUsed'])} of rounds when {title(best['agent'])}'s {title(best['ability'])} is used vs {PCT(best['winNot'])} when it is not"
                          + (" — bait or deny it." if d > 0 else "."), best["rounds"], best["winUsed"], best["winNot"], key=f"lift{best['ability']}")
            for ck, ph in ult_phase.items():
                tot = sum(ph.values())
                p0, c0 = top(ph)
                if tot >= MIN_N and c0 / tot >= 0.55:
                    ag, ab, _ = cast_keys[ck]
                    F.add("utility", side, f"{title(ag)}'s ultimate ({title(ab)}) on {sl} is used {p0} {PCT(c0 / tot)} of the time.", tot, c0 / tot, 0.4, key=f"ult{ck}")
            tables[side] = tab

        # ---------------------------------------------------------------- opponents faced on this map
        opp = Counter()
        for gid in {rounds[ri]["gid"] for ri in ris}:
            g = games_by_id.get(gid)
            if g:
                opp[(g["opp"], g["won"])] += 1
        tables["opponents"] = [{"opp": o, "won": w, "n": n} for (o, w), n in opp.most_common()]
        found = F.sorted()
        for f_ in found:
            f_.pop("_score", None)
        out_maps[m] = {"games": n_games, "rounds": len(ris), "findings": found, "tables": tables}
        all_findings += [dict(f_, _s=i) for i, f_ in enumerate(found)]

    # overall: the strongest findings across maps, then the map pool
    rank = {"strong": 0, "moderate": 1, "weak": 2}
    overall, per_kind = [], Counter()
    for f in sorted((f for f in all_findings if f["strength"] != "weak"), key=lambda f: (rank[f["strength"]], f["_s"])):
        if per_kind[f["kind"]] < 2 and len(overall) < 12:
            overall.append(f)
            per_kind[f["kind"]] += 1
    for f_ in overall:
        f_.pop("_s", None)
    pool = Counter(g["map"] for g in prof["games"])
    if pool:
        wins = Counter(g["map"] for g in prof["games"] if g["won"])
        txt = "Map pool: " + ", ".join(f"{mm.title()} {wins[mm]}-{n - wins[mm]}" for mm, n in pool.most_common()) + "."
        overall.insert(0, {"id": "all:pool", "map": None, "side": None, "kind": "map-pool", "text": txt, "n": len(prof["games"]),
                           "rate": None, "base": None, "strength": "strong"})
    return {
        "team": {"id": tid, "name": name}, "version": 1,
        "notes": "Positions come from sparse event samples and are estimates. Rates are shares of rounds; base is the comparison value.",
        "maps": out_maps, "overall": overall,
    }


def main():
    geos = {}
    for p in (GEN_DIR / "maps").glob("*.json"):
        geos[p.stem] = Geo(load_json(p))
    idx = load_json(GEN_DIR / "index.json")
    game_cache: dict = {}
    n = 0
    for t in idx["teams"]:
        p = GEN_DIR / "teams" / f"{t['id']}.json"
        if not p.exists():
            continue
        prof = load_json(p)
        write_json(f"patterns/{t['id']}.json", analyze_team(t["id"], prof, geos, game_cache, {}))
        n += 1
        if len(game_cache) > 400:
            game_cache.clear()
    mark_built()
    print("patterns", n, "teams")


if __name__ == "__main__":
    main()
