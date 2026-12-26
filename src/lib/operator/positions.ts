import { count, median } from "../playcall/math.ts";
import type { Model } from "../playcall/model.ts";
import type { Holders, OpRound } from "./ownership.ts";
import type { Carry } from "./types.ts";

/** The part of a round a view looks at: seconds after the barrier drop, or around the hit on a site or the plant. */
export interface Span {
  from: number;
  to: number;
  of?: "hit" | "plant";
}
/** Where the Operator opens: the longest stay between 1:35 and 1:20. Everything else that says "opens" means this. */
export const OPENING: Span = { from: 5, to: 20 };
export const SPANS: { key: string; label: string; span: Span }[] = [
  { key: "open", label: "Opening", span: OPENING },
  { key: "all", label: "Whole round", span: { from: 0, to: 100 } },
  { key: "5", label: "First 5 s", span: { from: 0, to: 5 } },
  { key: "10", label: "First 10 s", span: { from: 0, to: 10 } },
  { key: "15", label: "First 15 s", span: { from: 0, to: 15 } },
  { key: "20", label: "First 20 s", span: { from: 0, to: 20 } },
  { key: "30", label: "First 30 s", span: { from: 0, to: 30 } },
  { key: "mid", label: "Middle of the round", span: { from: 30, to: 60 } },
  { key: "late", label: "Late", span: { from: 60, to: 100 } },
  { key: "hit", label: "Site hit", span: { from: -5, to: 10, of: "hit" } },
  { key: "plant", label: "After the plant", span: { from: 0, to: 20, of: "plant" } },
];

export type Layer = "stand" | "fight" | "kill" | "death" | "won" | "lost" | "after" | "turn" | "plant" | "pickup" | "save";
export const LAYERS: { key: Layer; label: string; about: string }[] = [
  { key: "stand", label: "Where they stand", about: "The spot they spend most of this time at, once per round" },
  { key: "fight", label: "First contact", about: "Where they stood when they first hit somebody or were hit. Misses are not in the feed" },
  { key: "won", label: "Contact won", about: "They hit first" },
  { key: "lost", label: "Contact lost", about: "They were hit or killed first" },
  { key: "kill", label: "Kills", about: "Where they stood for every kill with the Operator, and where the other player died" },
  { key: "death", label: "Deaths", about: "Where they died with the Operator in hand" },
  { key: "after", label: "10 s after contact", about: "Where they stand 10 seconds after the first contact, if they live" },
  { key: "turn", label: "Changed area", about: "Where they ended up when they left the part of the map they opened in" },
  { key: "plant", label: "With the spike down", about: "Where they stand 8 seconds after the plant" },
  { key: "pickup", label: "Pick-ups", about: "Where an Operator was taken off the ground during the round" },
  { key: "save", label: "Saves", about: "Where they were at the end of a lost round with the Operator still in hand" },
];

/** One thing in one round, at one spot. */
export interface Mark {
  o: OpRound;
  c: Carry;
  t: number;
  u: number;
  v: number;
  /** 0 recorded, 1 between two close records */
  q: number;
  /** where a kill or a contact points to. An engagement, never the angle they were holding */
  to?: [number, number];
  /** it went their way: a hit, a kill, or for a stand the round */
  good: boolean;
}

/** Rounds with the carrier around one spot. */
export interface Group {
  u: number;
  v: number;
  marks: Mark[];
  /** the callout most of them are on */
  callout: number;
}

/** How long somebody stands still to count as having settled. */
const STEP = 1;

