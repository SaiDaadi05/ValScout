import { positionGrid, stepOf, STEP, STEPS, openFloor, type Certainty } from "./floor.ts";
import { along, clamp, clock, count, day, median, monthLong, monthOf, type Point } from "./math.ts";
import { IN_THE_OPEN } from "./names.ts";
import type { Cast, MatchData, RawRound, TeamRounds } from "./types.ts";

export type Side = "them" | "us";
/** 0 attack, 1 defense */
export type RoundSide = 0 | 1;

export interface Round extends RawRound {
  id: string;
  i: number;
  team: Side;
  T: Team;
  /** true when the round belongs to the lineup the team plays now */
  recent: boolean;
  /** key of the opening, for attack rounds */
  opening: string;
}

/** Where the season is split: from the first match of the lineup the team plays now. */
export interface Since {
  from: number;
  /** "since June 2025", always with the year: the matches can be from a past season */
  text: string;
  /** "Since June 2025" */
  label: string;
  /** "February to May 2025" */
  before: string;
}

export interface Team extends Omit<TeamRounds, "r"> {
  side: Side;
  r: Round[];
  since: Since | null;
  /** the five of the last match, then everyone else with enough rounds */
  lineup: string[];
  roster: string[];
}

export interface Spot {
  u: number;
  v: number;
  q: Certainty;
  /** seconds between the two records around this moment */
  gap: number;
}

export interface Fight {
  t: number;
  /** 1 when the team the round belongs to got the kill */
  won: 0 | 1;
  zone: string;
  callout: number;
  own: number;
  foe: number;
  weapon: string;
  from: Point;
  to: Point;
}

export interface CastRow {
  t: number;
  j: number;
  a: string;
  u: number;
  v: number;
  deg: number | null;
  r: Round;
  /** thrown by the team the round belongs to */
  own: boolean;
  player: string;
}

export interface Mix {
  n: number;
  /** rounds won by the team they belong to */
  w: number;
  planted: number;
  no: number;
  by: Record<string, number>;
}

/** An opening of the attack, by one rule anyone can repeat: where three or more stand at 1:20. */
export interface Opening {
  key: string;
  name: string;
  about: string;
  zone?: string;
}

const LAST = 20;

/** Splits the matches where the lineup changed: walks back while at least four of the agents and three of the players match. */
function splitSeason(t: TeamRounds): Since | null {
  const n = t.games.length;
  if (n < 4) return null;
  const five = t.games.map((_, g) => {
    const r = t.r.find((x) => x.g === g)!;
    return { agents: r.ag.slice(0, 5), players: r.pn.slice(0, 5) };
  });
  const last = five[n - 1];
  let from = n - 1;
  while (from > 0) {
    const g = five[from - 1];
    if (g.agents.filter((a) => last.agents.includes(a)).length < 4 || g.players.filter((p) => last.players.includes(p)).length < 3) break;
    from--;
  }
  // one agent swap in one match is not a new lineup, and one lineup all year leaves nothing to compare with
  if (from === 0 || n - from < 3) from = Math.max(1, n - Math.max(3, Math.min(5, Math.round(n / 3))));
  const d = t.games[from].date;
  const prev = t.games[from - 1].date;
  const first = t.games[0].date;
  const year = (date: string) => date.slice(0, 4);
  const when = `${prev.slice(0, 7) === d.slice(0, 7) ? day(d) : monthLong(d)} ${year(d)}`;
  const a = `${monthLong(first)}${year(first) === year(prev) ? "" : ` ${year(first)}`}`;
  const b = `${monthLong(prev)} ${year(prev)}`;
  return { from, text: `since ${when}`, label: `Since ${when}`, before: first.slice(0, 7) === prev.slice(0, 7) ? `In ${b}` : `${a} to ${b}` };
}

