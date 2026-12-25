/**
 * Where everything is at a second of a plan. The plan only stores what staff decided (start spots,
 * runs, looks, when utility goes down); positions in between are worked out here from real walking
 * routes and real speeds, and remembered until the object changes.
 */
import { type AbilitySpec, abilitySpec } from "../abilityData.ts";
import { route } from "../route.ts";
import type { PlanMap } from "./maps.ts";
import { along, cut, dist, len, type P } from "./geo.ts";
import { type AbilityObj, type AgentObj, type Move, PACE, type Page, type Phase, PLANT_TIME, ROUND_TIME, SPIKE_TIME, type Vec2 } from "./types.ts";

/** Shortest walk between two spots in the 1000-unit box. Straight when there is none, like onto a box. */
export function walkTo(m: PlanMap, a: P, b: P): P[] {
  const r = route(m.grid, [a[0] / 1000, a[1] / 1000], [b[0] / 1000, b[1] / 1000]);
  return r ? r.map(([u, v]): P => [u * 1000, v * 1000]) : [a, b];
}
export function walkVia(m: PlanMap, ...stops: P[]): P[] {
  const out: P[] = [stops[0]];
  for (let i = 1; i < stops.length; i++) out.push(...walkTo(m, stops[i - 1], stops[i]).slice(1));
  return out;
}

export interface Leg {
  /** index of the move it draws */
  i: number;
  t0: number;
  t1: number;
  path: P[];
  /** metres */
  m: number;
}
const legCache = new WeakMap<AgentObj, { map: PlanMap; legs: Leg[] }>();

export const legPath = (m: PlanMap, from: P, mv: Pick<Move, "to" | "free">): P[] => {
  const stops = [from, ...mv.to.map((p) => m.tf.worldToBox(p))];
  return mv.free ? stops : walkVia(m, ...stops);
};
export const legTime = (m: PlanMap, path: P[], mv: Pick<Move, "pace" | "dur">) => mv.dur ?? len(path) / m.unit / PACE[mv.pace];

/** The runs of a player with their routes and arrival times. A run that starts before the last one ended cuts it short. */
export function legsOf(a: AgentObj, m: PlanMap): Leg[] {
  const had = legCache.get(a);
  if (had?.map === m) return had.legs;
  const legs: Leg[] = [];
  let at: P = m.tf.worldToBox([a.x, a.y]);
  a.moves.forEach((mv, i) => {
    const last = legs[legs.length - 1];
    if (last && last.t1 > mv.t) {
      const k = Math.max(0, (mv.t - last.t0) / (last.t1 - last.t0));
      const d = len(last.path) * k;
      at = along(last.path, d).p;
      last.path = cut(last.path, d);
      last.m *= k;
      last.t1 = mv.t;
    }
    const path = legPath(m, at, mv);
    legs.push({ i, t0: mv.t, t1: mv.t + legTime(m, path, mv), path, m: len(path) / m.unit });
    at = path[path.length - 1];
  });
  legCache.set(a, { map: m, legs });
  return legs;
}

export interface Pose {
  /** spot in the 1000-unit box */
  p: P;
  /** degrees clockwise from up on the map */
  h: number;
  /** the run under way, or the last one */
  leg: Leg | null;
  moving: boolean;
  dead: boolean;
}
/** Where a player is and which way they look. A look holds until they start their next run. */
export function poseAt(a: AgentObj, m: PlanMap, t: number): Pose {
  let p = m.tf.worldToBox([a.x, a.y]);
  let h = m.tf.yawToMapHeading(a.yaw);
  let since = -Infinity;
  let leg: Leg | null = null;
  let moving = false;
  for (const l of legsOf(a, m)) {
    if (l.t0 > t) break;
    leg = l;
    moving = t < l.t1;
    const q = along(l.path, len(l.path) * (l.t1 > l.t0 ? Math.min(1, (t - l.t0) / (l.t1 - l.t0)) : 1));
    p = q.p;
    if (l.m > 0.05) {
      h = q.dir;
      since = l.t0;
    }
  }
  for (const [s, yaw] of a.looks) if (s <= t && s >= since) h = m.tf.yawToMapHeading(yaw);
  return { p, h, leg, moving, dead: a.out !== undefined && t >= a.out };
}
/** The same spot in world units, for the 3D view and for saving. */
export function worldAt(a: AgentObj, m: PlanMap, t: number): { x: number; y: number; yaw: number } {
  const q = poseAt(a, m, t);
  const [x, y] = legsOf(a, m).some((l) => l.t0 <= t) ? m.tf.boxToWorld(q.p) : [a.x, a.y];
  return { x, y, yaw: m.tf.mapHeadingToYaw(q.h) };
}