export function createPositions(M: Model, H: Holders) {
  /** The seconds a span covers in one round, or null when the round has no such moment. */
  function window(o: OpRound, s: Span): [number, number] | null {
    const zero = s.of === "hit" ? (M.firstHit(o.r)?.t ?? null) : s.of === "plant" ? o.r.pt : 0;
    if (zero === null) return null;
    const a = Math.max(0, zero + s.from);
    const b = Math.min(o.r.dur, zero + s.to);
    return b > a || (b === a && s.from === s.to) ? [a, b] : null;
  }

  /** Every recorded second of a carrier inside a span. */
  function track(o: OpRound, c: Carry, s: Span) {
    const w = window(o, s);
    if (!w) return [];
    const [a, b] = [Math.max(w[0], c.from), Math.min(w[1], H.endOf(o, c))];
    const out: { t: number; u: number; v: number; q: number; callout: number }[] = [];
    for (let t = a; t <= b + 0.01; t += STEP) {
      const p = H.spot(o, c, t);
      if (p) out.push({ t, u: p.u, v: p.v, q: p.q, callout: H.callout(p) });
    }
    return out;
  }

  /** The one spot that stands for a carrier's time in a span: where the longest stay was. */
  function stay(o: OpRound, c: Carry, s: Span): Mark | null {
    const path = track(o, c, s);
    if (!path.length) return null;
    let best = path[0];
    let most = -1;
    for (const p of path) {
      const n = path.filter((q) => M.meters(p, q) <= 4).length;
      if (n > most) {
        most = n;
        best = p;
      }
    }
    return { o, c, t: best.t, u: best.u, v: best.v, q: best.q, good: !!o.r.w };
  }

  const opened = new Map<Carry, Mark | null>();
  /** The spot a carrier opens at, or null when no record says where they were. */
  function opening(o: OpRound, c: Carry): Mark | null {
    let m = opened.get(c);
    if (m === undefined) opened.set(c, (m = stay(o, c, OPENING)));
    return m;
  }
  const openingCallout = (o: OpRound, c: Carry) => {
    const p = opening(o, c);
    return p ? H.callout(p) : -1;
  };
  const openingZone = (o: OpRound, c: Carry) => {
    const p = opening(o, c);
    return p ? H.zone(p) : null;
  };
  const zoneAt = (o: OpRound, c: Carry, t: number) => {
    const p = H.spot(o, c, t);
    return p ? H.zone(p) : null;
  };
  /** Zones their Operators open in. Null when no spot is recorded. */
  function zones(o: OpRound): string[] | null {
    const z = o.start.map((c) => openingZone(o, c)).filter((x): x is string => x !== null);
    return z.length ? [...new Set(z)] : null;
  }

  const inside = (o: OpRound, t: number, s: Span) => {
    const w = window(o, s);
    return !!w && t >= w[0] - 0.01 && t <= w[1] + 0.01;
  };

  /** Everything of one kind in these rounds. `player` keeps one carrier, otherwise every carrier counts. */
  function marks(os: OpRound[], layer: Layer, span: Span, player?: string | null): Mark[] {
    const out: Mark[] = [];
    for (const o of os) {
      const list = layer === "pickup" ? o.own.filter((c) => c.from > 0) : layer === "stand" || layer === "turn" ? o.start : o.own;
      for (const c of list) {
        if (player && H.name(o, c) !== player) continue;
        if (layer === "stand") {
          const m = stay(o, c, span);
          if (m) out.push(m);
        } else if (layer === "fight" || layer === "won" || layer === "lost") {
          const x = H.contact(o, c);
          if (x && inside(o, x.t, span) && (layer === "fight" || x.won === (layer === "won"))) out.push({ o, c, t: x.t, u: x.u, v: x.v, q: 0, to: x.to ?? undefined, good: x.won });
        } else if (layer === "kill") {
          for (const s of H.shotsOf(o, c)) if (s.killed && s.from && inside(o, s.t, span)) out.push({ o, c, t: s.t, u: s.from[0], v: s.from[1], q: 0, to: s.to ?? undefined, good: true });
        } else if (layer === "death") {
          const k = c.end === "died" ? o.r.K.find((x) => x[2] === c.j) : undefined;
          if (k && inside(o, k[0], span)) out.push({ o, c, t: k[0], u: k[6], v: k[7], q: 0, to: [k[4], k[5]], good: false });
        } else if (layer === "after") {
          const x = H.contact(o, c);
          if (!x || !inside(o, x.t, span) || H.endOf(o, c) < x.t + 10) continue;
          const p = H.spot(o, c, x.t + 10);
          if (p) out.push({ o, c, t: x.t + 10, u: p.u, v: p.v, q: p.q, good: x.won });
        } else if (layer === "turn") {
          const z = openingZone(o, c);
          const m = z && track(o, c, span).find((p, i, a) => p.t > OPENING.to && M.map.reg[p.callout] !== z && a[i + 4] && M.map.reg[a[i + 4].callout] === M.map.reg[p.callout]);
          if (m) out.push({ o, c, t: m.t, u: m.u, v: m.v, q: m.q, good: !!o.r.w });
        } else if (layer === "plant") {
          if (o.r.pt === null || !H.holds(o, c, o.r.pt + 8)) continue;
          const p = H.spot(o, c, o.r.pt + 8);
          if (p) out.push({ o, c, t: o.r.pt + 8, u: p.u, v: p.v, q: p.q, good: !!o.r.w });
        } else if (layer === "pickup") {
          const p = c.got;
          if (p && inside(o, c.from, span)) out.push({ o, c, t: c.from, u: p[0], v: p[1], q: 0, good: true });
        } else if (layer === "save") {
          if (c.end !== "kept" || o.r.w) continue;
          const p = H.spot(o, c, o.r.dur);
          if (p) out.push({ o, c, t: o.r.dur, u: p.u, v: p.v, q: p.q, good: false });
        }
      }
    }
    return out;
  }

  /** Which layers have anything to show for these rounds over the whole round. */
  const available = (os: OpRound[], player?: string | null) => LAYERS.filter((l) => marks(os, l.key, { from: 0, to: 200 }, player).length > 0).map((l) => l.key);

  const roundsIn = (list: Mark[]) => new Set(list.map((m) => m.o.id)).size;

  /** Groups marks that lie within `reach` metres of a common middle, the fullest first. */
  function groups(list: Mark[], reach = 7, least = 2, most = 7): Group[] {
    let left = list;
    const out: Group[] = [];
    while (out.length < most) {
      let best: Mark[] = [];
      for (const p of left) {
        const q = left.filter((x) => M.meters(p, x) <= reach);
        if (q.length > best.length) best = q;
      }
      if (best.length < least) break;
      out.push({
        u: best.reduce((s, x) => s + x.u, 0) / best.length,
        v: best.reduce((s, x) => s + x.v, 0) / best.length,
        marks: best,
        callout: +count(best, (m) => String(H.callout(m)))[0][0],
      });
      const taken = new Set(best);
      left = left.filter((x) => !taken.has(x));
    }
    return out;
  }

  /** Rounds per callout, the most used first. */
  const areas = (list: Mark[]) =>
    [...new Set(list.map((m) => H.callout(m)))]
      .map((callout) => {
        const own = list.filter((m) => H.callout(m) === callout);
        return { callout, marks: own, n: roundsIn(own) };
      })
      .sort((a, b) => b.n - a.n);

  /** Everything worth knowing about the rounds in which a carrier stood somewhere, from the marks that put them there. */
  function inspect(list: Mark[], eligible: OpRound[], here: (p: { u: number; v: number }) => boolean) {
    const visits = list.flatMap((m) => {
      const path: { t: number; here: boolean; u: number; v: number }[] = [];
      for (let t = m.c.from; t <= H.endOf(m.o, m.c) + 0.01; t += STEP) {
        const p = H.spot(m.o, m.c, t);
        if (p) path.push({ t, here: here(p), u: p.u, v: p.v });
      }
      // the stay around the mark, with gaps of up to three seconds
      let a = m.t;
      let b = m.t;
      for (let i = path.findIndex((p) => p.t >= m.t); i >= 0; i--) {
        if (path[i].here) a = Math.min(a, path[i].t);
        else if (a - path[i].t > 3) break;
      }
      for (const p of path) {
        if (p.t < m.t) continue;
        if (p.here) b = Math.max(b, p.t);
        else if (p.t - b > 3) break;
      }
      const end = H.endOf(m.o, m.c);
      const left = b < end - 3;
      const next = left ? path.find((p) => p.t >= Math.min(end - 0.5, b + 8)) : undefined;
      return [{ m, a, b, left, next: next ? H.callout(next) : null }];
    });
    const mates = visits.map(({ m, a, b }) => {
      const t = (a + Math.min(b, a + 10)) / 2;
      const me = H.spot(m.o, m.c, t);
      return [0, 1, 2, 3, 4].flatMap((j) => {
        if (j === m.c.j || !me) return [];
        const p = M.at(m.o.r, j, t);
        return p && p.q <= 1 ? [{ name: m.o.r.pn[j], d: M.meters(me, p) }] : [];
      });
    });
    const near = visits.flatMap(({ m, a, b }) => {
      const x = H.contact(m.o, m.c);
      const until = Math.min(b, x?.t ?? b) + 2;
      const seen = new Set<string>();
      return M.casts([m.o.r], (q) => q.own && q.j !== m.c.j && q.t >= a - 6 && q.t <= until).flatMap((q) => {
        const me = H.spot(m.o, m.c, Math.max(0, q.t));
        if (!me || M.meters(me, q) > 20 || seen.has(q.a)) return [];
        seen.add(q.a);
        return [{ a: q.a, player: q.player }];
      });
    });
    const contacts = visits.flatMap(({ m, a, b }) => {
      const x = H.contact(m.o, m.c);
      return x && x.t >= a - 1 && x.t <= b + 2 ? [x] : [];
    });
    const rounds = [...new Map(list.map((m) => [m.o.id, m.o])).values()];
    return {
      rounds,
      n: rounds.length,
      of: eligible.length,
      players: count(list, (m) => H.name(m.o, m.c)),
      agents: count(list, (m) => H.agent(m.o, m.c)),
      arrive: median(visits.map((v) => v.a)),
      leave: median(visits.filter((v) => v.left).map((v) => v.b)),
      stayed: visits.filter((v) => !v.left).length,
      contacts: contacts.length,
      hitFirst: contacts.filter((x) => x.won).length,
      kills: list.reduce((s, m) => s + H.shotsOf(m.o, m.c).filter((q) => q.killed).length, 0),
      died: list.filter((m) => m.c.end === "died").length,
      won: rounds.filter((o) => o.r.w).length,
      next: count(visits, (v) => (v.next === null ? null : H.place(v.next))),
      company: count(
        mates.flatMap((l) => l.filter((x) => x.d <= 20)),
        (x) => x.name,
      ),
      alone: mates.filter((l) => l.length >= 3 && l.every((x) => x.d > 20)).length,
      known: mates.filter((l) => l.length >= 3).length,
      utility: count(near, (x) => `${x.a}|${x.player}`),
    };
  }

  return { window, track, stay, opening, openingCallout, openingZone, zoneAt, zones, marks, available, groups, areas, inspect, inside, roundsIn };
}
export type Positions = ReturnType<typeof createPositions>;