export function createModel(data: MatchData) {
  const { map, abilities, weapons } = data;
  const floor = openFloor(map);
  const names = map.names;
  const mpu = map.mpu;
  const sites = map.sites.map((s) => s.name).sort();
  /** Zones worth reading. A site with no approach of its own, like B on Haven, is reached through the others and left out. */
  const zones = [sites[0], "Mid", ...sites.slice(1)].filter((z) =>
    z === "Mid" ? map.reg.filter((r) => r === z).length > 1 : names.some((n) => n.startsWith(`${z} `) && n !== `${z} Site`),
  );
  function zoneCenter(z: string): Point {
    const s = map.sites.find((x) => x.name === z);
    if (s) return [s.u, s.v];
    if (z === "Spawn") return map.spawn.attacker;
    const of = map.cen.filter((_, i) => map.reg[i] === z);
    if (!of.length) return [0.5, 0.5];
    return [of.reduce((a, c) => a + c[0], 0) / of.length, of.reduce((a, c) => a + c[1], 0) / of.length];
  }
  const siteCallout = Object.fromEntries(sites.map((s) => [s, names.indexOf(`${s} Site`)]));

  const openings: Opening[] = [
    ...zones.map((z) => ({ key: z, name: `${z} heavy`, about: `Three or more ${z === "Mid" ? "in Mid" : `around ${z}`} at 1:20`, zone: z })),
    { key: "spread", name: "Spread", about: "No three together at 1:20" },
    { key: "over", name: "Over by 1:20", about: "Planted or finished before 1:20" },
  ];

  const team = (t: TeamRounds, side: Side): Team => {
    const since = splitSeason(t);
    const last = t.r[t.r.length - 1];
    // the opponent as it last played this map, our own team as it plays now
    const lineup = side === "us" || !last ? t.five.map((p) => p.name) : last.pn.slice(0, 5);
    const others = count(
      t.r.flatMap((r) => r.pn.slice(0, 5)),
      (p) => p,
    )
      .filter(([p, n]) => !lineup.includes(p) && n >= 20)
      .map(([p]) => p);
    const T: Team = { ...t, side, since, lineup, roster: [...lineup, ...others], r: [] };
    T.r = t.r.map((r, i) => ({ ...r, i, id: `${side === "them" ? "th" : "us"}${i}`, team: side, T, recent: since ? r.g >= since.from : true, opening: "" }));
    return T;
  };
  const them = team(data.them, "them");
  const us = team(data.us, "us");

  // ---- where everyone was
  const grids = new Map<string, ReturnType<typeof positionGrid>>();
  const gridOf = (r: Round) => {
    let g = grids.get(r.id);
    if (!g) grids.set(r.id, (g = positionGrid(r, floor)));
    return g;
  };
  /** Callout and certainty of one player at one step of the 2.5 s grid. */
  function cell(r: Round, step: number, j: number): { c: number; q: Certainty } | null {
    if (step < 0 || step >= STEPS) return null;
    const x = gridOf(r).cells[step * 10 + j];
    return x < 0 ? null : { c: x % floor.count, q: Math.floor(x / floor.count) as Certainty };
  }
  const calloutOf = (r: Round, t: number, j: number) => cell(r, stepOf(t), j)?.c ?? -1;
  const zoneOf = (r: Round, t: number, j: number): string | null => {
    const c = calloutOf(r, t, j);
    return c < 0 ? null : map.reg[c];
  };
  const spotOf = (r: Round, t: number, j: number): string | null => {
    const c = calloutOf(r, t, j);
    return c < 0 ? null : names[c];
  };
  const aliveAt = (r: Round, j: number, t: number) => !r.K.some((k) => k[2] === j && k[0] <= t);
  const OWN = [0, 1, 2, 3, 4];
  const FOE = [5, 6, 7, 8, 9];
  /** The attackers of a round, whichever team they are on. */
  const attackers = (r: Round) => (r.s === 0 ? OWN : FOE);
  const defenders = (r: Round) => (r.s === 0 ? FOE : OWN);

  const lines = new Map<string, Point[]>();
  /** Where a player is at any second, and how that is known. Gaps are walked along the floor, never through walls. */
  function at(r: Round, j: number, t: number): Spot | null {
    const s = r.S[j];
    const n = s.length;
    if (!n || !aliveAt(r, j, t - 0.01)) return null;
    if (t <= s[0]) return { u: s[1], v: s[2], q: s[0] - t <= 1.5 ? 0 : 2, gap: s[0] - t };
    if (t >= s[n - 3]) return { u: s[n - 2], v: s[n - 1], q: t - s[n - 3] <= 1.5 ? 0 : 2, gap: t - s[n - 3] };
    let lo = 0;
    let hi = n / 3 - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (s[m * 3] <= t) lo = m;
      else hi = m;
    }
    const [t0, t1] = [s[lo * 3], s[hi * 3]];
    const gap = t1 - t0;
    const key = `${r.id}|${j}|${lo}`;
    let line = lines.get(key);
    if (!line) {
      const a: Point = [s[lo * 3 + 1], s[lo * 3 + 2]];
      const b: Point = [s[hi * 3 + 1], s[hi * 3 + 2]];
      line = gap > 1.6 ? floor.route(a, b) : [a, b];
      lines.set(key, line);
    }
    const [u, v] = along(line, (t - t0) / (gap || 1));
    return { u, v, q: Math.min(t - t0, t1 - t) <= 1.5 ? 0 : gap <= 6 ? 1 : 2, gap };
  }
  const meters = (a: { u: number; v: number }, b: { u: number; v: number }) => Math.hypot(a.u - b.u, a.v - b.v) * mpu;

  /** Attackers around a zone at second t. */
  const near = (r: Round, t: number, z: string) => attackers(r).filter((j) => zoneOf(r, t, j) === z).length;
  const nearDef = (r: Round, t: number, z: string) => defenders(r).filter((j) => zoneOf(r, t, j) === z).length;

  const views = new Map<string, Uint8Array>();
  /** For every callout and attacker: the first step at which a living defender had a clear line within 50 m, 255 for never. */
  function viewOf(r: Round) {
    let out = views.get(r.id);
    if (out) return out;
    out = new Uint8Array(floor.count * 5).fill(255);
    const { cells, uv } = gridOf(r);
    const A = attackers(r);
    const D = defenders(r);
    for (let i = 0; i < STEPS; i++) {
      for (let k = 0; k < 5; k++) {
        const x = cells[i * 10 + A[k]];
        if (x < 0 || x >= floor.count * 2) continue;
        const slot = (x % floor.count) * 5 + k;
        if (out[slot] !== 255) continue;
        const p = (i * 10 + A[k]) * 2;
        for (const d of D) {
          const y = cells[i * 10 + d];
          if (y < 0 || y >= floor.count * 2) continue;
          const o = (i * 10 + d) * 2;
          if (Math.hypot(uv[p] - uv[o], uv[p + 1] - uv[o + 1]) * mpu <= 50 && floor.clearLine(uv[p], uv[p + 1], uv[o], uv[o + 1])) {
            out[slot] = i;
            break;
          }
        }
      }
    }
    views.set(r.id, out);
    return out;
  }
  /**
   * Attackers around a zone that a defender could have had in view by second t. Smokes, height and where people look
   * are not in the data, so this is the most they could know.
   */
  function inView(r: Round, t: number, z: string) {
    const v = viewOf(r);
    const s = stepOf(t);
    let n = 0;
    for (let k = 0; k < 5; k++) {
      for (let c = 0; c < floor.count; c++) {
        if ((z === "*" || map.reg[c] === z) && v[c * 5 + k] <= s) {
          n++;
          break;
        }
      }
    }
    return n;
  }
  /** In how many of these rounds a defender had a clear line, by then, to an attacker standing on one of these callouts. */
  function lineTo(rs: Round[], callouts: string[], t: number) {
    const ids = callouts.map((c) => names.indexOf(c));
    const s = stepOf(t);
    return rs.filter((r) => {
      const v = viewOf(r);
      return ids.some((c) => c >= 0 && [0, 1, 2, 3, 4].some((k) => v[c * 5 + k] <= s));
    }).length;
  }

  /** The round is still open: not planted and not over. */
  const live = (r: Round, t: number) => (r.pt === null || r.pt > t) && r.dur > t;
  for (const r of [...them.r, ...us.r]) {
    if (r.s === 0)
      r.opening = !live(r, LAST)
        ? "over"
        : (zones.filter((z) => z !== "Mid").find((z) => near(r, LAST, z) >= 3) ?? (zones.includes("Mid") && near(r, LAST, "Mid") >= 3 ? "Mid" : "spread"));
  }

  const fights = new Map<string, Fight | null>();
  /** The first fight, always before the plant: a fight after it says nothing about where they go. */
  function fight(r: Round): Fight | null {
    const had = fights.get(r.id);
    if (had !== undefined) return had;
    const k = r.K[0];
    let f: Fight | null = null;
    if (k && (r.pt === null || k[0] < r.pt)) {
      const own = k[1] < 5;
      const mid: Point = [(k[4] + k[6]) / 2, (k[5] + k[7]) / 2];
      const callout = floor.calloutAt(...mid);
      f = {
        t: k[0],
        won: own ? 1 : 0,
        zone: map.reg[callout],
        callout,
        own: own ? k[1] : k[2],
        foe: own ? k[2] : k[1],
        weapon: weapons[k[3]],
        from: [k[4], k[5]],
        to: [k[6], k[7]],
      };
    }
    fights.set(r.id, f);
    return f;
  }

  const hits = new Map<string, { t: number; z: string } | null>();
  /** First moment two attackers stand on a site. */
  function firstHit(r: Round) {
    const had = hits.get(r.id);
    if (had !== undefined) return had;
    let out: { t: number; z: string } | null = null;
    const A = attackers(r);
    for (let t = STEP; !out && t <= Math.min(95, r.dur); t += STEP) {
      const z = sites.find((s) => A.filter((j) => calloutOf(r, t, j) === siteCallout[s] && aliveAt(r, j, t)).length >= 2);
      if (z) out = { t, z };
    }
    hits.set(r.id, out);
    return out;
  }

  function mix(rs: Round[]): Mix {
    const by = Object.fromEntries(sites.map((s) => [s, 0]));
    let no = 0;
    let w = 0;
    for (const r of rs) {
      if (r.site && r.site in by) by[r.site]++;
      else no++;
      w += r.w;
    }
    return { n: rs.length, w, planted: rs.length - no, no, by };
  }
  /** The site most of these rounds end on. */
  const topSite = (m: Mix) => [...sites].sort((a, b) => m.by[b] - m.by[a])[0];

  const abilityOf = (c: Cast) => abilities[c[2]][0];
  function casts(rs: Round[], keep: (c: CastRow) => boolean = () => true): CastRow[] {
    const out: CastRow[] = [];
    for (const r of rs) {
      for (const c of r.C) {
        const x: CastRow = { t: c[0], j: c[1], a: abilities[c[2]][0], u: c[3], v: c[4], deg: c[5], r, own: c[1] < 5, player: r.pn[c[1]] };
        if (keep(x)) out.push(x);
      }
    }
    return out;
  }
  const abilityAgent = (a: string) => abilities.find((x) => x[0] === a)?.[2] ?? "";
  /** Could the other side have seen this ability? Smokes always, the rest when someone had a clear line to where it landed. */
  function castSeen(c: CastRow) {
    if (IN_THE_OPEN.has(c.a)) return true;
    const { cells, uv } = gridOf(c.r);
    const s = stepOf(c.t);
    return (c.own ? FOE : OWN).some((j) => {
      const x = cells[s * 10 + j];
      const o = (s * 10 + j) * 2;
      return x >= 0 && x < floor.count * 2 && floor.clearLine(c.u, c.v, uv[o], uv[o + 1]);
    });
  }
  const spent = (r: Round, t: number, who: 0 | 5 = 0) => r.C.filter((c) => c[1] >= who && c[1] < who + 5 && c[0] >= 0 && c[0] <= t).length;

  /** The zone most of these players are around. */
  function crowd(r: Round, t: number, js = attackers(r)): { z: string; n: number } | null {
    const top = count(js, (j) => {
      const z = zoneOf(r, t, j);
      return z === "Spawn" ? null : z;
    })[0];
    return top ? { z: top[0], n: top[1] } : null;
  }

  // ---- names
  const roundName = (r: Round) => {
    const g = r.T.games[r.g];
    return `${g.opp}, ${day(g.date)}, round ${r.rn}`;
  };
  /** Short name of a round. The month is added when the same opponent was met more than once. */
  const roundTag = (r: Round) => {
    const g = r.T.games[r.g];
    const twice = r.T.games.filter((x) => x.opp === g.opp).length > 1;
    return `${g.opp}${twice ? ` ${monthOf(g.date)}` : ""} R${r.rn}`;
  };
  const byId = (id: string): Round | undefined => (id.startsWith("us") ? us : them).r[+id.slice(2)];
  const openingName = (key: string) => openings.find((o) => o.key === key)?.name ?? "";
  /** The agent a player had last on this map, or last anywhere when they never played it. */
  const agentNow = (T: Team, player: string) => {
    for (let i = T.r.length - 1; i >= 0; i--) {
      const j = T.r[i].pn.indexOf(player);
      if (j >= 0 && j < 5) return T.r[i].ag[j];
    }
    return T.five.find((p) => p.name === player)?.agent ?? "";
  };
  const agentMost = (T: Team, player: string) =>
    count(T.r, (r) => {
      const j = r.pn.indexOf(player);
      return j >= 0 && j < 5 ? r.ag[j] : null;
    })[0]?.[0] ?? "";

  // ---- chance to win, from time, players alive, the spike and the loadout gap. Logistic, fitted on 6,832 pro rounds.
  const WEIGHTS = [-0.00121, 0.60679, 1.27932, 0.27472, 0.11909, 0.26663, -1.01956, 1.12973, -0.85433, 0.22516, 1.16332];
  function attackChance(t: number, a: number, d: number, planted: boolean, plant: number, loadout: number) {
    const lead = a - d;
    const p = planted ? 1 : 0;
    const time = clamp(t, 0, 100) / 100;
    const x = [
      1,
      lead,
      lead / Math.max(1, Math.min(a, d)),
      p,
      p * lead,
      p ? 0 : time,
      p ? 0 : time ** 3,
      p ? Math.min(45, t - plant) / 45 : 0,
      a === 0 && !p ? 1 : 0,
      d === 0 ? 1 : 0,
      loadout,
    ];
    return 1 / (1 + Math.exp(-x.reduce((s, v, i) => s + v * WEIGHTS[i], 0)));
  }
  /** Chance that the team the round belongs to wins it, at second t. */
  function chance(r: Round, t: number) {
    let own = 5;
    let foe = 5;
    for (const k of r.K) {
      if (k[0] > t) continue;
      if (k[2] < 5) own--;
      else foe--;
    }
    const planted = r.pt !== null && r.pt <= t;
    return r.s === 0 ? attackChance(t, own, foe, planted, r.pt ?? 0, r.lv) : 1 - attackChance(t, foe, own, planted, r.pt ?? 0, -r.lv);
  }

  return {
    data,
    map,
    floor,
    names,
    mpu,
    sites,
    zones,
    openings,
    them,
    us,
    abilities,
    weapons,
    zoneCenter,
    siteCallout,
    cell,
    calloutOf,
    zoneOf,
    spotOf,
    aliveAt,
    attackers,
    defenders,
    at,
    meters,
    near,
    nearDef,
    inView,
    lineTo,
    live,
    fight,
    firstHit,
    mix,
    topSite,
    casts,
    abilityOf,
    abilityAgent,
    castSeen,
    spent,
    crowd,
    roundName,
    roundTag,
    byId,
    openingName,
    agentNow,
    agentMost,
    chance,
    clock,
    median,
  };
}
export type Model = ReturnType<typeof createModel>;
