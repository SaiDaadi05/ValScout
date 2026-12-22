/**
 * World <-> map <-> screen coordinates for every map, in one place.
 *
 * Spaces (see docs/coordinates.md for the derivation and the checks behind it):
 *   world   VALORANT's Unreal world: x, y in game units (uu), 100 uu = 1 m. Yaw in degrees,
 *           0 = +x, increasing toward +y (Unreal's convention).
 *   map     The square minimap image the app draws, u right and v down, both 0..1. The pipeline
 *           crops the official minimap to a square and turns it a whole number of quarter turns
 *           so attackers start at the bottom; both steps are folded into the transform here.
 *   box     The SVG overlay's user space: map * MAP_BOX (viewBox "0 0 1000 1000").
 *   screen  CSS pixels inside the map's on-screen frame, after zoom, pan and view rotation.
 *
 * The world -> map step is an affine map, u = a*x + c*y + e, v = b*x + d*y + f (SVG matrix
 * order). Every map built from valorant-api has |a| = |d| = 0 and |b| = |c| (a quarter-turn
 * rotation and one uniform scale), but nothing here assumes that: distances and shapes are
 * transformed through the full 2x2 linear part, so a non-uniform map would draw ellipses rather
 * than averaged circles.
 */
import type { MapMeta } from "./types";

/** Game units per meter. Riot's v8.09 patch note sets Sky Smoke's radius "410 >>> 415" and the wiki gives 4.15 m. */
export const UU_PER_METER = 100;
/** Side of the SVG viewBox every map overlay uses. */
export const MAP_BOX = 1000;

export type Vec2 = [number, number];

/** u = a*x + c*y + e, v = b*x + d*y + f. */
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const IDENTITY: Affine = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** p -> m2(m1(p)) */
export function compose(m2: Affine, m1: Affine): Affine {
  return {
    a: m2.a * m1.a + m2.c * m1.b,
    b: m2.b * m1.a + m2.d * m1.b,
    c: m2.a * m1.c + m2.c * m1.d,
    d: m2.b * m1.c + m2.d * m1.d,
    e: m2.a * m1.e + m2.c * m1.f + m2.e,
    f: m2.b * m1.e + m2.d * m1.f + m2.f,
  };
}

export function invert(m: Affine): Affine {
  const det = m.a * m.d - m.b * m.c;
  if (!det) throw new Error("transform is not invertible");
  const a = m.d / det;
  const b = -m.b / det;
  const c = -m.c / det;
  const d = m.a / det;
  return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) };
}

export function apply(m: Affine, p: Vec2): Vec2 {
  return [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f];
}

/** The linear part only: for directions and lengths. */
export function applyVec(m: Affine, v: Vec2): Vec2 {
  return [m.a * v[0] + m.c * v[1], m.b * v[0] + m.d * v[1]];
}

export const scaleAffine = (s: number): Affine => ({ a: s, b: 0, c: 0, d: s, e: 0, f: 0 });

/** One quarter turn clockwise inside the unit square, as the pipeline does it: (u, v) -> (1 - v, u). */
const QUARTER_UNIT: Affine = { a: 0, b: 1, c: -1, d: 0, e: 1, f: 0 };
/** One quarter turn about the origin, used by the density-map fallback: (u, v) -> (-v, u). */
const QUARTER_ORIGIN: Affine = { a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 };

function turns(base: Affine, q: Affine, k: number): Affine {
  let m = base;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) m = compose(q, m);
  return m;
}

/**
 * World -> map affine for a map, matching pipeline/geometry.py exactly.
 * Official minimap: u0 = y * xm + xa, v0 = x * ym + ya (valorant-api's published formula, note the
 * swapped axes), with the square crop already folded into xm..ya, then `rot` quarter turns.
 * Fallback (no official minimap): u = y, v = -x, `rot` turns about the origin, then (p - lo) / span.
 */
export function worldToMapAffine(meta: Pick<MapMeta, "rot" | "lo" | "span" | "api">): Affine {
  if (meta.api) {
    const { xm, ym, xa, ya } = meta.api;
    return turns({ a: 0, b: ym, c: xm, d: 0, e: xa, f: ya }, QUARTER_UNIT, meta.rot ?? 0);
  }
  const m = turns({ a: 0, b: -1, c: 1, d: 0, e: 0, f: 0 }, QUARTER_ORIGIN, meta.rot ?? 0);
  const s = 1 / meta.span;
  return compose({ a: s, b: 0, c: 0, d: s, e: -meta.lo[0] * s, f: -meta.lo[1] * s }, m);
}

export class MapTransform {
  readonly toMap: Affine;
  readonly toWorld: Affine;
  /** map units per uu along world x and along world y */
  readonly scaleX: number;
  readonly scaleY: number;
  /** true when one uu is the same map length in every direction and angles are kept */
  readonly uniform: boolean;
  /** true when the map mirrors the world (it never does for valorant-api maps) */
  readonly mirrored: boolean;

