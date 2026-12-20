/**
 * Queries against a MapModel: floor height, standable spots, snapping and line of sight.
 * Everything works on the model's grid (0.25 m cells), so a query costs a few hundred array reads.
 */
import { COVER, FLOOR, type MapModel, type Vec3Like } from "./types.ts";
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
export function lineOfSight(m: MapModel, a: Vec3Like, b: Vec3Like): SightResult {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const flat = Math.hypot(dx, dz);
  const distance = Math.hypot(flat, dy);
  const steps = Math.max(1, Math.ceil(flat / (m.cell / 4)));
  const ia = cellOf(m, a[0], a[2]);
  const ib = cellOf(m, b[0], b[2]);
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = a[0] + dx * t;
    const z = a[2] + dz * t;
    const i = cellOf(m, x, z);
    if (i === null) return { clear: false, t, distance };
    if (i === ia || i === ib) continue;
    const y = a[1] + dy * t;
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
