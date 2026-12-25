/**
 * What a team does on this map, from recorded rounds, in the board's own callouts. Only positions
 * that were recorded within a few seconds count; estimated ones are left out of every number here.
 */
import type { CastRow, Fight, Model, Round, RoundSide } from "../playcall/model.ts";
import { count, median } from "../playcall/math.ts";
import type { P } from "./geo.ts";
import { type PlanMap, calloutAt } from "./maps.ts";
import type { AgentObj, Plan, Team } from "./types.ts";
import { nextId } from "./edit.ts";

/** 0 attack, 1 defense in the match data. */
export const sideOf = (t: Team): RoundSide => (t === "atk" ? 0 : 1);
export const other = (t: Team): Team => (t === "atk" ? "def" : "atk");
const OWN = [0, 1, 2, 3, 4];

export interface At {
  r: Round;
  j: number;
  u: number;
  v: number;
}
/** Recorded spots of a team at a second, estimated ones left out. */
export function spotsAt(M: Model, rs: readonly Round[], t: number, who?: string | null): At[] {
  const out: At[] = [];
  for (const r of rs) {
    if (t > r.dur) continue;
    for (const j of OWN) {
      if (who && r.pn[j] !== who) continue;
      const p = M.at(r, j, t);
      if (p && p.q < 2) out.push({ r, j, u: p.u, v: p.v });
    }
  }
  return out;
}

export interface Usual {
  name: string;
  agent: string;
  callout: string;
  /** a spot one of them really stood on, the middle one of the callout */
  u: number;
  v: number;
  /** rounds in that callout */
  rs: Round[];
  /** rounds with a recorded spot at this second */
  of: Round[];
  /** the next callouts, for the list */
  rest: { callout: string; n: number }[];
}
/** The callout each player of the five stands in most often at a second of the round. */
export function usualAt(M: Model, m: PlanMap, rs: readonly Round[], t: number, names: readonly string[]): Usual[] {
  const all = spotsAt(M, rs, t);
  return names.flatMap((name): Usual[] => {
    const mine = all.filter((x) => x.r.pn[x.j] === name).map((x) => ({ ...x, at: calloutAt(m, x.u, x.v) }));
    if (!mine.length) return [];
    const by = count(mine, (x) => x.at);
    const [callout] = by[0];
    const here = mine.filter((x) => x.at === callout);
    const [mu, mv] = [median(here.map((x) => x.u))!, median(here.map((x) => x.v))!];
    const mid = here.reduce((a, b) => (Math.hypot(a.u - mu, a.v - mv) <= Math.hypot(b.u - mu, b.v - mv) ? a : b));
    // the agent they are on in the newest of these rounds
    const last = mine.reduce((a, b) => (a.r.i > b.r.i ? a : b));
    return [{ name, agent: last.r.ag[last.j], callout, u: mid.u, v: mid.v, rs: here.map((x) => x.r), of: mine.map((x) => x.r), rest: by.slice(1, 3).map(([c, n]) => ({ callout: c, n })) }];
  });
}

/** Puts names on the areas around a site: everything whose callout starts with its letter. */
export const around = (callout: string, site: string) => callout.startsWith(`${site} `);

/** How many of the five are around a site at a second, over the rounds where all living players were recorded. */
export function crowdAt(M: Model, m: PlanMap, rs: readonly Round[], t: number, site: string): { of: Round[]; by: Map<number, Round[]> } {
  const of: Round[] = [];
  const by = new Map<number, Round[]>();
  for (const r of rs) {
    if (t > r.dur) continue;
    let n = 0;
    let known = true;
    for (const j of OWN) {
      if (!M.aliveAt(r, j, t)) continue;
      const p = M.at(r, j, t);
      if (!p || p.q === 2) {
        known = false;
        break;
      }
      if (around(calloutAt(m, p.u, p.v), site)) n++;
    }
    if (!known) continue;
    of.push(r);
    by.set(n, [...(by.get(n) ?? []), r]);
  }
  return { of, by };
}