/** When a piece of utility is cast, up and gone. */
export interface Life {
  /** second it is cast, thrown or called in */
  cast: number;
  /** second it is up: `t` on the object, since that is the moment teams call */
  on: number;
  /** second it is gone, Infinity when it stays */
  off: number;
  /** the length is a published figure (or set by hand), not a guess for drawing */
  known: boolean;
}
/** Seconds between casting it and having it fully up, without the flight, which nobody publishes. */
export function leadOf(spec: AbilitySpec | null): number {
  if (!spec) return 0;
  const T = spec.timing;
  return (T.windup?.v ?? 0) + (T.activation?.v ?? 0) + spec.zones.reduce((m, z) => Math.max(m, z.role === "area" ? (z.expand?.v ?? 0) : 0), 0);
}
/** Seconds the icon of recorded utility stays on the map. Where it landed, and so when it ended, is not in the data. */
export const THROWN_FOR = 6;
export function lifeOf(o: Pick<AbilityObj, "t" | "dur" | "ability" | "thrown">, spec: AbilitySpec | null = abilitySpec(o.ability)): Life {
  const T = spec?.timing ?? {};
  const cast = o.t - leadOf(spec);
  const end = (off: number, known = true): Life => ({ cast, on: o.t, off, known });
  if (o.thrown) return { cast, on: cast, off: cast + THROWN_FOR, known: false };
  if (o.dur === null) return end(Infinity);
  if (o.dur !== undefined) return end(o.t + o.dur);
  if (T.persists) return end(Infinity);
  if (T.duration) return end((T.total ? cast : cast + (T.windup?.v ?? 0) + (T.activation?.v ?? 0)) + T.duration.v);
  // Viper's fuel: it stays until she turns it off, which only staff can say
  if (T.duration === null) return end(Infinity, false);
  return end(o.t + 2, false);
}
export type Stage = "later" | "soon" | "forming" | "on" | "gone";
/** Seconds ahead that coming utility and runs are shown faintly. */
export const SOON = 6;
export function stageAt(l: Life, t: number): Stage {
  if (t >= l.on) return t < l.off ? "on" : "gone";
  if (t >= l.cast) return "forming";
  return l.on - t <= SOON ? "soon" : "later";
}
/** 1 when it just took effect, 0 when it is about to end; null when it stays. */
export const leftAt = (l: Life, t: number) => (Number.isFinite(l.off) ? Math.max(0, Math.min(1, (l.off - t) / (l.off - l.on || 1))) : null);

export const phaseAt = (page: Page, t: number): Phase | null => {
  let on: Phase | null = null;
  for (const p of page.phases) if (p.t <= t + 0.01) on = p;
  return on ?? page.phases[0] ?? null;
};
export const phaseEnd = (page: Page, id: string) => {
  const i = page.phases.findIndex((p) => p.id === id);
  return page.phases[i + 1]?.t ?? page.end;
};

const mmss = (s: number) => {
  const x = Math.max(0, Math.round(s));
  return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`;
};
/** The clock players see at a second of the round: buy time, round time, and the spike's own 45 s once it is down. */
export function stamp(t: number, down?: number | null): { s: string; spike: boolean; buy: boolean } {
  if (t < 0) return { s: mmss(-t), spike: false, buy: true };
  if (down != null && t >= down) return { s: mmss(SPIKE_TIME - (t - down)), spike: true, buy: false };
  return { s: mmss(ROUND_TIME - t), spike: false, buy: false };
}
export const downAt = (page: Page) => (page.plant ? page.plant.t + PLANT_TIME : null);

/** Every second something starts, for stepping through a page. */
export function eventsOf(page: Page): number[] {
  const out = new Set<number>([page.start, ...page.phases.map((p) => p.t)]);
  for (const o of page.objs) {
    if (o.hide) continue;
    if (o.kind === "agent") {
      for (const mv of o.moves) out.add(mv.t);
      if (o.out !== undefined) out.add(o.out);
    } else if (o.kind === "ability") out.add(o.t);
  }
  if (page.plant) {
    out.add(page.plant.t);
    out.add(page.plant.t + PLANT_TIME);
  }
  return [...out].filter((t) => t >= page.start && t <= page.end).sort((a, b) => a - b);
}

/** Straight-line and walking distance between two world spots, with the times it takes. */
export function measure(m: PlanMap, a: Vec2, b: Vec2, walk: boolean) {
  const p = m.tf.worldToBox(a);
  const q = m.tf.worldToBox(b);
  const path = walk ? walkTo(m, p, q) : [p, q];
  const metres = len(path) / m.unit;
  return { path, metres, run: metres / PACE.run, knife: metres / PACE.knife, slow: metres / PACE.walk, direct: dist(p, q) / m.unit };
}
