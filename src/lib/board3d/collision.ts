/**
 * Queries against a MapModel: floor height, standable spots, snapping and line of sight.
 * Everything works on the model's grid (0.25 m cells), so a query costs a few hundred array reads.
 */
import { COVER, FLOOR, type MapModel, type Vec3Like, type XZ } from "./types.ts";
import { pointInPoly, zonePoly } from "./detail.ts";
import { nearestCell } from "./geometry.ts";

export function cellOf(m: MapModel, x: number, z: number): number | null {
  const cx = Math.floor(x / m.cell);
  const cz = Math.floor(z / m.cell);
  if (cx < 0 || cz < 0 || cx >= m.n || cz >= m.n) return null;
  return cz * m.n + cx;
}

/** Height of the walkable surface at (x, z): bilinear over the grid corners, as the floor mesh is drawn. */
export function floorAt(m: MapModel, x: number, z: number): number {
  const n = m.n;
  const fx = Math.min(n - 1e-6, Math.max(0, x / m.cell));
  const fz = Math.min(n - 1e-6, Math.max(0, z / m.cell));
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const tx = fx - x0;
  const tz = fz - z0;
  const c = (xx: number, zz: number) => m.corner[zz * (n + 1) + xx];
  return (c(x0, z0) * (1 - tx) + c(x0 + 1, z0) * tx) * (1 - tz) + (c(x0, z0 + 1) * (1 - tx) + c(x0 + 1, z0 + 1) * tx) * tz;
}

/** True when a player can stand at (x, z): open floor, not inside a wall, box or off the map. */
export function standable(m: MapModel, x: number, z: number): boolean {
  const i = cellOf(m, x, z);
  return i !== null && m.kind[i] === FLOOR;
}

/** Top of a box at (x, z), or null when there is no box there. */
export function coverTopAt(m: MapModel, x: number, z: number): number | null {
  const i = cellOf(m, x, z);
  return i !== null && m.kind[i] === COVER ? m.top[i] : null;
}

/**
 * The nearest standable spot to (x, z), within `maxM` meters, or null. Used so an agent dropped on
 * a wall line lands on the floor beside it instead of inside the wall.
 */
export function snapToFloor(m: MapModel, x: number, z: number, maxM = 6): [number, number] | null {
  if (standable(m, x, z)) return [x, z];
  const c = nearestCell(m.kind, m.n, Math.floor(x / m.cell), Math.floor(z / m.cell), FLOOR, Math.ceil(maxM / m.cell));
  if (c === null) return null;
  return [((c % m.n) + 0.5) * m.cell, (((c / m.n) | 0) + 0.5) * m.cell];
}

/** Height of whatever blocks sight in the cell under (x, z): the floor on open ground, else the solid's top. */
export function solidTopAt(m: MapModel, x: number, z: number): number {
  const i = cellOf(m, x, z);
  if (i === null) return Infinity;
  return m.kind[i] === FLOOR ? floorAt(m, x, z) : m.top[i];
}

export interface SightResult {
  clear: boolean;
  /** 0..1 along the segment where it is first blocked (1 when clear) */
  t: number;
  /** meters between the two points */
  distance: number;
}

/**
 * Straight line of sight between two points, against walls, boxes, ledges and floor heights.
 * Steps a quarter cell at a time; the end points' own cells are skipped so a point standing next to
 * a box can still see over it if the line rises above the box.
 */
/** Deck slabs (stacked floors) with a bounding box, cached per model. */
const deckCache = new WeakMap<MapModel, { poly: XZ[]; y0: number; y1: number; bb: [number, number, number, number] }[]>();
function decksOf(m: MapModel) {
  let d = deckCache.get(m);
  if (!d) {
    d = (m.config.detail?.decks ?? []).map((k) => {
      const poly = zonePoly(k);
      const xs = poly.map((p) => p[0]);
      const zs = poly.map((p) => p[1]);
      return { poly, y0: k.y - (k.t ?? 0.4), y1: k.y, bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as [number, number, number, number] };
    });
    deckCache.set(m, d);
  }
  return d;
}

/** True when the point is inside a deck slab. */
export function inDeck(m: MapModel, x: number, y: number, z: number): boolean {
  for (const d of decksOf(m)) if (y >= d.y0 && y <= d.y1 && x >= d.bb[0] && x <= d.bb[2] && z >= d.bb[1] && z <= d.bb[3] && pointInPoly(d.poly, x, z)) return true;
  return false;
}

/** Highest deck surface at (x, z) at or below `y` (null when there is none). */
export function deckAt(m: MapModel, x: number, z: number, y = Infinity): number | null {
  let best: number | null = null;
  for (const d of decksOf(m)) if (d.y1 <= y && x >= d.bb[0] && x <= d.bb[2] && z >= d.bb[1] && z <= d.bb[3] && pointInPoly(d.poly, x, z) && (best === null || d.y1 > best)) best = d.y1;
  return best;
}

export function lineOfSight(m: MapModel, a: Vec3Like, b: Vec3Like): SightResult {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const flat = Math.hypot(dx, dz);
  const distance = Math.hypot(flat, dy);
  const hasDecks = (m.config.detail?.decks?.length ?? 0) > 0;
  // with decks, also step through height so a steep line cannot skip over a 40 cm slab
  const steps = Math.max(1, Math.ceil(flat / (m.cell / 4)), hasDecks ? Math.ceil(Math.abs(dy) / 0.1) : 1);
  const ia = cellOf(m, a[0], a[2]);
  const ib = cellOf(m, b[0], b[2]);
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = a[0] + dx * t;
    const z = a[2] + dz * t;
    const i = cellOf(m, x, z);
    if (i === null) return { clear: false, t, distance };
    const y = a[1] + dy * t;
    // a deck slab blocks even in the end points' own cells (standing right under it)
    if (hasDecks && inDeck(m, x, y, z)) return { clear: false, t, distance };
    if (i === ia || i === ib) continue;
    if (y < solidTopAt(m, x, z) - 0.02) return { clear: false, t, distance };
  }
  return { clear: true, t: 1, distance };
}

/** Distance (meters) along a ground direction until a solid at least `minHeight` above the start's floor, capped at `max`. */
export function rayToSolid(m: MapModel, x: number, z: number, dirX: number, dirZ: number, max: number, minHeight = 1): number {
  const l = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / l;
  const uz = dirZ / l;
  const step = m.cell / 3;
  const h0 = floorAt(m, x, z);
  let d = 0;
  // ignore the wall the ability is mounted on
  while (d < Math.min(max, 1.5) && solidTopAt(m, x + ux * d, z + uz * d) > h0 + minHeight) d += step;
  while (d < max) {
    const top = solidTopAt(m, x + ux * (d + step), z + uz * (d + step));
    if (top > h0 + minHeight) break;
    d += step;
  }
  return Math.min(max, d + step);
}