export interface Group<T> {
  key: string;
  u: number;
  v: number;
  rs: Round[];
  items: T[];
}
/** Utility a team uses in a stretch of the round, by ability and the callout it is thrown from. */
export function usedAt(M: Model, m: PlanMap, rs: readonly Round[], from: number, to: number, who?: string | null): (Group<CastRow> & { a: string; callout: string; player: string })[] {
  const groups = new Map<string, CastRow[]>();
  for (const c of M.casts(rs as Round[], (c) => c.own && c.t >= from && c.t < to && (!who || c.player === who))) {
    const k = `${c.a}|${calloutAt(m, c.u, c.v)}`;
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  return [...groups]
    .map(([key, items]) => ({
      key,
      a: items[0].a,
      callout: key.split("|")[1],
      player: count(items, (c) => c.player)[0][0],
      u: median(items.map((c) => c.u))!,
      v: median(items.map((c) => c.v))!,
      rs: [...new Set(items.map((c) => c.r))],
      items,
    }))
    .sort((a, b) => b.rs.length - a.rs.length);
}

export interface First extends Fight {
  r: Round;
  /** where their own player stood */
  own2: P;
  callout2: string;
}
/** First kill of every round, on the opponent's own spot. */
export function firstFights(M: Model, m: PlanMap, rs: readonly Round[]): First[] {
  return rs.flatMap((r) => {
    const f = M.fight(r);
    if (!f) return [];
    // `from` is always the killer
    const own2: P = f.won ? [f.from[0], f.from[1]] : [f.to[0], f.to[1]];
    return [{ ...f, r, own2, callout2: calloutAt(m, own2[0], own2[1]) }];
  });
}

/** Rounds that end on each site, and how many of those the team won. */
export function endings(M: Model, rs: readonly Round[]): { site: string | null; rs: Round[]; won: Round[] }[] {
  return [...M.sites, null].map((site) => {
    const here = rs.filter((r) => (r.site ?? null) === site);
    return { site, rs: here, won: here.filter((r) => r.w) };
  });
}

export interface Hit {
  r: Round;
  t: number;
}
/** Rounds in which a site is hit, with the second two attackers first stand on it. */
export const hitsOn = (M: Model, rs: readonly Round[], site: string): Hit[] =>
  rs.flatMap((r) => {
    const h = M.firstHit(r);
    return h && h.z === site ? [{ r, t: h.t }] : [];
  });
/** How long after the hit each of their other players is around the site, over all hits: middle value and rounds. */
export function helpAfter(M: Model, m: PlanMap, hits: readonly Hit[], site: string, span = 25): { n: number; seconds: number | null; rounds: number }[] {
  const per = hits.map(({ r, t }) => {
    const there = OWN.filter((j) => {
      const p = M.at(r, j, t);
      return !!p && around(calloutAt(m, p.u, p.v), site);
    }).length;
    const came: number[] = [];
    for (const j of OWN) {
      const p = M.at(r, j, t);
      if (!p || around(calloutAt(m, p.u, p.v), site)) continue;
      for (let s = 1; s <= span; s++) {
        const q = M.at(r, j, t + s);
        if (!q) break;
        if (q.q < 2 && around(calloutAt(m, q.u, q.v), site)) {
          came.push(s);
          break;
        }
      }
    }
    return { there, came: came.sort((a, b) => a - b) };
  });
  return [1, 2, 3].map((n) => {
    const s = per.map((x) => x.came[n - 1]).filter((x) => x !== undefined);
    return { n, seconds: median(s), rounds: s.length };
  });
}

/** Puts a team's usual spots on a page: each player once, marked with how often it was so. */
export function putUsual(p: Plan, pageId: string, m: PlanMap, team: Team, usual: readonly Usual[]): Plan {
  let id = nextId(p);
  const made = usual.map((x): AgentObj => {
    const [wx, wy] = m.tf.boxToWorld([x.u * 1000, x.v * 1000]);
    return { kind: "agent", id: id++, team, agent: x.agent, name: x.name, x: wx, y: wy, yaw: m.tf.mapHeadingToYaw(team === "def" ? 180 : 0), moves: [], looks: [], basis: "habit", often: [x.rs.length, x.of.length] };
  });
  const names = new Set(made.map((o) => o.name));
  return {
    ...p,
    rosters: { ...p.rosters, [team]: made.map((o) => ({ agent: o.agent, name: o.name })) },
    // the ones staff placed by hand make way only for the same player
    pages: p.pages.map((g) => (g.id === pageId ? { ...g, objs: [...g.objs.filter((o) => !(o.kind === "agent" && o.team === team && (o.basis === "habit" || names.has(o.name)))), ...made] } : g)),
  };
}
