import type { TeamProfile } from "../../types.ts";
import { EVERY_ROUND } from "../../playcall/engine.ts";
import { count } from "../../playcall/math.ts";
import { title } from "../../format.ts";
import { ANY, createEconomy, type Credits, type Situation, type Streak } from "../economy.ts";
import type { OperatorEngine } from "../engine.ts";
import type { OpRound } from "../ownership.ts";
import type { OpData } from "../types.ts";
import type { MapPart, MapShape, Position, Side, Strip, TeamHead, TreeRound } from "./types.ts";

/** Turns what the Operator analysis knows about a team into the tree of the Operator map. It adds no finding of its own. */

const r1 = (x: number) => Math.round(x * 10) / 10;
/** Shares of the map as whole numbers from 0 to 1000. */
const k = (x: number) => Math.round(x * 1000);
/** Agents and abilities keep their capital letter in the middle of a sentence. Players are "at" a time, abilities come "by" it. */
const names = (t: string) => t.replace(/(, and )([a-z])(?=\w* [A-Z]|\w* throws |\w*(?: (?:around|in) \w+)? by \d)/g, (_, and, c) => and + c.toUpperCase());
const REL = { away: 0, near: 1, support: 2, own: 3 } as const;

/** Everything the Operator analysis says about one side of a map, with its rounds. */
function sideOf(O: OperatorEngine, s: 0 | 1, ability: (a: string) => number): Side {
  const { M, H, P, U, S, V, W, T } = O;
  const B = O.brief(s, EVERY_ROUND);
  const ops = B.op.filter((o) => o.lead);
  const at = new Map(ops.map((o, i) => [o.id, i]));
  const refs = (list: OpRound[]) => [...new Set(list.flatMap((o) => at.get(o.id) ?? []))];

  // ---- positions: spots with two rounds or more, the rest joined
  const marks = ops.flatMap((o) => P.opening(o, o.lead!) ?? []);
  const areas = P.areas(marks);
  const positions: Position[] = [];
  const posOf = new Map<number, string>();
  for (const a of areas.filter((x) => x.n >= 2).slice(0, 8)) {
    const key = `p${a.callout}`;
    posOf.set(a.callout, key);
    const mid = (f: (m: { u: number; v: number }) => number) => a.marks.reduce((q, m) => q + f(m), 0) / a.marks.length;
    positions.push({ key, name: H.place(a.callout), zone: M.map.reg[a.callout], u: k(mid((m) => m.u)), v: k(mid((m) => m.v)) });
  }
  /** Where a player is at a second. Two records too far apart to run between are a teleport or a dash: they stay, then jump. */
  const RUN = 6.75 / M.mpu;
  const stand = (r: OpRound["r"], j: number, t: number) => {
    const q = M.at(r, j, t);
    const f = r.S[j];
    if (!q || q.gap <= 1.05 || t <= f[0] || t >= f[f.length - 3]) return q;
    let a = 0;
    while (f[a + 3] <= t) a += 3;
    const [ta, tb] = [f[a], f[a + 3]];
    let way = 0;
    let [u, v] = [f[a + 1], f[a + 2]];
    for (let i = 1; i <= 10; i++) {
      const p = i === 10 ? { u: f[a + 4], v: f[a + 5] } : M.at(r, j, ta + ((tb - ta) * i) / 10);
      if (!p) return q;
      way += Math.hypot(p.u - u, p.v - v);
      [u, v] = [p.u, p.v];
    }
    return way / (tb - ta) > RUN * 1.45 ? { ...q, u: f[a + 1], v: f[a + 2] } : q;
  };
  const last = new Map<string, number>();
  const rounds = ops.map((o, i): TreeRound => {
    const r = o.r;
    const c = o.lead!;
    const p = P.opening(o, c);
    const callout = p ? H.callout(p) : -1;
    const x = H.contact(o, c);
    const re = V.react(o, c, "contact", 10);
    const beats = W.beats(o);
    const mates = p ? S.company(o, p.t) : null;
    const four: Record<string, number> = {};
    let all = true;
    for (const j of [0, 1, 2, 3, 4]) {
      if (j === c.j) continue;
      const z = M.zoneOf(r, 15, j);
      if (z) four[z] = (four[z] ?? 0) + 1;
      else if (M.aliveAt(r, j, 15)) all = false;
    }
    const until = Math.min(r.dur + 1.5, 160);
    const P10: TreeRound["P"] = r.pn.map((_, j) => {
      const out: number[] = [];
      let first = -1;
      let u0 = 0;
      let v0 = 0;
      for (let t = 0; t <= until; t++) {
        const q = stand(r, j, t);
        if (!q) {
          if (first >= 0) break;
          continue;
        }
        if (first < 0) first = t;
        const [u, v] = [k(q.u), k(q.v)];
        out.push(u - u0, v - v0);
        u0 = u;
        v0 = v;
      }
      return [Math.max(0, first), out];
    });
    const gaps: [number, number][] = [];
    for (let t = 0; t <= Math.min(until, H.endOf(o, c)); t++) {
      const q = M.at(r, c.j, t);
      if (!q || q.q !== 2) continue;
      const g = gaps[gaps.length - 1];
      if (g && g[1] === t - 1) g[1] = t;
      else gaps.push([t, t]);
    }
    const throws = M.casts([r], (q) => q.t <= until && q.t >= -30);
    const helpers = throws.filter((q) => q.own && q.j !== c.j && q.t <= (x ? Math.min(40, x.t) : 40) && ["support", "near"].includes(U.relation(o, q)));
    const leave = beats.find((b) => b.kind === "leaves" && b.j === c.j)?.t ?? null;
    const later = leave !== null ? H.spot(o, c, Math.min(H.endOf(o, c), leave + 8)) : null;
    // the Operator round before this one in the same half points here
    const half = r.rn <= 12 ? 1 : r.rn <= 24 ? 2 : r.rn;
    last.set(`${o.g}|${half}|${r.rn}`, i);
    const key = posOf.get(callout) ?? "other";
    return {
      id: o.id,
      i,
      g: o.g,
      rn: r.rn,
      score: r.sc,
      won: r.w === 1,
      buy: [r.b, r.o],
      dur: r1(r.dur),
      plant: r.pt === null ? null : r1(r.pt),
      site: r.site,
      defuse: r.df === null ? null : r1(r.df),
      j: c.j,
      player: H.name(o, c),
      agent: H.agent(o, c),
      how: c.how,
      second: o.start.length > 1 ? H.name(o, o.start[1]) : null,
      names: r.pn,
      agents: r.ag,
      open: p ? { u: k(p.u), v: k(p.v), t: r1(p.t), place: callout, zone: M.map.reg[callout] } : null,
      pos: key,
      contact: x ? { t: r1(x.t), first: x.won, u: k(x.u), v: k(x.v), to: x.to ? [k(x.to[0]), k(x.to[1])] : null } : null,
      kills: H.shotsOf(o, c).filter((q) => q.killed).length,
      lost: c.to === null ? null : r1(Math.min(c.to, r.dur)),
      died: c.end === "died",
      after: re ? { move: re.move, place: re.toCallout, way: re.way.flatMap((w) => w.line).map(([a, b]) => [k(a), k(b)] as [number, number]) } : null,
      left: leave === null ? null : r1(leave),
      went: later ? H.zone(later) : null,
      mates: (mates ?? []).filter((m) => m.d <= 20).map((m) => m.name),
      nearest: mates?.length ? Math.round(mates[0].d) : null,
      four: all ? four : null,
      help: [...new Map(helpers.map((q) => [`${q.a}|${q.player}`, [q.a, q.player] as [string, string]])).values()],
      next: null,
      beats: beats.filter((b) => b.j === null || b.j === c.j || b.kind === "kill" || b.kind === "gets").map((b) => ({ t: r1(b.t), kind: b.kind, label: b.label, text: b.text })),
      K: r.K.map((q) => [r1(q[0]), q[1], q[2], k(q[4]), k(q[5]), k(q[6]), k(q[7]), M.weapons[q[3]] === "operator" ? 1 : 0]),
      C: throws.map((q) => [r1(q.t), q.j, ability(q.a), k(q.u), k(q.v), q.own ? REL[U.relation(o, q)] : 4]),
      P: P10,
      gaps,
    };
  });
  // the next Operator round of the same half
  rounds.forEach((r, i) => {
    const n = rounds[i + 1];
    const half = (x: number) => (x <= 12 ? 1 : x <= 24 ? 2 : x);
    if (n && n.g === r.g && half(n.rn) === half(r.rn) && n.rn - r.rn <= 3) r.next = { i: i + 1, kept: n.how === "kept" || n.how === "handed" };
  });
  if (rounds.some((r) => r.pos === "other")) {
    const own = rounds.filter((r) => r.pos === "other" && r.open);
    const mean = (f: (r: TreeRound) => number) => (own.length ? Math.round(own.reduce((q, r) => q + f(r), 0) / own.length) : 500);
    positions.push({ key: "other", name: positions.length ? "Other spots" : "Different every time", zone: "", u: mean((r) => r.open!.u), v: mean((r) => r.open!.v) });
  }

  // ---- what the Operator pages already work out
  const zones = count(ops.flatMap((o) => P.zones(o) ?? []), (z) => z).filter(([z, n]) => z !== "Spawn" && n >= 4).map(([z]) => z);
  const rowsOf = (A: OpRound[], Bq: OpRound[]) =>
    A.length >= 4 && Bq.length >= 4
      ? U.compare(A, Bq, 0, 20)
          .filter((x) => x.c.level !== "thin" || (Math.abs(x.c.d) >= 0.3 && x.c.a.n >= 5))
          .sort((a, b) => a.c.p - b.c.p)
          .slice(0, 5)
          .map((x) => {
            const ids = new Set(x.castsA.map((q) => q.r.id));
            return { ability: x.a, zone: x.z, who: x.who[0]?.[0] ?? "", a: [x.c.a.k, x.c.a.n] as [number, number], b: [x.c.b.k, x.c.b.n] as [number, number], t: x.whenA[1] ?? x.whenB[1], level: x.c.level, right: refs(A.filter((o) => ids.has(o.id))) };
          })
      : [];
  const utility = [{ key: "op", ...U.pair(B.rounds, "op", "none") }, ...zones.map((z) => ({ key: z, ...U.pair(B.rounds, `at:${z}`, `else:${z}`) }))].map((g) => ({ key: g.key, rows: rowsOf(g.A, g.B) }));
  const read = (os: OpRound[]) => os.filter((o) => S.readable(o, 15));
  const mean = (os: OpRound[]) => Object.fromEntries(S.zones.map((z) => [z, Math.round((read(os).reduce((q, o) => q + S.around(o, 15, z), 0) / Math.max(1, read(os).length)) * 100) / 100]));
  const shape = [{ key: "op", ...U.pair(B.rounds, "op", "none") }, ...zones.map((z) => ({ key: z, ...U.pair(B.rounds, `at:${z}`, `else:${z}`) }))].map((g) => ({
    key: g.key,
    mean: read(g.A).length ? mean(g.A) : {},
    other: read(g.B).length ? mean(g.B) : {},
    rows: S.compare(g.A, g.B)
      .slice(0, 3)
      .map((x) => ({ text: x.text, a: [x.c.a.k, x.c.a.n] as [number, number], b: [x.c.b.k, x.c.b.n] as [number, number], level: x.c.level })),
  }));
  const tells = B.tells.tells;
  const entries = O.E.entries({ map: M.map.map, side: s });
  const normal = O.data.normal.rows[`${M.map.map}|${s}`];
  return {
    s,
    per: [...new Set(B.all.map((o) => o.g))].map((g) => {
      const l = B.all.filter((o) => o.g === g && o.row);
      return { g, known: l.length, won: l.filter((o) => o.r.w).length };
    }),
    normal: normal && normal[0] ? normal[1] / normal[0] : null,
    rounds,
    positions,
    findings: O.F.pick(B.findings).filter((f) => f.k >= 4).map((f) => ({ topic: f.topic, text: names(f.text), brief: names(f.brief.replace(/^Clear (.+) next, the first spot is likely empty\.$/, "After its first fight, look for it at $1 next.")), k: f.k, n: f.n, against: f.against, base: f.base, level: f.level, right: refs(f.right), wrong: refs(f.wrong) })),
    tells: tells.slice(0, 10).map((t) => ({
      kind: t.target.kind,
      cue: names(t.cue.label),
      means: t.target.kind === "location" ? `the Operator is ${t.target.short}` : t.target.short,
      zone: t.target.z ?? null,
      when: T.when(t),
      sight: t.sight,
      k: t.c.a.k,
      n: t.c.a.n,
      base: t.base,
      k0: t.c.b.k,
      n0: t.c.b.n,
      back: [t.back.k, t.back.n, t.back.k0, t.back.n0],
      level: t.c.level,
      response: t.response,
      ability: t.cue.icons.flatMap((i) => (i.k === "ability" ? [i.a] : []))[0] ?? null,
      right: refs(t.right),
      wrong: refs(t.wrong),
    })),
    tried: B.tells.tried,
    setups: B.setups.setups.slice(0, 5).map((x) => ({ name: x.name, marks: x.marks, k: x.rounds.length, of: x.of, won: x.won.length, level: x.level, typical: at.get(x.typical.id) ?? 0, weakness: x.weakness?.text ?? null, rounds: refs(x.rounds) })),
    counters: B.counters.slice(0, 4).map((c) => ({
      aim: c.aim,
      threat: c.threat,
      why: c.why,
      see: c.recognise.slice(0, 2).map((q) => ({ text: q.text, k: q.k, n: q.n })),
      answers: c.answers.slice(0, 3).map((a) => ({ text: a.text, basis: a.basis, proof: a.proof ? ([a.proof.c.a.k, a.proof.c.a.n, a.proof.c.b.k, a.proof.c.b.n] as [number, number, number, number]) : null })),
      next: c.next ? { text: c.next.text, k: c.next.k, n: c.next.n } : null,
      level: c.level,
      beat: refs(c.beat),
      held: refs(c.held),
    })),
    utility,
    shape,
    money: O.E.patterns(entries, "has")
      .filter((p) => !["def", "second"].includes(p.key))
      .slice(0, 5)
      .map((p) => ({ label: p.label, a: [p.c.a.k, p.c.a.n], b: [p.c.b.k, p.c.b.n], level: p.c.level })),
  };
}

