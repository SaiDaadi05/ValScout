/**
 * Utility on the board: where it lands, what it covers, what it blocks and why a spot is not
 * possible. Sizes come from the ability table; shapes come out in the 1000-unit map box, stopped
 * by the drawn walls where the ability stops at terrain.
 */
import { type AbilitySpec, type Zone, type ZoneRole, abilitySpec } from "../abilityData.ts";
import { type Placement, resolveCast, zonePrims } from "../abilityGeometry.ts";
import { UU_PER_METER } from "../mapTransform.ts";
import { lifeOf, poseAt, stageAt } from "./clock.ts";
import { type Blockers, type Disc, type P, type Seg, cut, dirOf, dist, heading, hit, len, nearestWall, view } from "./geo.ts";
import type { PlanMap } from "./maps.ts";
import type { AbilityObj, AgentObj, Obj, Page, Vec2 } from "./types.ts";

/**
 * Abilities the player steers after casting, with the longest way they can take in metres (null: not
 * published). From each ability's own wiki page, read 2026-12-25.
 */
const STEERED: Record<string, number | null> = {
  "High Tide": 60,
  Blaze: 21,
  "Guiding Light": 36,
  Prowler: 25,
  Thrash: 67.3,
  Trailblazer: null,
  "Owl Drone": null,
  "Stealth Drone": null,
  Curveball: null,
  "Shock Bolt": null,
  "Recon Bolt": null,
  Suspension: null,
};
/** Lengths the player picks, in metres. */
const LENGTHS: Record<string, [number, number]> = { "Fault Line": [8, 56], Blaze: [1, 21], "High Tide": [1, 60] };
/** Walls nobody sees through. Cages, meshes and Iso's wall are see-through or low. */
const HIDES = new Set(["Toxic Screen", "High Tide", "Blaze", "Cascade", "Cosmic Divide", "Barrier Orb", "Fast Lane"]);

export const steers = (s: AbilitySpec | null) => !!s && s.name in STEERED;
export const steerLimit = (s: AbilitySpec) => STEERED[s.name] ?? null;
export const lengthRange = (s: AbilitySpec | null) => (s ? (LENGTHS[s.name] ?? null) : null);
export const hides = (s: AbilitySpec | null) => !!s && (s.category === "smoke" || HIDES.has(s.name));
/** Whether turning it changes what it covers. */
export const turns = (s: AbilitySpec | null) => !!s && s.zones.some((z) => !["circle", "sight", "global"].includes(z.geo.type));

export type Shape =
  | { type: "disc"; role: ZoneRole; label: string; c: P; r: number }
  | { type: "strip"; role: ZoneRole; label: string; pts: P[] }
  | { type: "wall"; role: ZoneRole; label: string; line: P[]; w: number | null }
  | { type: "way"; role: ZoneRole; label: string; line: P[] }
  | { type: "seen"; role: ZoneRole; label: string; c: P; r: number; h: number; fov: number; sure: boolean }
  | { type: "all"; role: ZoneRole; label: string }
  | { type: "unknown"; role: ZoneRole; label: string };

type Where = Placement & Pick<AbilityObj, "path" | "len">;

