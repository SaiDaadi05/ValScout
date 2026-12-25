/**
 * Every change staff can make to a plan, as plain functions from one plan to the next. Nothing here
 * touches the screen or storage, so undo is just keeping the last few plans.
 */
import { legsOf, poseAt } from "./clock.ts";
import { type P, dist } from "./geo.ts";
import type { PlanMap } from "./maps.ts";
import type { AbilityObj, AgentObj, Move, Obj, Pace, Page, Phase, Plan, Slot, Team, Vec2, Version } from "./types.ts";

let count = 0;
export const uid = () => `${Date.now().toString(36)}${(count++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const PHASES = ["Buy", "Default", "Mid round", "Execute", "Fake", "Rotate", "Retake", "Post-plant", "Save"] as const;

export function newPage(name = "Plan", over: Partial<Page> = {}): Page {
  return {
    id: uid(),
    name,
    start: 0,
    end: 100,
    phases: [
      { id: uid(), t: 0, name: "Default" },
      { id: uid(), t: 40, name: "Mid round" },
      { id: uid(), t: 65, name: "Execute" },
    ],
    objs: [],
    plant: null,
    notes: "",
    ...over,
  };
}
export function newPlan(map: string, name = "New plan", over: Partial<Plan> = {}): Plan {
  const now = Date.now();
  return { v: 3, id: uid(), name, map, us: "def", rosters: { atk: [], def: [] }, pages: [newPage()], made: now, saved: now, versions: [], ...over };
}
/** Nothing in it that would be lost. */
export const isBlank = (p: Plan) => !p.versions.length && p.pages.every((g) => !g.objs.length && !g.plant && !g.notes) && !p.rosters.atk.length && !p.rosters.def.length;

export const nextId = (p: Plan) => 1 + p.pages.reduce((m, g) => g.objs.reduce((n, o) => Math.max(n, o.id, o.group ?? 0), m), 0);

export const onPage = (p: Plan, id: string, f: (g: Page) => Page): Plan => ({ ...p, pages: p.pages.map((g) => (g.id === id ? f(g) : g)) });
export const withObjs = (g: Page, f: (o: Obj[]) => Obj[]): Page => ({ ...g, objs: f(g.objs) });
export const patch = (g: Page, ids: ReadonlySet<number>, f: (o: Obj) => Obj): Page => withObjs(g, (os) => os.map((o) => (ids.has(o.id) ? f(o) : o)));

/** Everything that goes with a selection: the rest of its groups. */
export function whole(g: Page, ids: Iterable<number>): Set<number> {
  const out = new Set(ids);
  const groups = new Set(g.objs.filter((o) => out.has(o.id) && o.group !== undefined).map((o) => o.group));
  for (const o of g.objs) if (o.group !== undefined && groups.has(o.group)) out.add(o.id);
  return out;
}
/** Takes things off the map, with what hangs on them: a player's utility stays, but no longer points at them. */
export function remove(g: Page, ids: ReadonlySet<number>): Page {
  const gone = new Set([...ids].filter((id) => !g.objs.find((o) => o.id === id)?.lock));
  return {
    ...g,
    objs: g.objs.filter((o) => !gone.has(o.id)).map((o) => (o.kind === "ability" && o.by !== undefined && gone.has(o.by) ? { ...o, by: undefined } : o)),
    plant: g.plant?.by !== undefined && gone.has(g.plant.by) ? { ...g.plant, by: undefined } : g.plant,
  };
}

const add = (p: Vec2, dx: number, dy: number): Vec2 => [p[0] + dx, p[1] + dy];
/** Slides an object as a whole, runs and all. */
export function shifted<T extends Obj>(o: T, dx: number, dy: number): T {
  switch (o.kind) {
    case "agent":
      return { ...o, x: o.x + dx, y: o.y + dy, lift: undefined, moves: o.moves.map((m) => ({ ...m, to: m.to.map((p) => add(p, dx, dy)) })) };
    case "ability":
      return { ...o, x: o.x + dx, y: o.y + dy, lift: undefined, path: o.path?.map((p) => add(p, dx, dy)) };
    case "line":
      return { ...o, pts: o.pts.map((p) => add(p, dx, dy)) };
    case "measure":
    case "sight":
      return { ...o, a: add(o.a, dx, dy), b: add(o.b, dx, dy) };
    default:
      return { ...o, x: o.x + dx, y: o.y + dy };
  }
}
/** Turns an object about a point by some degrees of world yaw. */
export function turned<T extends Obj>(o: T, c: Vec2, deg: number): T {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const at = (p: Vec2): Vec2 => [c[0] + (p[0] - c[0]) * cos - (p[1] - c[1]) * sin, c[1] + (p[0] - c[0]) * sin + (p[1] - c[1]) * cos];
  const yaw = (y: number) => (((y + deg) % 360) + 360) % 360;
  switch (o.kind) {
    case "agent": {
      const [x, y] = at([o.x, o.y]);
      return { ...o, x, y, yaw: yaw(o.yaw), looks: o.looks.map(([t, w]): [number, number] => [t, yaw(w)]), moves: o.moves.map((m) => ({ ...m, to: m.to.map(at) })) };
    }
    case "ability": {
      const [x, y] = at([o.x, o.y]);
      return { ...o, x, y, yaw: yaw(o.yaw), path: o.path?.map(at) };
    }
    case "line":
      return { ...o, pts: o.pts.map(at) };
    case "measure":
    case "sight":
      return { ...o, a: at(o.a), b: at(o.b) };
    default: {
      const [x, y] = at([o.x, o.y]);
      return { ...o, x, y };
    }
  }
}

/** Closer than this to where a player stands, a drag fixes the spot instead of making them run. */
export const FIX_M = 3;
export type DropKind = "start" | "fix" | "retarget" | "run";
/** What dragging a player to a spot does at this second of the plan. */
export function dropKind(a: AgentObj, m: PlanMap, t: number, start: number, to: P): DropKind {
  const q = poseAt(a, m, t);
  if (!q.leg && t <= start + 0.05) return "start";
  if (q.moving) return "retarget";
  if (dist(q.p, to) < FIX_M * m.unit) return q.leg ? "fix" : "start";
  return "run";
}
/** Moves a player at a second of the plan: their start spot, the end of the run they are on, or a new run from here. */
export function sendTo(a: AgentObj, m: PlanMap, t: number, start: number, to: Vec2, pace: Pace = "run", free = false): AgentObj {
  const kind = dropKind(a, m, t, start, m.tf.worldToBox(to));
  if (kind === "start") return { ...a, x: to[0], y: to[1], lift: undefined };
  if (kind === "run") return withMove(a, { t: r1(t), to: [to], pace, ...(free ? { free } : {}) });
  return retarget(a, poseAt(a, m, t).leg!.i, to);
}
/** Fixes the spot a player is at now, whatever put them there. */
export function nudge(a: AgentObj, m: PlanMap, t: number, to: Vec2, lift?: number): AgentObj {
  const leg = poseAt(a, m, t).leg;
  return leg ? retarget(a, leg.i, to) : { ...a, x: to[0], y: to[1], lift };
}
export const retarget = (a: AgentObj, i: number, to: Vec2): AgentObj => ({ ...a, moves: a.moves.map((mv, k) => (k === i ? { ...mv, to: [...mv.to.slice(0, -1), to], dur: undefined } : mv)) });
export const withMove = (a: AgentObj, mv: Move): AgentObj => ({ ...a, moves: [...a.moves.filter((x) => Math.abs(x.t - mv.t) > 0.05), mv].sort((x, y) => x.t - y.t) });
export const withoutMove = (a: AgentObj, i: number): AgentObj => ({ ...a, moves: a.moves.filter((_, k) => k !== i) });
/** Turns a player to look somewhere from this second on. Before anything has happened it is their starting look. */
export function faceAt(a: AgentObj, m: PlanMap, t: number, start: number, yaw: number): AgentObj {
  if (t <= start + 0.05 && !legsOf(a, m).some((l) => l.t0 <= t)) return { ...a, yaw, looks: a.looks.filter(([s]) => s > t + 0.05) };
  return { ...a, looks: [...a.looks.filter(([s]) => Math.abs(s - t) > 0.4), [r1(t), yaw] as [number, number]].sort((x, y) => x[0] - y[0]) };
}
const r1 = (t: number) => Math.round(t * 10) / 10;

/** Copies keep their groups together and their utility with the copied player. */
export function copyOf(p: Plan, objs: readonly Obj[], dx = 0, dy = 0): Obj[] {
  let id = nextId(p);
  const ids = new Map<number, number>();
  for (const o of objs) ids.set(o.id, id++);
  const groups = new Map<number, number>();
  return objs.map((o) => {
    if (o.group !== undefined && !groups.has(o.group)) groups.set(o.group, id++);
    const c = { ...shifted(o, dx, dy), id: ids.get(o.id)!, group: o.group === undefined ? undefined : groups.get(o.group), lock: undefined } as Obj;
    return c.kind === "ability" && c.by !== undefined ? { ...c, by: ids.get(c.by) ?? c.by } : c;
  });
}
export function group(g: Page, ids: ReadonlySet<number>, id: number | undefined): Page {
  return patch(g, ids, (o) => ({ ...o, group: id }));
}
/** Later in the list is drawn on top. */
export function order(g: Page, ids: ReadonlySet<number>, by: "front" | "back" | 1 | -1): Page {
  const picked = g.objs.filter((o) => ids.has(o.id));
  const others = g.objs.filter((o) => !ids.has(o.id));
  if (by === "front") return { ...g, objs: [...others, ...picked] };
  if (by === "back") return { ...g, objs: [...picked, ...others] };
  const objs = [...g.objs];
  const walk = by === 1 ? [...objs.keys()].reverse() : [...objs.keys()];
  for (const i of walk) {
    const j = i + by;
    if (j < 0 || j >= objs.length || !ids.has(objs[i].id) || ids.has(objs[j].id)) continue;
    [objs[i], objs[j]] = [objs[j], objs[i]];
  }
  return { ...g, objs };
}

export type Layer = "agents" | "utility" | "drawings";
export const layerOf = (o: Obj): Layer => (o.kind === "agent" ? "agents" : o.kind === "ability" ? "utility" : "drawings");
export const clearLayer = (g: Page, l: Layer | "all"): Page => remove(l === "all" ? { ...g, plant: null } : g, new Set(g.objs.filter((o) => l === "all" || layerOf(o) === l).map((o) => o.id)));

/** Sets one side's five. Players left out leave the map with their utility; a new agent takes over an old one's place. */
export function setFive(p: Plan, team: Team, five: Slot[]): Plan {
  const keep = new Set(five.map((s) => s.agent));
  const names = new Map(five.map((s) => [s.agent, s.name]));
  return {
    ...p,
    rosters: { ...p.rosters, [team]: five },
    pages: p.pages.map((g) => ({
      ...g,
      objs: g.objs.filter((o) => (o.kind !== "agent" && o.kind !== "ability") || o.team !== team || keep.has(o.agent)).map((o) => (o.kind === "agent" && o.team === team && names.has(o.agent) ? { ...o, name: names.get(o.agent) ?? o.name } : o)),
    })),
  };
}
/** Swaps one player's agent for another, keeping their spots and runs. Utility of the old agent goes. */
export function swapAgent(p: Plan, team: Team, from: string, to: string): Plan {
  if (from === to || p.rosters[team].some((s) => s.agent === to)) return p;
  return {
    ...p,
    rosters: { ...p.rosters, [team]: p.rosters[team].map((s) => (s.agent === from ? { ...s, agent: to } : s)) },
    pages: p.pages.map((g) => ({
      ...g,
      objs: g.objs.filter((o) => !(o.kind === "ability" && o.team === team && o.agent === from)).map((o) => (o.kind === "agent" && o.team === team && o.agent === from ? { ...o, agent: to } : o)),
    })),
  };
}
/** Attack becomes defense: the two fives change places, everything on the map keeps its spot. */
export const swapSides = (p: Plan): Plan => ({
  ...p,
  us: p.us === "atk" ? "def" : "atk",
  rosters: { atk: p.rosters.def, def: p.rosters.atk },
  pages: p.pages.map((g) => ({ ...g, objs: g.objs.map((o) => (o.kind === "agent" || o.kind === "ability" ? ({ ...o, team: o.team === "atk" ? "def" : "atk" } as AgentObj | AbilityObj) : o)) })),
});

export const setPhases = (g: Page, phases: Phase[]): Page => ({ ...g, phases: [...phases].sort((a, b) => a.t - b.t) });
export function addPhase(g: Page, t: number, name: string): Page {
  return setPhases(g, [...g.phases.filter((p) => Math.abs(p.t - t) > 0.5), { id: uid(), t: Math.round(t * 2) / 2, name }]);
}
export function copyPage(p: Plan, id: string): { plan: Plan; id: string } {
  const g = p.pages.find((x) => x.id === id);
  if (!g) return { plan: p, id };
  const c = { ...structuredClone(g), id: uid(), name: `${g.name} copy` };
  const i = p.pages.indexOf(g) + 1;
  return { plan: { ...p, pages: [...p.pages.slice(0, i), c, ...p.pages.slice(i)] }, id: c.id };
}

export const KEEP_VERSIONS = 20;
/** Keeps the plan as it is now, to come back to. */
export function keepVersion(p: Plan, note: string): Plan {
  const last = p.versions[p.versions.length - 1];
  if (last && last.pages === p.pages && last.rosters === p.rosters) return p;
  const v: Version = { n: (last?.n ?? 0) + 1, at: Date.now(), note, pages: p.pages, rosters: p.rosters, us: p.us };
  return { ...p, versions: [...p.versions, v].slice(-KEEP_VERSIONS) };
}
export function backTo(p: Plan, n: number): Plan {
  const v = p.versions.find((x) => x.n === n);
  if (!v) return p;
  const kept = keepVersion(p, `Before going back to version ${n}`);
  return { ...kept, pages: v.pages, rosters: v.rosters, us: v.us };
}

/** Undo: whole plans, newest last. Changes of one drag share a `tag` and count as one step. */
export interface History {
  now: Plan;
  past: Plan[];
  next: Plan[];
  tag: string | null;
}
const DEPTH = 100;
export const begin = (now: Plan): History => ({ now, past: [], next: [], tag: null });
export function change(h: History, f: (p: Plan) => Plan, tag: string | null = null): History {
  const now = f(h.now);
  if (now === h.now) return h;
  if (tag !== null && tag === h.tag) return { ...h, now, next: [] };
  return { now, past: [...h.past, h.now].slice(-DEPTH), next: [], tag };
}
export const undo = (h: History): History => (h.past.length ? { now: h.past[h.past.length - 1], past: h.past.slice(0, -1), next: [h.now, ...h.next], tag: null } : h);
export const redo = (h: History): History => (h.next.length ? { now: h.next[0], past: [...h.past, h.now], next: h.next.slice(1), tag: null } : h);