/** One map of a team: both sides with their rounds. */
export function partOf(O: OperatorEngine, data: OpData, profile: TeamProfile, shape: MapShape): MapPart {
  const abilities: string[] = [];
  const ability = (a: string) => {
    const i = abilities.indexOf(a);
    return i < 0 ? abilities.push(a) - 1 : i;
  };
  const rows = new Map(profile.games.map((g) => [g.gid, g]));
  const map = O.M.map.map;
  return {
    map,
    name: title(map),
    shape,
    sites: O.M.map.sites.map((s) => ({ name: s.name, u: k(s.u), v: k(s.v) })),
    games: O.M.them.games.map((g) => {
      const row = rows.get(g.gid);
      return { id: g.gid, date: g.date.slice(0, 10), opp: g.opp, event: g.event, patch: data.games.find((x) => x.gid === g.gid)?.patch ?? null, score: [row?.score ?? 0, row?.oscore ?? 0] };
    }),
    sides: [sideOf(O, 0, ability), sideOf(O, 1, ability)],
    abilities,
  };
}

/** What is said over all maps: who carries it, match by match, and how likely the next one is. */
export function headOf(data: OpData, profile: TeamProfile): TeamHead {
  const who = new Map<string, Map<string, number>>();
  for (const g of data.games)
    for (const row of g.rounds)
      for (const c of row.carries)
        if (c.j < 5 && c.from === 0) {
          const m = who.get(g.players[c.j]) ?? new Map<string, number>();
          m.set(g.agents[c.j], (m.get(g.agents[c.j]) ?? 0) + 1);
          who.set(g.players[c.j], m);
        }
  const players = [...who].map(([name, m]) => ({ name, n: [...m.values()].reduce((a, b) => a + b, 0), agents: [...m].sort((a, b) => b[1] - a[1]) })).sort((a, b) => b.n - a.n);
  // their usual Operator player is one who plays now, if any of those ever had one
  const five = data.games.at(-1)?.players.slice(0, 5) ?? [];
  const main = (players.find((p) => five.includes(p.name)) ?? players[0])?.name ?? null;
  const E = createEconomy(data, main);
  const strips = data.games.map((g): Strip => ({
    g: g.gid,
    map: g.map,
    date: g.date.slice(0, 10),
    opp: g.opp,
    cells: g.rounds.map((row) => {
      const own = row.carries.filter((c) => c.j < 5);
      const start = own.filter((c) => c.from === 0);
      const lead = start.find((c) => g.players[c.j] === main) ?? start[0];
      return [row.rn, row.s, row.w, lead ? lead.how : null, own.length && !own.some((c) => c.end === "kept") ? 1 : 0];
    }),
  }));
  const odds = ([0, 1] as const).map((s) => {
    const list = E.entries({ side: s });
    const out: TeamHead["odds"][0] = {};
    for (const last of ["any", "won", "won2", "lost", "lost2"] as Streak[])
      for (const saved of ["any", "yes", "no"] as Situation["saved"][])
        for (const credits of ["any", "low", "enough", "plenty"] as Credits[]) {
          const e = E.estimate(list, { ...ANY, last, saved, credits });
          out[`${last}|${saved}|${credits}`] = [e.k, e.n, Math.round(e.rate * 1000) / 1000, Math.round(e.base * 1000) / 1000, e.dropped.join(",")];
        }
    return out;
  }) as TeamHead["odds"];
  return {
    id: data.team,
    name: data.name,
    full: profile.team.name,
    main,
    players,
    // only maps with an Operator round, so nothing is asked for that has nothing to show
    maps: [...new Set(data.games.filter((g) => g.rounds.some((row) => row.carries.some((c) => c.j < 5 && c.from === 0))).map((g) => g.map))].sort(),
    strips,
    odds,
  };
}