/** What one ability covers at a spot. `k` 0..1 is how far it has grown. */
export function shapesOf(spec: AbilitySpec, o: Where, m: PlanMap, grown?: (z: Zone) => number): Shape[] {
  const out: Shape[] = [];
  const { tf, unit } = m;
  const box = (p: Vec2): P => tf.worldToBox(p);
  const ray = (from: Vec2, yaw: number, max: number) => {
    const per = unit / UU_PER_METER;
    const [dx, dy] = dirOf(tf.yawToMapHeading(yaw));
    return hit(box(from), dx, dy, m.walls, max * per) / per;
  };
  const steered = o.path?.length && steers(spec) ? [box([o.x, o.y]), ...o.path.map(box)] : null;
  if (steered && !spec.zones.some((z) => z.geo.type === "path" || z.geo.type === "wall")) out.push({ type: "way", role: "travel", label: "The way it goes", line: steered });
  const end = steered ? steered[steered.length - 1] : null;
  for (const z of spec.zones) {
    const k = grown?.(z) ?? 1;
    const base = { role: z.role, label: z.label };
    const g = z.geo;
    if (steered && (g.type === "path" || g.type === "wall")) {
      const most = STEERED[spec.name];
      const line = cut(steered, Math.min(len(steered), most === null ? Infinity : most * unit) * k);
      out.push(g.type === "wall" ? { type: "wall", ...base, line, w: g.thickness ? g.thickness.v * unit : null } : { type: "way", ...base, line });
      continue;
    }
    // a length picked by the player replaces the longest one
    const zone: Zone = o.len !== undefined && (g.type === "rect" || g.type === "wall") && g.length ? { ...z, geo: { ...g, length: { ...g.length, v: o.len } } } : z;
    const at: Placement = end && (g.type === "sight" || g.type === "circle" || g.type === "cone") ? at2(m, end) : o;
    const r = zonePrims(zone, { ...at, yaw: o.yaw }, { ray, mapSideUU: tf.mapSideMeters() * UU_PER_METER, progress: k });
    if (r.unknown) {
      out.push({ type: "unknown", ...base });
      continue;
    }
    for (const p of r.prims) {
      if (p.kind === "circle") out.push({ type: "disc", ...base, c: box(p.c), r: (p.r * unit) / UU_PER_METER });
      else if (p.kind === "global") out.push({ type: "all", ...base });
      else if (p.kind === "sight") out.push({ type: "seen", ...base, c: box(p.c), r: p.r === null ? 1500 : (p.r * unit) / UU_PER_METER, h: tf.yawToMapHeading(p.yaw), fov: p.fov, sure: p.angleKnown });
      else if (p.kind === "poly") {
        if (g.type === "wall") {
          const [a, b, c, d] = p.pts.map(box);
          out.push({ type: "wall", ...base, line: [mid(a, d), mid(b, c)], w: dist(a, d) });
        } else out.push({ type: "strip", ...base, pts: p.pts.map(box) });
      } else if (g.type === "path") out.push({ type: "way", ...base, line: p.pts.map(box) });
      else if (g.type === "wall" && g.segments) continue;
      else out.push({ type: "wall", ...base, line: p.pts.map(box), w: null });
    }
  }
  return out;
}
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const at2 = (m: PlanMap, p: P): Placement => {
  const [x, y] = m.tf.boxToWorld(p);
  return { x, y, yaw: 0 };
};

/** How much of a placed ability is there at `t`: it grows until the second it is up. */
export const grownAt = (o: Pick<AbilityObj, "t">, t: number) => (z: Zone) => (z.expand && t < o.t ? Math.max(0, 1 - (o.t - t) / z.expand.v) : 1);

/** Smokes and ability walls standing at a second of a page, in the box, for sightlines. */
export function blockersAt(page: Page, m: PlanMap, t: number, skip?: (o: AbilityObj) => boolean): Blockers {
  const smokes: Disc[] = [];
  const extra: Seg[] = [];
  for (const o of page.objs) {
    if (o.kind !== "ability" || o.hide || o.thrown || skip?.(o)) continue;
    const spec = abilitySpec(o.ability);
    if (!spec || !hides(spec) || stageAt(lifeOf(o, spec), t) !== "on") continue;
    for (const s of shapesOf(spec, o, m, grownAt(o, t))) {
      if (s.role !== "area") continue;
      if (s.type === "disc") smokes.push({ c: s.c, r: s.r });
      if (s.type === "wall") for (let i = 1; i < s.line.length; i++) extra.push([s.line[i - 1][0], s.line[i - 1][1], s.line[i][0], s.line[i][1]]);
    }
  }
  return { walls: m.walls, smokes, extra };
}

