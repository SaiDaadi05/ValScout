import { count, median, quantile, type Point } from "../playcall/math.ts";
import type { Model } from "../playcall/model.ts";
import type { Holders, OpRound } from "./ownership.ts";
import type { Carry } from "./types.ts";

/** What the Operator player reacts to. Misses, flashes, reveals and smokes are not in the feed, so they are not here. */
export type Trigger = "contact" | "kill" | "hit" | "hurt" | "mate" | "opened" | "opener" | "hitsite" | "plant" | "clock";
export const TRIGGERS: { key: Trigger; label: string; about: string }[] = [
  { key: "contact", label: "First contact", about: "The first time they hit somebody or are hit" },
  { key: "kill", label: "They get a kill", about: "Their first kill with the Operator" },
  { key: "hit", label: "Hit, no kill", about: "Their first hit that does not kill" },
  { key: "hurt", label: "They take damage", about: "The first time somebody hurts them and they live" },
  { key: "mate", label: "A teammate dies", about: "The first teammate who dies" },
  { key: "opened", label: "Their team opens", about: "Their team gets the first kill of the round" },
  { key: "opener", label: "Their team loses the opener", about: "The other side gets the first kill of the round" },
  { key: "hitsite", label: "Site hit", about: "Two attackers stand on a site" },
  { key: "plant", label: "Spike down", about: "The spike is planted" },
  { key: "clock", label: "Nothing, just time", about: "From 1:20 on, whatever happens" },
];

export type Move = "stays" | "repeeks" | "back" | "rotates" | "dies" | "drops";
export const MOVE_NAME: Record<Move, string> = {
  stays: "Stays",
  repeeks: "Leaves and comes back",
  back: "Moves within the area",
  rotates: "Leaves the area",
  dies: "Dies",
  drops: "Gives the Operator up",
};

/** What one carrier did after one event. */
export interface Reaction {
  o: OpRound;
  c: Carry;
  t: number;
  /** where they were when it happened */
  from: { u: number; v: number };
  fromCallout: number;
  move: Move;
  /** where they are at the end of the span */
  to: { u: number; v: number } | null;
  toCallout: number | null;
  /** seconds until they were more than 7 m away */
  left: number | null;
  /** the way they went, split into recorded and filled-in parts */
  way: { filled: boolean; line: Point[] }[];
  /** they hit somebody again within the span, and from the same spot */
  again: boolean;
  /** a teammate within 12 m of the spot they left, at the end of the span */
  replaced: boolean;
}

/** One way it can go, with every round in which it did. */
export interface Outcome {
  key: string;
  move: Move;
  callout: number | null;
  label: string;
  list: Reaction[];
  /** seconds until they leave: quarter, half, three quarters */
  time: (number | null)[];
  /** share of the way that is filled in between far records */
  filled: number;
}

const AWAY = 7;

