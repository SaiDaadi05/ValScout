/**
 * Turns an ability's zones (abilityData.ts, in meters) into world-space shapes (game units, cm)
 * at a placement. Pure and framework-free so it can be tested; the React layer converts the
 * result to the map with MapTransform and draws it.
 */
import type { AbilitySpec, Geometry, Zone } from "./abilityData";
import { UU_PER_METER, yawDir, type Vec2 } from "./mapTransform.ts";

export interface Placement {
  /** world position, game units */
  x: number;
  y: number;
  /** world yaw, degrees */
  yaw: number;
}

/** Distance in game units from `from` along `yaw` to the first wall, capped at `max`. */
export type RayCast = (from: Vec2, yaw: number, max: number) => number;

export type Prim =
  | { kind: "circle"; c: Vec2; r: number }
  | { kind: "poly"; pts: Vec2[] }
  | { kind: "line"; pts: Vec2[]; thickness: number | null }
  /** area seen from c, resolved against walls when drawn; r null = no limit; fov 360 = all round */
  | { kind: "sight"; c: Vec2; r: number | null; yaw: number; fov: number; angleKnown: boolean }
  | { kind: "global" };

export interface ZonePrims {
  zone: Zone;
  prims: Prim[];
  /** a size this zone needs is unknown, so nothing true can be drawn */
  unknown: boolean;
}

const M = (m: number) => m * UU_PER_METER;

function add(p: Vec2, d: Vec2, k: number): Vec2 {
  return [p[0] + d[0] * k, p[1] + d[1] * k];
}

/** Oriented rectangle from `start` to `start + length` along dir, `width` wide. */
export function rectPts(o: Vec2, dir: Vec2, start: number, length: number, width: number): Vec2[] {
  const perp: Vec2 = [-dir[1], dir[0]];
  const a = add(o, dir, start);
  const b = add(o, dir, start + length);
  const h = width / 2;
  return [add(a, perp, h), add(b, perp, h), add(b, perp, -h), add(a, perp, -h)];
}

export function zonePrims(z: Zone, p: Placement, opts: { ray?: RayCast; mapSideUU?: number; progress?: number } = {}): ZonePrims {
  const g: Geometry = z.geo;
  const o: Vec2 = [p.x, p.y];
  const dir = yawDir(p.yaw);
  const perp: Vec2 = [-dir[1], dir[0]];
  const k = Math.max(0, Math.min(1, opts.progress ?? 1));
  const none = (unknown: boolean): ZonePrims => ({ zone: z, prims: [], unknown });
  switch (g.type) {
    case "circle":
      return g.r ? { zone: z, prims: [{ kind: "circle", c: o, r: M(g.r.v) * k }], unknown: false } : none(true);
    case "rect": {
      if (!g.length || !g.width) return none(true);
      return { zone: z, prims: [{ kind: "poly", pts: rectPts(o, dir, M(g.start?.v ?? 0), M(g.length.v) * k, M(g.width.v)) }], unknown: false };
    }
    case "cone":
      return { zone: z, prims: [{ kind: "sight", c: o, r: g.r ? M(g.r.v) * k : null, yaw: p.yaw, fov: g.angle?.v ?? 180, angleKnown: !!g.angle }], unknown: false };
    case "sight":
      return { zone: z, prims: [{ kind: "sight", c: o, r: g.r ? M(g.r.v) * k : null, yaw: p.yaw, fov: 360, angleKnown: true }], unknown: false };
    case "wall": {
      if (!g.length) return none(true);
      let len = M(g.length.v);
      const along = g.align === "along";
      const wdir = along ? dir : perp;
      if (along && g.stopsAtTerrain && opts.ray) len = Math.min(len, opts.ray(o, p.yaw, len));
      len *= k;
      const a = g.anchor === "center" ? add(o, wdir, -len / 2) : o;
      const b = add(a, wdir, len);
      const t = g.thickness ? M(g.thickness.v) : null;
      const prims: Prim[] = [];
      if (t) prims.push({ kind: "poly", pts: rectPts(a, wdir, 0, len, t) });
      else prims.push({ kind: "line", pts: [a, b], thickness: null });
      if (g.segments && g.segments > 1 && t)
        for (let i = 1; i < g.segments; i++) {
          const s = add(a, wdir, (len * i) / g.segments);
          prims.push({ kind: "line", pts: [add(s, [-wdir[1], wdir[0]], -t / 2), add(s, [-wdir[1], wdir[0]], t / 2)], thickness: null });
        }
      return { zone: z, prims, unknown: false };
    }
    case "lanes": {
      let front = M(g.front.v);
      if (g.stopsAtTerrain && opts.ray) front = Math.min(front, opts.ray(o, p.yaw, front));
      front *= k;
      const back = M(g.back.v);
      const h = M(g.gap.v) / 2;
      const line = (side: number): Prim => ({ kind: "line", pts: [add(add(o, dir, -back), perp, side * h), add(add(o, dir, front), perp, side * h)], thickness: null });
      return { zone: z, prims: [line(1), line(-1)], unknown: false };
    }
    case "cross": {
      const h = (M(g.span.v) / 2) * k;
      return {
        zone: z,
        prims: [
          { kind: "line", pts: [add(o, dir, -h), add(o, dir, h)], thickness: null },
          { kind: "line", pts: [add(o, perp, -h), add(o, perp, h)], thickness: null },
        ],
        unknown: false,
      };
    }
    case "path": {
      if (!g.length) return none(true);
      const s = M(g.start?.v ?? 0);
      return { zone: z, prims: [{ kind: "line", pts: [add(o, dir, s), add(o, dir, s + M(g.length.v) * k)], thickness: null }], unknown: false };
    }
    case "mapLine": {
      const L = (opts.mapSideUU ?? 20000) * 1.5;
      return { zone: z, prims: [{ kind: "line", pts: [add(o, dir, -L), add(o, dir, L)], thickness: null }], unknown: false };
    }
    case "global":
      return { zone: z, prims: [{ kind: "global" }], unknown: false };
  }
}