  constructor(toMap: Affine) {
    this.toMap = toMap;
    this.toWorld = invert(toMap);
    this.scaleX = Math.hypot(toMap.a, toMap.b);
    this.scaleY = Math.hypot(toMap.c, toMap.d);
    const dot = toMap.a * toMap.c + toMap.b * toMap.d;
    this.uniform = Math.abs(this.scaleX - this.scaleY) <= 1e-9 * Math.max(this.scaleX, this.scaleY) && Math.abs(dot) <= 1e-9 * this.scaleX * this.scaleY;
    this.mirrored = toMap.a * toMap.d - toMap.b * toMap.c < 0;
  }

  static fromMeta(meta: Pick<MapMeta, "rot" | "lo" | "span" | "api">): MapTransform {
    return new MapTransform(worldToMapAffine(meta));
  }

  worldToMap(p: Vec2): Vec2 {
    return apply(this.toMap, p);
  }
  mapToWorld(p: Vec2): Vec2 {
    return apply(this.toWorld, p);
  }
  worldToBox(p: Vec2): Vec2 {
    const [u, v] = this.worldToMap(p);
    return [u * MAP_BOX, v * MAP_BOX];
  }
  boxToWorld(p: Vec2): Vec2 {
    return this.mapToWorld([p[0] / MAP_BOX, p[1] / MAP_BOX]);
  }

  /** Map-space length of `meters` measured along a world direction (any direction when uniform). */
  metersToMap(meters: number, worldDir: Vec2 = [1, 0]): number {
    const l = Math.hypot(worldDir[0], worldDir[1]) || 1;
    const [du, dv] = applyVec(this.toMap, [(worldDir[0] / l) * meters * UU_PER_METER, (worldDir[1] / l) * meters * UU_PER_METER]);
    return Math.hypot(du, dv);
  }
  /** World meters covered by a map-space displacement (exact, whatever the direction). */
  mapVecToMeters(dMap: Vec2): number {
    const [dx, dy] = applyVec(this.toWorld, dMap);
    return Math.hypot(dx, dy) / UU_PER_METER;
  }
  /** Distance in meters between two map points. */
  mapDistanceMeters(p: Vec2, q: Vec2): number {
    return this.mapVecToMeters([q[0] - p[0], q[1] - p[1]]);
  }
  /** Map units per meter. Only meaningful on a uniform map; throws otherwise so callers can't silently average. */
  mapUnitsPerMeter(): number {
    if (!this.uniform) throw new Error("map scale differs by direction; use metersToMap(meters, dir)");
    return this.scaleX * UU_PER_METER;
  }
  /** Map units per meter on a uniform map, else null. */
  mapUnitsPerMeterOrNull(): number | null {
    return this.uniform ? this.scaleX * UU_PER_METER : null;
  }
  /** Meters across the whole map image (its side length). */
  mapSideMeters(): number {
    return this.mapVecToMeters([1, 0]);
  }

  /** Screen-style heading on the map (degrees clockwise from up) of a world yaw. */
  yawToMapHeading(yawDeg: number): number {
    const r = (yawDeg * Math.PI) / 180;
    const [du, dv] = applyVec(this.toMap, [Math.cos(r), Math.sin(r)]);
    return norm360((Math.atan2(du, -dv) * 180) / Math.PI);
  }
  /** World yaw of a map heading (degrees clockwise from up). */
  mapHeadingToYaw(headingDeg: number): number {
    const r = (headingDeg * Math.PI) / 180;
    const [dx, dy] = applyVec(this.toWorld, [Math.sin(r), -Math.cos(r)]);
    return norm360((Math.atan2(dy, dx) * 180) / Math.PI);
  }

  /** SVG `transform` that draws world-unit geometry (cm) in the 1000-unit overlay box. */
  svgMatrix(): string {
    const m = compose(scaleAffine(MAP_BOX), this.toMap);
    return `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`;
  }
}

export function norm360(d: number): number {
  return ((d % 360) + 360) % 360;
}

/** Unit direction of a world yaw. */
export function yawDir(yawDeg: number): Vec2 {
  const r = (yawDeg * Math.PI) / 180;
  return [Math.cos(r), Math.sin(r)];
}

/**
 * The on-screen frame around a map: the square map is drawn `sizePx` CSS pixels wide, then
 * scaled by `zoom` and shifted by `pan` (CSS pixels), optionally turned by `rotationDeg` about
 * the frame's centre. Abilities and the map image go through the same frame, so zoom is applied
 * exactly once and proportions never depend on the viewport.
 */
export interface Viewport {
  sizePx: number;
  zoom: number;
  panX: number;
  panY: number;
  rotationDeg?: number;
  /** device pixels per CSS pixel, only for canvas backing stores */
  dpr?: number;
}