/** Whether there is floor at a spot or right next to it: thin floors run along wall lines. */
export function onFloor(m: PlanMap, p: P, pad = 1): boolean {
  const { n, ok } = m.grid;
  const x = Math.floor((p[0] / 1000) * n);
  const y = Math.floor((p[1] / 1000) * n);
  for (let gy = Math.max(0, y - pad); gy <= Math.min(n - 1, y + pad); gy++) for (let gx = Math.max(0, x - pad); gx <= Math.min(n - 1, x + pad); gx++) if (ok[gy * n + gx]) return true;
  return false;
}

/** Why a placement is not possible in game, as far as a flat map can tell. */
export function issuesOf(spec: AbilitySpec, at: { x: number; y: number }, caster: { x: number; y: number; name: string } | null, m: PlanMap): string[] {
  const out: string[] = [];
  const d = caster ? Math.hypot(at.x - caster.x, at.y - caster.y) / UU_PER_METER : 0;
  if (caster && spec.cast.range && d > spec.cast.range.v + 1e-6) out.push(`${d.toFixed(1)} m from ${caster.name}, out of its ${spec.cast.range.v} m range`);
  if (caster && spec.cast.leash && d > spec.cast.leash.v) out.push(`Switches off: ${caster.name} is ${d.toFixed(1)} m away, the limit is ${spec.cast.leash.v} m`);
  if (spec.cast.surface === "horizontal" && !onFloor(m, m.tf.worldToBox([at.x, at.y]))) out.push("Needs floor to land on");
  return out;
}

/** The player who would use it: the one it belongs to, else the same agent on the same side. */
export function casterOf(objs: readonly Obj[], o: { team: AgentObj["team"]; agent: string; by?: number }): AgentObj | null {
  const own = o.by !== undefined ? objs.find((x) => x.id === o.by) : null;
  if (own?.kind === "agent") return own;
  return (objs.find((x) => x.kind === "agent" && x.team === o.team && x.agent === o.agent) as AgentObj | undefined) ?? null;
}

/**
 * Where an ability ends up when it is dropped at a spot: cast from its player when they are on the
 * map, on the nearest wall for things that hang on one, and between two walls for a tripwire.
 */
export function landing(spec: AbilitySpec, objs: readonly Obj[], who: { team: AgentObj["team"]; agent: string; by?: number }, at: Vec2, yaw: number, m: PlanMap, t: number, snap = true): Placement {
  const c = casterOf(objs, who);
  let from: Placement | null = null;
  if (c) {
    const q = poseAt(c, m, t);
    const [x, y] = m.tf.boxToWorld(q.p);
    from = { x, y, yaw: m.tf.mapHeadingToYaw(q.h) };
  }
  const r = resolveCast(spec, from, at, yaw).place;
  if (snap && spec.mount) return onWall(m, r, spec.zones.some((z) => z.geo.type === "wall" && z.geo.wire)) ?? r;
  return r;
}
/** Hangs something on the closest wall, facing away from it. A wire takes the way with the wall opposite closest. */
export function onWall(m: PlanMap, o: Placement, wire: boolean, reach = 6): Placement | null {
  const p = m.tf.worldToBox([o.x, o.y]);
  const w = nearestWall(p, m.walls);
  if (!w || w.d > reach * m.unit) return null;
  let h = w.d > 0.5 ? heading(w.p, p) : heading([w.seg[0], w.seg[1]], [w.seg[2], w.seg[3]]) + 90;
  // both sides of the line can be floor: face the open one
  const free = (a: number) => {
    const [dx, dy] = dirOf(a);
    return onFloor(m, [w.p[0] + dx * 6, w.p[1] + dy * 6], 0);
  };
  if (!free(h) && free(h + 180)) h += 180;
  if (wire) h = Math.round(h * 10) / 10;
  const [dx, dy] = dirOf(h);
  const [x, y] = m.tf.boxToWorld([w.p[0] + dx * 0.6, w.p[1] + dy * 0.6]);
  return { x, y, yaw: m.tf.mapHeadingToYaw(h) };
}

/** Outline of what an ability can see or flash from its spot. */
export const seenBy = (s: Extract<Shape, { type: "seen" }>, b: Blockers) => view(s.c, s.h, s.fov, b, s.r);