export function createMovement(M: Model, H: Holders) {
  /** The second of an event for one carrier, or null when it never happened while they had the Operator. */
  function moment(o: OpRound, c: Carry, trigger: Trigger): number | null {
    const r = o.r;
    const shots = H.shotsOf(o, c);
    const own = (t: number | null | undefined) => (t != null && H.holds(o, c, t) ? t : null);
    switch (trigger) {
      case "contact": {
        const x = H.contact(o, c);
        return x ? x.t : null;
      }
      case "kill":
        return own(shots.find((s) => s.killed)?.t);
      case "hit":
        return shots[0] && !shots[0].killed ? own(shots[0].t) : null;
      case "hurt":
        return own(r.E.find((e) => e[0] >= c.from && ((e[1] === c.j && e[4] > 0) || (e[2] === c.j && e[3] > 0)))?.[0]);
      case "mate":
        return own(r.K.find((k) => k[2] < 5 && k[2] !== c.j)?.[0]);
      case "opened":
        return r.K[0] && r.K[0][1] < 5 && (r.pt === null || r.K[0][0] < r.pt) ? own(r.K[0][0]) : null;
      case "opener":
        return r.K[0] && r.K[0][1] > 4 && (r.pt === null || r.K[0][0] < r.pt) ? own(r.K[0][0]) : null;
      case "hitsite":
        return own(M.firstHit(r)?.t);
      case "plant":
        return own(r.pt);
      case "clock":
        return own(20);
    }
  }

  function react(o: OpRound, c: Carry, trigger: Trigger, span = 10): Reaction | null {
    const t = moment(o, c, trigger);
    if (t === null || t > o.r.dur - 0.5) return null;
    const died = o.r.K.find((k) => k[2] === c.j);
    const from = M.at(o.r, c.j, Math.max(0, t - 0.05));
    if (!from || from.q > 1) return null;
    const base = { o, c, t, from: { u: from.u, v: from.v }, fromCallout: H.callout(from) };
    const end = Math.min(t + span, o.r.dur);
    const spots: { t: number; u: number; v: number; d: number; q: number; gap: number }[] = [];
    for (let s = t; s <= end + 0.01; s += 0.5) {
      const p = M.at(o.r, c.j, s);
      if (!p) break;
      spots.push({ t: s, u: p.u, v: p.v, d: M.meters(p, from), q: p.q, gap: p.gap });
    }
    const way: Reaction["way"] = [];
    for (const p of spots) {
      const filled = p.gap > 1.6 && p.q !== 0;
      let cur = way[way.length - 1];
      if (!cur || cur.filled !== filled) {
        const joint = cur?.line[cur.line.length - 1];
        way.push((cur = { filled, line: joint ? [joint] : [] }));
      }
      cur.line.push([p.u, p.v]);
    }
    const left = spots.find((p) => p.d > AWAY)?.t ?? null;
    const later = H.shotsOf(o, c).filter((s) => s.t > t + 0.5 && s.t <= end);
    const again = later.some((s) => s.from && M.meters({ u: s.from[0], v: s.from[1] }, from) <= AWAY);
    const mates = [0, 1, 2, 3, 4].some((j) => {
      const p = j === c.j ? null : M.at(o.r, j, end);
      return !!p && p.q <= 1 && M.meters(p, from) <= 12;
    });
    const common = { ...base, left: left === null ? null : left - t, way: way.filter((w) => w.line.length > 1), again };
    if (died && died[0] >= t - 0.1 && died[0] <= end) return { ...common, move: "dies", to: { u: died[6], v: died[7] }, toCallout: M.floor.calloutAt(died[6], died[7]), replaced: mates };
    const last = spots[spots.length - 1];
    if (!last || last.q > 1) return null;
    if (c.to !== null && c.to <= end && c.end === "left") return { ...common, move: "drops", to: last, toCallout: H.callout(last), replaced: mates };
    const to = H.callout(last);
    const move: Move = last.d <= AWAY ? (left !== null ? "repeeks" : "stays") : M.map.reg[to] === M.map.reg[base.fromCallout] ? "back" : "rotates";
    return { ...common, move, to: { u: last.u, v: last.v }, toCallout: to, replaced: move !== "stays" && move !== "repeeks" && mates };
  }

  /** What the carriers of these rounds do after an event. `at` keeps those who were on one of these callouts. */
  function reactions(os: OpRound[], trigger: Trigger, { span = 10, at, player }: { span?: number; at?: number[] | null; player?: string | null } = {}): Reaction[] {
    return os.flatMap((o) => {
      const c = H.pick(o, player);
      const x = c && react(o, c, trigger, span);
      return x && (!at || at.includes(x.fromCallout)) ? [x] : [];
    });
  }

  /** The ways it went, most common first. Places they rarely go are joined by the part of the map. */
  function outcomes(list: Reaction[]): Outcome[] {
    const common = new Set(
      count(
        list.filter((x) => x.move === "back" || x.move === "rotates"),
        (x) => String(x.toCallout),
      )
        .filter(([, n]) => n >= Math.max(2, list.length * 0.06))
        .slice(0, 5)
        .map(([c]) => +c),
    );
    const key = (x: Reaction) =>
      x.move === "back" || x.move === "rotates" ? (common.has(x.toCallout!) ? `to:${x.toCallout}` : `zone:${M.map.reg[x.toCallout!]}`) : x.move === "repeeks" ? "stays:again" : x.move;
    const groups = new Map<string, Reaction[]>();
    for (const x of list) groups.set(key(x), [...(groups.get(key(x)) ?? []), x]);
    return [...groups]
      .map(([k, L]): Outcome => {
        const callout = k.startsWith("to:") ? +k.slice(3) : null;
        const z = k.startsWith("zone:") ? k.slice(5) : null;
        const steps = L.flatMap((x) => x.way);
        const n = steps.reduce((s, w) => s + w.line.length, 0);
        return {
          key: k,
          move: L[0].move,
          callout,
          label:
            callout !== null
              ? `Goes to ${H.place(callout)}`
              : z !== null
                ? z === "Spawn"
                  ? "Goes back to spawn"
                  : `Goes elsewhere ${z === "Mid" ? "in Mid" : `around ${z}`}`
                : MOVE_NAME[L[0].move],
          list: L,
          time: [0.25, 0.5, 0.75].map((q) =>
            quantile(
              L.map((x) => x.left),
              q,
            ),
          ),
          filled: n ? steps.filter((w) => w.filled).reduce((s, w) => s + w.line.length, 0) / n : 0,
        };
      })
      .sort((a, b) => b.list.length - a.list.length);
  }

  /** The way drawn for one outcome: along the floor from where most start to where most end. */
  function drawn(x: Outcome): Point[] | null {
    const ends = x.list.filter((q) => q.to);
    if (!ends.length || x.move === "stays" || x.move === "repeeks") return null;
    const from: Point = [median(ends.map((q) => q.from.u))!, median(ends.map((q) => q.from.v))!];
    const to: Point = [median(ends.map((q) => q.to!.u))!, median(ends.map((q) => q.to!.v))!];
    // the real walk of the round that ended closest to the middle of them all
    const best = [...ends].sort((a, b) => far(a, from, to) - far(b, from, to))[0];
    const line = best.way.flatMap((w) => w.line);
    return line.length > 1 ? line : null;
  }
  const far = (q: Reaction, from: Point, to: Point) => Math.hypot(q.from.u - from[0], q.from.v - from[1]) + Math.hypot(q.to!.u - to[0], q.to!.v - to[1]);

  return { moment, react, reactions, outcomes, drawn };
}
export type Movement = ReturnType<typeof createMovement>;
