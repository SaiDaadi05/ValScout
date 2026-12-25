import { clamp, count, mean, median, quantile, simplify, sum, type Point } from "./math.ts";
import { STEP, stepOf } from "./floor.ts";
import type { CastRow, Model, Round, Team } from "./model.ts";
import { abilityName } from "./names.ts";

type Moment = number | ((r: Round) => number);
const second = (t: Moment, r: Round) => (typeof t === "function" ? t(r) : t);

export interface Step {
  a: number;
  b: number;
  net: number;
  total: number;
}
export interface Arrow {
  line: Point[];
  /** 0 to 1, against the strongest movement drawn */
  weight: number;
  net: number;
}

/** A point of the round that splits it into branches. at() gives the second it became true, or null. Always before the plant. */
export interface BranchPoint {
  key: string;
  label: string;
  /** the opposite branch */
  other: string | null;
  at: (r: Round) => number | null;
}

export interface Cluster {
  u: number;
  v: number;
  n: number;
  /** share of these positions that are estimated */
  estimated: number;
  rs: Round[];
}

export function createMoves(M: Model) {
  const OWN = [0, 1, 2, 3, 4];

  /** Net movement between neighbouring callouts, from one moment to another. */
  function flow(rs: Round[], from: Moment, to: Moment, who: number[] | ((r: Round) => number[]) = OWN): { n: number; steps: Step[] } {
    const all = new Map<number, { a: number; b: number; there: number; back: number }>();
    let n = 0;
    for (const r of rs) {
      for (const j of typeof who === "function" ? who(r) : who) {
        const a = M.calloutOf(r, second(from, r), j);
        const b = M.calloutOf(r, second(to, r), j);
        if (a < 0 || b < 0) continue;
        n++;
        const h = M.floor.hops(a, b);
        for (let k = 1; k < h.length; k++) {
          const [lo, hi] = [Math.min(h[k - 1], h[k]), Math.max(h[k - 1], h[k])];
          const e = all.get(lo * 100 + hi) ?? { a: lo, b: hi, there: 0, back: 0 };
          if (h[k - 1] < h[k]) e.there++;
          else e.back++;
          all.set(lo * 100 + hi, e);
        }
      }
    }
    const steps = [...all.values()]
      .map((e) =>
        e.there >= e.back
          ? { a: e.a, b: e.b, net: e.there - e.back, total: e.there + e.back }
          : { a: e.b, b: e.a, net: e.back - e.there, total: e.there + e.back },
      )
      .filter((e) => e.net > 0)
      .sort((x, y) => x.net - y.net);
    return { n, steps };
  }

  /** The strongest movements, joined into a few long arrows. */
  function arrows(steps: Step[], min = 0.22, cap = 5): Arrow[] {
    const max = Math.max(1, ...steps.map((x) => x.net));
    const E = steps.filter((x) => x.net / max > min);
    const used = new Set<Step>();
    const out: Arrow[] = [];
    const onward = (a: number) => E.filter((x) => x.a === a && !used.has(x)).sort((p, q) => q.net - p.net)[0] as Step | undefined;
    for (let g = 0; g < cap + 4 && out.length < cap; g++) {
      const fed = (x: Step) => (E.some((y) => y.b === x.a && !used.has(y)) ? 1 : 0);
      const start = E.filter((x) => !used.has(x)).sort((p, q) => fed(p) - fed(q) || q.net - p.net)[0];
      if (!start) break;
      let line: Point[] = [];
      const nets: number[] = [];
      const seen = new Set([start.a]);
      for (let c: Step | undefined = start; c && !seen.has(c.b); c = onward(c.b)) {
        used.add(c);
        line = line.concat(M.floor.line(c.a, c.b).slice(line.length ? 1 : 0));
        nets.push(c.net);
        seen.add(c.b);
      }
      used.add(start);
      if (line.length) out.push({ line: simplify(line), weight: mean(nets) / max, net: mean(nets) });
    }
    return out;
  }

  // ---- after a moment in the round: who leaves, where to, when, and what happens
  /** What a group of players does in the seconds after t0. Only living players with a known zone at both ends count. */
  function moveAfter(r: Round, t0: number, span = 15, who = M.attackers(r)) {
    const from = M.crowd(r, t0, who);
    if (!from) return null;
    const end = Math.min(t0 + span, r.dur);
    const players = who.flatMap((j) => {
      const a = M.zoneOf(r, t0, j);
      if (!a || !M.aliveAt(r, j, end)) return [];
      let when: number | null = null;
      for (let t = t0 + STEP; when === null && t <= end; t += STEP) {
        const z = M.zoneOf(r, t, j);
        if (z && z !== a && z !== "Spawn") when = t - t0;
      }
      const e = M.zoneOf(r, end, j);
      return [{ j, from: a, to: e && e !== a ? e : null, when, moved: !!e && e !== a && a !== "Spawn" }];
    });
    return { from: from.z, n: from.n, players, moved: players.filter((x) => x.moved) };
  }
  function after(rows: { r: Round; t: number }[], span = 15, who: (r: Round) => number[] = M.attackers) {
    const X = rows.flatMap(({ r, t }) => {
      const m = moveAfter(r, t, span, who(r));
      return m ? [{ r, t, m }] : [];
    });
    const movers = X.flatMap((x) => x.m.moved.map((p) => ({ ...p, r: x.r, t: x.t, name: x.r.pn[p.j] })));
    return {
      n: rows.length,
      rs: rows.map((x) => x.r),
      mix: M.mix(rows.map((x) => x.r)),
      rows: X,
      /** plants where the group stood, plants elsewhere, and rounds in which the group stood near a site */
      stayed: X.filter((x) => x.r.site && x.r.site === x.m.from).length,
      switched: X.filter((x) => x.r.site && x.m.from !== "Mid" && x.r.site !== x.m.from).length,
      sited: X.filter((x) => x.m.from !== "Mid").length,
      movers,
      moved: X.map((x) => x.m.moved.length),
      many: X.filter((x) => x.m.moved.length >= 2),
      toPlant: rows.filter((x) => x.r.site && x.r.pt! > x.t).map((x) => x.r.pt! - x.t),
      who: count(movers, (p) => p.name),
      ways: count(movers, (p) => `${p.from} to ${p.to}`),
      first: movers.map((p) => p.when).filter((x): x is number => x !== null),
    };
  }

  // ---- moments to branch on
  function lead(r: Round, by: number): number | null {
    let own = 5;
    let foe = 5;
    for (const k of r.K) {
      if (r.pt !== null && k[0] >= r.pt) return null;
      if (k[2] < 5) own--;
      else foe--;
      if (own - foe === by) return k[0];
    }
    return null;
  }
  const firstTime = (r: Round, f: (t: number) => boolean, until: number) => {
    for (let t = STEP; t <= Math.min(until, r.dur, r.pt === null ? Infinity : r.pt - 0.1); t += STEP) if (f(t)) return t;
    return null;
  };
  const fightAt = (won: 0 | 1) => (r: Round) => {
    const f = M.fight(r);
    return f && f.won === won ? f.t : null;
  };
  const at20 = (f: (r: Round) => boolean) => (r: Round) => (M.live(r, 20) && f(r) ? 20 : null);
  const onSite = (r: Round, z: string) => firstTime(r, (t) => M.attackers(r).some((j) => M.calloutOf(r, t, j) === M.siteCallout[z]), 30);
  const planted15 = (r: Round, h: { t: number; z: string }) => r.site === h.z && r.pt! - h.t <= 15;
  const moments: BranchPoint[] = [
    { key: "won", label: "Won the first fight", other: "lost", at: fightAt(1) },
    { key: "lost", label: "Lost the first fight", other: "won", at: fightAt(0) },
    { key: "up", label: "A player up", other: "down", at: (r) => lead(r, 1) },
    { key: "down", label: "A player down", other: "up", at: (r) => lead(r, -1) },
    {
      key: "hitfail",
      label: "First hit did not get the plant",
      other: "hitok",
      at: (r) => {
        const h = M.firstHit(r);
        return h && !planted15(r, h) && h.t + 15 < r.dur && (r.pt === null || h.t + 15 < r.pt) ? h.t + 15 : null;
      },
    },
    {
      key: "hitok",
      label: "First hit got the plant",
      other: "hitfail",
      at: (r) => {
        const h = M.firstHit(r);
        return h && planted15(r, h) ? h.t : null;
      },
    },
    { key: "spend", label: "Spent 6 or more abilities by 1:20", other: "save", at: at20((r) => r.b === 3 && M.spent(r, 20) >= 6) },
    { key: "save", label: "Spent 5 or fewer by 1:20", other: "spend", at: at20((r) => r.b === 3 && M.spent(r, 20) <= 5) },
    { key: "pressed", label: "Faced 5 or more abilities by 1:20", other: "quiet", at: at20((r) => M.spent(r, 20, 5) >= 5) },
    { key: "quiet", label: "Faced 4 or fewer by 1:20", other: "pressed", at: at20((r) => M.spent(r, 20, 5) <= 4) },
    ...M.sites.flatMap((z): BranchPoint[] => [
      { key: `gain${z}`, label: `Got someone to ${z} Site by 1:10`, other: `nogain${z}`, at: (r) => onSite(r, z) },
      { key: `nogain${z}`, label: `Nobody on ${z} Site by 1:10`, other: `gain${z}`, at: (r) => (M.live(r, 30) && onSite(r, z) === null ? 30 : null) },
    ]),
    ...(M.zones.includes("Mid")
      ? ([
          { key: "gainMid", label: "Held Mid with two or more at 1:20", other: "nogainMid", at: at20((r) => M.near(r, 20, "Mid") >= 2) },
          { key: "nogainMid", label: "One or none in Mid at 1:20", other: "gainMid", at: at20((r) => M.near(r, 20, "Mid") <= 1) },
        ] as BranchPoint[])
      : []),
    {
      key: "anchor",
      label: "Lost a player on a site",
      other: "noanchor",
      at: (r) =>
        r.K.find((k) => M.defenders(r).includes(k[2]) && M.names[M.floor.calloutAt(k[6], k[7])].endsWith("Site") && (r.pt === null || k[0] < r.pt))?.[0] ??
        null,
    },
    {
      key: "noanchor",
      label: "Lost a player away from the sites",
      other: "anchor",
      at: (r) => {
        const k = r.K.find((x) => M.defenders(r).includes(x[2]) && (r.pt === null || x[0] < r.pt));
        return k && !M.names[M.floor.calloutAt(k[6], k[7])].endsWith("Site") ? k[0] : null;
      },
    },
    {
      key: "opdead",
      label: "Lost their Operator",
      other: null,
      at: (r) => r.K.find((k) => k[2] < 5 && M.weapons[r.wp[k[2]]] === "operator" && (r.pt === null || k[0] < r.pt))?.[0] ?? null,
    },
  ];
  const momentOf = (key: string) => moments.find((m) => m.key === key)!;
  const when = (key: string, rs: Round[]) =>
    rs.flatMap((r) => {
      const t = momentOf(key).at(r);
      return t === null ? [] : [{ r, t }];
    });

  // ---- branches of the tree
  const setups = new Map<string, Set<string>>();
  const setupOf = (r: Round) => {
    const zones = [...M.sites, ...(M.zones.includes("Mid") ? ["Mid"] : [])];
    const n = zones.map((z) => M.nearDef(r, 10, z));
    return zones.flatMap((z, i) => (n[i] ? [`${n[i]} ${z}`] : [])).join(", ") || "Not set yet";
  };
  /** How a defense stands at 1:30. Set-ups they rarely use share one branch. */
  function setup(r: Round) {
    let common = setups.get(r.team);
    if (!common) {
      const all = r.T.r.filter((x) => x.s === 1);
      const top = count(all, setupOf)
        .filter(([, n]) => n >= Math.max(5, all.length * 0.07))
        .slice(0, 5);
      setups.set(r.team, (common = new Set(top.map(([k]) => k))));
    }
    const s = setupOf(r);
    return common.has(s) ? s : "Other set-ups";
  }
  const opening = (r: Round) => (r.s === 0 ? M.openingName(r.opening) : setup(r));
  const fightZone = (z: string) => (z === "Spawn" ? (M.zones.includes("Mid") ? "Mid" : "near spawn") : z);
  const levels: { name: string; of: (r: Round) => string }[] = [
    { name: "Opening", of: opening },
    {
      name: "First fight",
      of: (r) => {
        const f = M.fight(r);
        return f ? `${f.won ? "Won" : "Lost"} ${fightZone(f.zone)}` : "No fight before the plant";
      },
    },
    {
      name: "Then",
      of: (r) => {
        if (!r.site) return "No plant";
        const f = M.fight(r);
        return f ? (r.site === f.zone ? `Stays, plants ${r.site}` : `Moves, plants ${r.site}`) : `Plants ${r.site}`;
      },
    },
  ];
  const branch = (rs: Round[], path: string[]) => rs.filter((r) => path.every((p, i) => levels[i].of(r) === p));
  function children(rs: Round[], path: string[]) {
    const level = levels[path.length];
    if (!level) return [];
    const o = new Map<string, Round[]>();
    for (const r of branch(rs, path)) {
      const k = level.of(r);
      const list = o.get(k);
      if (list) list.push(r);
      else o.set(k, [r]);
    }
    return [...o].map(([k, q]) => ({ k, rs: q, n: q.length, mix: M.mix(q) })).sort((a, b) => b.n - a.n || a.k.localeCompare(b.k));
  }

  // ---- reading one round
  const vectors = new Map<string, number[][]>();
  const vector = (r: Round) => {
    let v = vectors.get(r.id);
    if (!v) {
      v = [10, 20, 30].map((t) => {
        const c = new Array<number>(M.names.length).fill(0);
        for (const j of M.attackers(r)) {
          const x = M.calloutOf(r, t, j);
          if (x >= 0) c[x]++;
        }
        return c;
      });
      vectors.set(r.id, v);
    }
    return v;
  };
  /** Rounds in which the five stood closest to this one at 1:30, 1:20 and 1:10. */
  function similar(r: Round, rs: Round[], n = 8) {
    const a = vector(r);
    return rs
      .filter((x) => x.id !== r.id && x.s === r.s)
      .map((x) => {
        const b = vector(x);
        return { r: x, same: 1 - sum(a.map((q, i) => sum(q.map((z, k) => Math.abs(z - b[i][k]))))) / 30 };
      })
      .sort((x, y) => y.same - x.same)
      .slice(0, n);
  }
  function story(r: Round) {
    type M0 = { t: number; k: "fight" | "hit" | "switch" | "turn" | "plant" | "defuse"; label: string; detail: string; swing?: number };
    const out: M0[] = [];
    const f = M.fight(r);
    const h = M.firstHit(r);
    if (f) out.push({ t: f.t, k: "fight", label: "First contact", detail: `${r.pn[f.won ? f.own : f.foe]} kills ${r.pn[f.won ? f.foe : f.own]}` });
    if (h) out.push({ t: h.t, k: "hit", label: `Two on ${h.z} site`, detail: "The hit starts" });
    let z: string | null = null;
    for (let t = 10; t < Math.min(r.dur, r.pt ?? 95); t += STEP) {
      const m = M.crowd(r, t);
      if (!m || m.z === "Mid" || m.n < 3) continue;
      if (z && m.z !== z) {
        out.push({ t, k: "switch", label: `Three or more move from ${z} to ${m.z}`, detail: "They change side" });
        break;
      }
      z = m.z;
    }
    let best: M0 | null = null;
    for (const k of r.K) {
      const d = M.chance(r, k[0] + 0.05) - M.chance(r, k[0] - 0.05);
      if (!best || Math.abs(d) > Math.abs(best.swing!))
        best = { t: k[0], swing: d, k: "turn", label: "Biggest swing", detail: `${r.pn[k[1]]} kills ${r.pn[k[2]]}` };
    }
    if (best) out.push(best);
    if (r.pt !== null) out.push({ t: r.pt, k: "plant", label: `Spike down on ${r.site}`, detail: r.by === null ? "" : `${r.pn[r.by]} plants` });
    if (r.df !== null) out.push({ t: r.df, k: "defuse", label: "Defused", detail: "" });
    return out.sort((a, b) => a.t - b.t);
  }
  /** How unusual the five look at each moment, against the other rounds with the same opening: share of those rounds that sit closer to the pack. */
  function drift(r: Round) {
    const group = r.T.r.filter((x) => x.s === r.s && opening(x) === opening(r));
    const zones = [...M.sites, "Mid"];
    const shape = (x: Round, t: number) => zones.map((z) => (x.s === 0 ? M.near(x, t, z) : M.nearDef(x, t, z)));
    const out: { t: number; p: number; n: number }[] = [];
    for (let t = STEP; t <= Math.min(60, r.pt ?? r.dur, r.dur); t += STEP) {
      const L = group.filter((x) => x !== r && M.live(x, t)).map((x) => shape(x, t));
      if (L.length < 6) break;
      const usual = zones.map((_, i) => mean(L.map((v) => v[i])));
      const away = (v: number[]) => sum(v.map((x, i) => Math.abs(x - usual[i])));
      const own = away(shape(r, t));
      out.push({ t, p: L.filter((v) => away(v) < own - 1e-9).length / L.length, n: L.length });
    }
    const off = out.find((x, i) => i < out.length - 1 && x.p >= 0.9 && out[i + 1].p >= 0.9)?.t ?? null;
    return { points: out, off, n: group.length, name: opening(r) };
  }
  type Event = {
    t: number;
    k: "kill" | "cast" | "damage" | "plant" | "defuse";
    j?: number;
    v?: number;
    ability?: string;
    weapon?: string;
    u?: number;
    w?: number;
    deg?: number | null;
    label: string;
  };
  /** Every event of a round in order, for stepping through. */
  const events = (r: Round): Event[] =>
    [
      ...r.K.map((k): Event => ({ t: k[0], k: "kill", j: k[1], v: k[2], weapon: M.weapons[k[3]], label: `${r.pn[k[1]]} kills ${r.pn[k[2]]}` })),
      ...r.C.filter((c) => c[0] >= -2).map((c): Event => ({
        t: c[0],
        k: "cast",
        j: c[1],
        ability: M.abilityOf(c),
        u: c[3],
        w: c[4],
        deg: c[5],
        label: `${r.pn[c[1]]}: ${abilityName(M.abilityOf(c))}`,
      })),
      ...r.E.map((e): Event => ({ t: e[0], k: "damage", j: e[1], v: e[2], label: `${r.pn[e[1]]} and ${r.pn[e[2]]} trade damage, ${e[3]} to ${e[4]}` })),
      ...(r.pt !== null ? [{ t: r.pt, k: "plant", j: r.by ?? undefined, label: `Spike down on ${r.site}` } as Event] : []),
      ...(r.df !== null ? [{ t: r.df, k: "defuse", label: "Spike defused" } as Event] : []),
    ].sort((a, b) => a.t - b.t);

  /** Where each player usually is: their main spot, how often, and a second spot when it matters. A spot is a 9 m circle
   *  that holds them in at least `least` of the rounds. */
  function formation(rs: Round[], t: Moment, names: string[], least = 0.2) {
    return names.flatMap((name) => {
      const P = rs.flatMap((r) => {
        const j = r.pn.indexOf(name);
        const T = second(t, r);
        if (j < 0 || j > 4 || T > r.dur) return [];
        const p = M.at(r, j, T);
        return p ? [{ ...p, r, j }] : [];
      });
      if (P.length < 3) return [];
      let left = P;
      const spots: Cluster[] = [];
      const enough = Math.max(2, P.length * least);
      while (spots.length < 2 && left.length >= enough) {
        let best: typeof P = [];
        for (const p of left) {
          const q = left.filter((x) => M.meters(p, x) <= 9);
          if (q.length > best.length) best = q;
        }
        if (best.length < enough) break;
        spots.push({
          u: mean(best.map((x) => x.u)),
          v: mean(best.map((x) => x.v)),
          n: best.length,
          estimated: best.filter((x) => x.q === 2).length / best.length,
          rs: best.map((x) => x.r),
        });
        const taken = new Set(best);
        left = left.filter((x) => !taken.has(x));
      }
      return [{ name, agent: count(P, (p) => p.r.ag[p.j])[0][0], n: P.length, spots }];
    });
  }

  // ---- utility
  /** Pairs of abilities from two players within a few seconds, the first of each kind per round. */
  function sequences(rs: Round[], { from = 0, to = 40, within = 4 } = {}) {
    type Hit = { r: Round; x: CastRow; y: CastRow; d: number };
    const all = new Map<string, Hit[]>();
    for (const r of rs) {
      const c = M.casts([r], (q) => q.own && q.t >= from && q.t <= to);
      const got = new Set<string>();
      c.forEach((x, i) => {
        for (let k = i + 1; k < c.length && c[k].t - x.t <= within; k++) {
          const y = c[k];
          const key = `${x.a}>${y.a}`;
          if (y.j === x.j || y.a === x.a || got.has(key)) continue;
          got.add(key);
          all.set(key, [...(all.get(key) ?? []), { r, x, y, d: y.t - x.t }]);
        }
      });
    }
    return [...all]
      .map(([key, hits]) => ({
        key,
        hits,
        a: hits[0].x.a,
        b: hits[0].y.a,
        n: hits.length,
        rs: hits.map((q) => q.r),
        mix: M.mix(hits.map((q) => q.r)),
        gap: median(hits.map((q) => q.d)) ?? 0,
        t: median(hits.map((q) => q.x.t)) ?? 0,
        playerA: count(hits, (q) => q.x.player)[0][0],
        playerB: count(hits, (q) => q.y.player)[0][0],
      }))
      .sort((x, y) => y.n - x.n);
  }
  /** How often a pair would follow each other by timing alone: the same casts, dealt out over other rounds. */
  function pairByLuck(rs: Round[], a: string, b: string, runs = 200, { from = 0, to = 40, within = 4 } = {}) {
    const list = (x: string) => rs.map((r) => M.casts([r], (q) => q.own && q.a === x && q.t >= from && q.t <= to).map((c) => c.t));
    const A = list(a);
    const B = list(b);
    let seed = 7;
    const next = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const totals = Array.from({ length: runs }, () => {
      const order = B.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const k = Math.floor(next() * (i + 1));
        [order[i], order[k]] = [order[k], order[i]];
      }
      return A.filter((ta, i) => ta.some((x) => B[order[i]].some((y) => y >= x && y - x <= within))).length;
    });
    return { mean: mean(totals), high: quantile(totals, 0.95) ?? 0 };
  }
  /** What happened in the seconds after a cast. Followed by it, not caused by it. */
  function afterCast(cs: CastRow[], span = 8) {
    const o = { n: cs.length, killFor: 0, killAgainst: 0, entry: 0, plant: 0, nothing: 0 };
    for (const c of cs) {
      const within = (t: number | null | undefined) => t != null && t > c.t && t <= c.t + span;
      const own = c.own ? 0 : 5;
      const ks = c.r.K.filter((k) => within(k[0]));
      const f = ks.some((k) => k[1] >= own && k[1] < own + 5);
      const a = ks.some((k) => k[2] >= own && k[2] < own + 5);
      if (f) o.killFor++;
      if (a) o.killAgainst++;
      if (!f && !a) o.nothing++;
      if (within(M.firstHit(c.r)?.t)) o.entry++;
      if (within(c.r.pt)) o.plant++;
    }
    return o;
  }
  /** Which abilities a team throws around a moment, in how many rounds, and who throws them. */
  function thrown(rs: Round[], from: Moment, to: Moment, own = true) {
    const all = new Map<string, { a: string; rounds: Set<Round>; cs: CastRow[] }>();
    for (const c of M.casts(rs, (q) => q.own === own && q.t >= second(from, q.r) && q.t <= second(to, q.r))) {
      const x = all.get(c.a) ?? { a: c.a, rounds: new Set<Round>(), cs: [] };
      x.rounds.add(c.r);
      x.cs.push(c);
      all.set(c.a, x);
    }
    return [...all.values()]
      .map((x) => ({ a: x.a, cs: x.cs, rs: [...x.rounds], n: x.rounds.size, who: count(x.cs, (c) => c.player)[0][0], t: median(x.cs.map((c) => c.t)) ?? 0 }))
      .sort((a, b) => b.n - a.n);
  }

  // ---- one player
  const slotOf = (r: Round, name: string) => {
    const j = r.pn.indexOf(name);
    return j < 5 ? j : -1;
  };
  function profile(name: string, T: Team, from: Round[]) {
    const rs = from.filter((r) => r.T === T && slotOf(r, name) >= 0);
    const J = (r: Round) => slotOf(r, name);
    const spots = (t: number, list = rs) =>
      count(
        list.filter((r) => r.dur > t && M.aliveAt(r, J(r), t)),
        (r) => M.spotOf(r, t, J(r)),
      );
    const mates = new Map<string, number>();
    const gaps: number[] = [];
    for (const r of rs) {
      for (const t of [10, 20, 30]) {
        const a = M.at(r, J(r), t);
        if (!a || a.q > 1) continue;
        let close: { name: string; d: number } | null = null;
        for (let k = 0; k < 5; k++) {
          const q = k === J(r) ? null : M.at(r, k, t);
          if (q && q.q <= 1) {
            const d = M.meters(a, q);
            if (!close || d < close.d) close = { name: r.pn[k], d };
          }
        }
        if (!close) continue;
        gaps.push(close.d);
        if (close.d <= 20) mates.set(close.name, (mates.get(close.name) ?? 0) + 1);
      }
    }
    const deaths = rs.flatMap((r) =>
      r.K.filter((k) => k[2] === J(r)).map((k) => ({
        r,
        t: k[0],
        u: k[6],
        v: k[7],
        traded: r.K.some((q) => q[2] === k[1] && q[0] > k[0] && q[0] - k[0] <= 5),
      })),
    );
    const duels = rs.filter((r) => M.fight(r)?.own === J(r));
    const mateDies = rs.flatMap((r) => {
      const k = r.K.find((q) => q[2] < 5 && q[2] !== J(r) && (r.pt === null || q[0] < r.pt));
      if (!k || !M.aliveAt(r, J(r), k[0] + 12) || r.dur <= k[0] + 12) return [];
      const a = M.zoneOf(r, k[0], J(r));
      const b = M.zoneOf(r, k[0] + 12, J(r));
      return a && b ? [{ r, t: k[0], a, b }] : [];
    });
    return {
      name,
      rs,
      slot: J,
      spots,
      mates: [...mates].sort((a, b) => b[1] - a[1]),
      alone: gaps.filter((d) => d > 20).length,
      known: gaps.length,
      gap: median(gaps),
      deaths,
      casts: M.casts(rs, (c) => c.own && c.player === name && c.t >= -1),
      duels,
      duelsWon: duels.filter((r) => M.fight(r)!.won),
      mateDies,
    };
  }
  type Profile = ReturnType<typeof profile>;
  /** The spot a player returns to most in the first 25 s: the strongest habit we can name. */
  function habit(P: Profile) {
    let best: { t: number; callout: string; k: number; n: number; share: number; second?: [string, number]; rs: Round[] } | null = null;
    for (const t of [5, 10, 15, 20, 25]) {
      const list = P.rs.filter((r) => r.dur > t && M.aliveAt(r, P.slot(r), t));
      const [first, next] = P.spots(t);
      if (!first || list.length < 6) continue;
      const share = first[1] / list.length;
      if (!best || share > best.share)
        best = { t, callout: first[0], k: first[1], n: list.length, share, second: next, rs: list.filter((r) => M.spotOf(r, t, P.slot(r)) === first[0]) };
    }
    return best;
  }
  /** Who is next to a player at a moment, within 20 m. */
  function company(rs: Round[], t: number, name: string) {
    const near = new Map<string, Round[]>();
    const none: Round[] = [];
    for (const r of rs) {
      const j = slotOf(r, name);
      const a = j < 0 ? null : M.at(r, j, t);
      if (!a) continue;
      let close: { name: string; d: number } | null = null;
      for (let k = 0; k < 5; k++) {
        const q = k === j ? null : M.at(r, k, t);
        if (q) {
          const d = M.meters(a, q);
          if (!close || d < close.d) close = { name: r.pn[k], d };
        }
      }
      if (close && close.d <= 20) near.set(close.name, [...(near.get(close.name) ?? []), r]);
      else none.push(r);
    }
    return { near: [...near].sort((a, b) => b[1].length - a[1].length), none };
  }

  // ---- picking example rounds
  const solids = new Map<string, number>();
  /** Share of player-moments in the first 45 s that rest on a real record. */
  function recorded(r: Round) {
    let s = solids.get(r.id);
    if (s === undefined) {
      let known = 0;
      let all = 0;
      for (let i = 0; i <= stepOf(clamp(r.dur, 0, 45)); i++) {
        for (let j = 0; j < 10; j++) {
          const c = M.cell(r, i, j);
          if (c) {
            all++;
            if (c.q < 2) known++;
          }
        }
      }
      solids.set(r.id, (s = all ? known / all : 0));
    }
    return s;
  }
  /** The best recorded round of a group, newest lineup first. */
  const example = (rs: Round[]): Round | undefined => [...rs].sort((a, b) => Number(b.recent) - Number(a.recent) || recorded(b) - recorded(a))[0];

  return {
    flow,
    arrows,
    moveAfter,
    after,
    moments,
    momentOf,
    when,
    setup,
    opening,
    levels,
    branch,
    children,
    similar,
    story,
    drift,
    events,
    formation,
    sequences,
    pairByLuck,
    afterCast,
    thrown,
    slotOf,
    profile,
    habit,
    company,
    recorded,
    example,
  };
}
export type Moves = ReturnType<typeof createMoves>;
export type Profile = ReturnType<Moves["profile"]>;
export type RoundEvent = ReturnType<Moves["events"]>[number];