export function abilityPrims(a: AbilitySpec, p: Placement, opts: { ray?: RayCast; mapSideUU?: number; progress?: number } = {}): ZonePrims[] {
  return a.zones.map((z) => zonePrims(z, p, opts));
}

/** Where an ability lands when cast from `caster` toward `target`, and whether that is allowed. */
export function resolveCast(a: AbilitySpec, caster: Placement | null, target: Vec2, yaw: number): { place: Placement; distanceM: number | null; outOfRange: boolean; travelSeconds: number | null } {
  if (!caster) return { place: { x: target[0], y: target[1], yaw }, distanceM: null, outOfRange: false, travelSeconds: null };
  const dx = target[0] - caster.x;
  const dy = target[1] - caster.y;
  const d = Math.hypot(dx, dy);
  const aimYaw = d > 1 ? (Math.atan2(dy, dx) * 180) / Math.PI : caster.yaw;
  const mode = a.cast.mode;
  if (mode === "self") return { place: { x: caster.x, y: caster.y, yaw: aimYaw }, distanceM: 0, outOfRange: false, travelSeconds: null };
  if (mode === "fixed-forward") {
    const f = a.cast.fixed ? M(a.cast.fixed.v) : 0;
    const dir = yawDir(aimYaw);
    return { place: { x: caster.x + dir[0] * f, y: caster.y + dir[1] * f, yaw: aimYaw }, distanceM: f / UU_PER_METER, outOfRange: false, travelSeconds: a.cast.speed && f ? f / M(a.cast.speed.v) : null };
  }
  const range = a.cast.range ? M(a.cast.range.v) : null;
  const speed = a.cast.speed ? M(a.cast.speed.v) : null;
  const facing = mode === "fired" ? aimYaw : yaw;
  return { place: { x: target[0], y: target[1], yaw: facing }, distanceM: d / UU_PER_METER, outOfRange: range != null && d > range + 1e-6, travelSeconds: speed ? d / speed : null };
}

/** 0..1 growth of a zone `age` seconds after the cast, from windup/activation and its expansion time. */
export function zoneProgress(a: AbilitySpec, z: Zone, age: number): { k: number; armed: boolean } {
  const wait = (a.timing.windup?.v ?? 0) + (a.timing.activation?.v ?? 0);
  if (age < wait) return { k: 0, armed: false };
  const e = z.expand?.v ?? 0;
  return { k: e > 0 ? Math.min(1, (age - wait) / e) : 1, armed: true };
}