export function mapToScreenAffine(vp: Viewport): Affine {
  const s = vp.sizePx;
  const r = ((vp.rotationDeg ?? 0) * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  // map -> px, rotate about the centre, zoom about the origin, pan
  const toPx = scaleAffine(s);
  const rot: Affine = { a: cos, b: sin, c: -sin, d: cos, e: s / 2 - (cos * s) / 2 + (sin * s) / 2, f: s / 2 - (sin * s) / 2 - (cos * s) / 2 };
  const zoom: Affine = { a: vp.zoom, b: 0, c: 0, d: vp.zoom, e: vp.panX, f: vp.panY };
  return compose(zoom, compose(rot, toPx));
}

export function mapToScreen(vp: Viewport, p: Vec2): Vec2 {
  return apply(mapToScreenAffine(vp), p);
}
export function screenToMap(vp: Viewport, p: Vec2): Vec2 {
  return apply(invert(mapToScreenAffine(vp)), p);
}
/** CSS pixels covered by `meters` on screen, along a world direction. */
export function metersToScreenPx(t: MapTransform, vp: Viewport, meters: number, worldDir: Vec2 = [1, 0]): number {
  return t.metersToMap(meters, worldDir) * vp.sizePx * vp.zoom;
}
/** Device pixels for a canvas backing store. */
export function metersToDevicePx(t: MapTransform, vp: Viewport, meters: number, worldDir: Vec2 = [1, 0]): number {
  return metersToScreenPx(t, vp, meters, worldDir) * (vp.dpr ?? 1);
}

/** CSS transform for the map layer inside its frame (origin 0 0): the same frame as mapToScreenAffine. */
export function viewportCss(vp: Viewport): string {
  return `translate(${vp.panX}px, ${vp.panY}px) scale(${vp.zoom}) translate(50%, 50%) rotate(${vp.rotationDeg ?? 0}deg) translate(-50%, -50%)`;
}

/** Zoom about a screen point, keeping that point fixed. */
export function zoomAt(vp: Viewport, factor: number, at: Vec2, min = 1, max = 8): Viewport {
  const zoom = Math.min(max, Math.max(min, vp.zoom * factor));
  const k = zoom / vp.zoom;
  return clampPan({ ...vp, zoom, panX: at[0] - (at[0] - vp.panX) * k, panY: at[1] - (at[1] - vp.panY) * k });
}

/** Keep the zoomed (and turned) map covering the frame, or centred where it is smaller than the frame. */
export function clampPan(vp: Viewport): Viewport {
  const s = vp.sizePx;
  const r = ((vp.rotationDeg ?? 0) * Math.PI) / 180;
  // half the width of the turned square, and where the map's centre may sit
  const half = (s * vp.zoom * (Math.abs(Math.cos(r)) + Math.abs(Math.sin(r)))) / 2;
  const slack = Math.max(0, half - s / 2);
  const centre = (s * vp.zoom) / 2;
  const clamp = (pan: number) => Math.min(s / 2 + slack, Math.max(s / 2 - slack, pan + centre)) - centre;
  return { ...vp, panX: clamp(vp.panX), panY: clamp(vp.panY) };
}

const CORNERS: Vec2[] = [[0, 0], [1, 0], [0, 1], [1, 1]];

/** Largest zoom (at most 1) that keeps every point of the drawn map in the frame when it is turned. */
export function fitZoom(rotationDeg: number, points: Vec2[] = CORNERS): number {
  const r = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  let max = 0.5;
  for (const [u, v] of points) {
    const x = u - 0.5;
    const y = v - 0.5;
    max = Math.max(max, Math.abs(x * cos - y * sin), Math.abs(x * sin + y * cos));
  }
  return 0.5 / max;
}

/**
 * Turn the map to an angle, keeping what is in the middle of the frame there. A map shown whole
 * stays whole (it shrinks a little when its corners need room); a zoomed one keeps its zoom.
 */
export function turnTo(vp: Viewport, rotationDeg: number, points?: Vec2[]): Viewport {
  const mid: Vec2 = [vp.sizePx / 2, vp.sizePx / 2];
  const deg = norm360(rotationDeg);
  const fit = fitZoom(deg, points);
  if (vp.zoom <= fitZoom(vp.rotationDeg ?? 0, points) + 1e-6) {
    const pan = (vp.sizePx * (1 - fit)) / 2;
    return { ...vp, rotationDeg: deg, zoom: fit, panX: pan, panY: pan };
  }
  const at = screenToMap(vp, mid);
  const next = { ...vp, rotationDeg: deg, zoom: Math.max(vp.zoom, fit) };
  const now = mapToScreen(next, at);
  return clampPan({ ...next, panX: next.panX + mid[0] - now[0], panY: next.panY + mid[1] - now[1] });
}

/**
 * Degrees the map turns when the pointer drags from one frame point to another, so the spot that
 * was grabbed follows the cursor around the middle. Close to the middle the turn is damped:
 * there a pixel of movement would otherwise spin the map.
 */
export function dragTurn(sizePx: number, from: Vec2, to: Vec2): number {
  const c = sizePx / 2;
  const a: Vec2 = [from[0] - c, from[1] - c];
  const b: Vec2 = [to[0] - c, to[1] - c];
  const cross = a[0] * b[1] - a[1] * b[0];
  const min = sizePx * 0.15;
  const near = Math.min(Math.hypot(...a), Math.hypot(...b)) < min;
  return ((near ? cross / (min * min) : Math.atan2(cross, a[0] * b[0] + a[1] * b[1])) * 180) / Math.PI;
}
