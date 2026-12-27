/**
 * Queries against a MapModel: floor height, standable spots, snapping and line of sight.
 * Everything works on the model's grid (0.25 m cells), so a query costs a few hundred array reads.
 */
import { COVER, FLOOR, VOID, type MapModel, type Vec3Like, type XZ } from "./types.ts";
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
  const h = (c(x0, z0) * (1 - tx) + c(x0 + 1, z0) * tx) * (1 - tz) + (c(x0, z0 + 1) * (1 - tx) + c(x0 + 1, z0 + 1) * tx) * tz;
  // at a hard edge (a ledge, a step, a platform side) the corners average the two levels: stand on this
  // cell's own level instead, so a player at the edge of a platform is on it, not half way down
  const own = m.floor[z0 * n + x0];
  const k = m.kind[z0 * n + x0];
  return (k === FLOOR || k === COVER) && Math.abs(h - own) > 0.15 ? own : h;
}

/** A surface a player can stand on at one spot. */
export interface Surface {
  y: number;
  kind: "floor" | "deck" | "box";
}

/**
 * Every surface a player could stand on at (x, z), lowest first: the ground floor, any stacked floor
 * (bridge, heaven) above it, and the top of a box. Places under a deck keep the ground floor.
 */
export function surfacesAt(m: MapModel, x: number, z: number): Surface[] {
  const out: Surface[] = [];
  const i = cellOf(m, x, z);
  if (i !== null && m.kind[i] === FLOOR) out.push({ y: floorAt(m, x, z), kind: "floor" });
  if (i !== null && m.kind[i] === COVER) out.push({ y: m.top[i], kind: "box" });
  for (const d of decksOf(m)) if (x >= d.bb[0] && x <= d.bb[2] && z >= d.bb[1] && z <= d.bb[3] && pointInPoly(d.poly, x, z)) out.push({ y: d.y1, kind: "deck" });
  return out.sort((a, b) => a.y - b.y);
}

/**
 * The surface at (x, z) closest to height `y` (a player's last known feet height), so someone moving
 * under a bridge stays under it and someone on the bridge stays on it. Never just the highest.
 */
export function surfaceNear(m: MapModel, x: number, z: number, y: number): Surface | null {
  let best: Surface | null = null;
  for (const s of surfacesAt(m, x, z)) if (!best || Math.abs(s.y - y) < Math.abs(best.y - y)) best = s;
  return best;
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

// ---------- things that go on walls (cameras, sensors, tripwires) ----------

const solidAt = (m: MapModel, x: number, z: number) => {
  const i = cellOf(m, x, z);
  return i !== null && m.kind[i] !== FLOOR && m.kind[i] !== VOID;
};

/** Unit direction pointing away from the solids within 1 m of a floor spot, squared up when nearly straight. */
function awayFromSolids(m: MapModel, x: number, z: number): [number, number] | null {
  let sx = 0;
  let sz = 0;
  const k = Math.ceil(1 / m.cell);
  for (let j = -k; j <= k; j++)
    for (let i = -k; i <= k; i++) {
      const d = Math.hypot(i, j) * m.cell;
      if (!d || d > 1 || !solidAt(m, x + i * m.cell, z + j * m.cell)) continue;
      sx -= (i * m.cell) / (d * d * d);
      sz -= (j * m.cell) / (d * d * d);
    }
  const l = Math.hypot(sx, sz);
  if (l < 1e-6) return null;
  sx /= l;
  sz /= l;
  if (Math.abs(sx) < 0.25) return [0, Math.sign(sz)];
  if (Math.abs(sz) < 0.25) return [Math.sign(sx), 0];
  return [sx, sz];
}

export interface Mount {
  x: number;
  z: number;
  /** direction out of the wall, into the open */
  out: [number, number];
  /** top of the solid it is on, absolute height */
  top: number;
}

/**
 * Where something fixed to a wall sits for a click at (x, z): the open spot right against the wall,
 * and the way out of it. `face` is the clicked wall face's direction when a face was clicked;
 * without it (a wall top, or the floor beside a wall) the nearest wall edge within `maxM` is used.
 */
export function mountOnWall(m: MapModel, x: number, z: number, face: [number, number] | null = null, maxM = 6): Mount | null {
  let px = x;
  let pz = z;
  const step = m.cell / 5;
  if (face) {
    let d = 0;
    while (d <= 1 && !standable(m, x + face[0] * d, z + face[1] * d)) d += step;
    if (d > 1) face = null;
    else {
      px = x + face[0] * d;
      pz = z + face[1] * d;
    }
  }
  if (!face) {
    // the closest wall edge in a straight line: from the floor up to a wall, from a wall top out to the floor
    const inOpen = standable(m, x, z);
    let best: [number, number, number] | null = null;
    for (let a = 0; a < 72; a++) {
      const dx = Math.cos((a * Math.PI) / 36);
      const dz = Math.sin((a * Math.PI) / 36);
      let d = 0;
      while (d < maxM && standable(m, x + dx * d, z + dz * d) === inOpen) d += step;
      const ends = inOpen ? solidAt(m, x + dx * d, z + dz * d) : true;
      if (d < maxM && ends && (!best || d < best[0])) best = [d, dx, dz];
    }
    if (!best) return null;
    const d = inOpen ? best[0] - step : best[0];
    px = x + best[1] * d;
    pz = z + best[2] * d;
  }
  const out = face ?? awayFromSolids(m, px, pz);
  if (!out) return null;
  // sit right against the wall, and read the height of what it is on
  let d = 0;
  while (d < 1 && standable(m, px - out[0] * (d + step), pz - out[1] * (d + step))) d += step;
  px -= out[0] * d;
  pz -= out[1] * d;
  let top = -Infinity;
  for (let k = 1; k <= 8; k++) if (solidAt(m, px - out[0] * step * k, pz - out[1] * step * k)) top = Math.max(top, solidTopAt(m, px - out[0] * step * k, pz - out[1] * step * k));
  return Number.isFinite(top) ? { x: px, z: pz, out, top } : null;
}

export interface WireSpan {
  a: [number, number];
  b: [number, number];
  /** true when both ends touch something solid at the wire's height and it is no longer than `max` */
  ok: boolean;
}

/** A level wire through (x, z) at height y along a ground direction: out both ways until something solid. */
export function wireSpan(m: MapModel, x: number, y: number, z: number, dirX: number, dirZ: number, max: number): WireSpan {
  const l = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / l;
  const uz = dirZ / l;
  const step = m.cell / 5;
  const blocked = (d: number) => solidTopAt(m, x + ux * d, z + uz * d) > y;
  // a spot saved just inside the wall it is on starts from the open side
  let s = 0;
  while (s < 1 && blocked(s)) s += step;
  const reach = (sign: 1 | -1): [number, boolean] => {
    for (let d = step; d <= max + step; d += step) {
      const at = s + sign * d;
      const i = cellOf(m, x + ux * at, z + uz * at);
      if (i === null || m.kind[i] === VOID) return [at, false]; // off the map: nothing to hold it
      if (blocked(at)) return [at, true];
    }
    return [s + sign * max, false];
  };
  const [back, backHit] = reach(-1);
  const [ahead, aheadHit] = reach(1);
  const ok = !blocked(s) && backHit && aheadHit && ahead - back <= max + 2 * step;
  const from = backHit ? back : s;
  const to = ok ? ahead : Math.min(ahead, from + max);
  return { a: [x + ux * from, z + uz * from], b: [x + ux * to, z + uz * to], ok };
}

/** The shortest wire across a floor spot that both ends can hold: straight across the map's axes first, then its diagonals. */
export function wireThrough(m: MapModel, x: number, y: number, z: number, max: number): { x: number; z: number; dir: [number, number] } | null {
  for (const turn of [0, Math.PI / 4]) {
    let best: { len: number; w: WireSpan; dir: [number, number] } | null = null;
    for (const a of [turn, turn + Math.PI / 2]) {
      const dir: [number, number] = [Math.cos(a), Math.sin(a)];
      const w = wireSpan(m, x, y, z, dir[0], dir[1], max);
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      if (w.ok && (!best || len < best.len)) best = { len, w, dir };
    }
    if (best) {
      // sit just off the first wall, on open floor
      const s = m.cell / 5;
      return { x: best.w.a[0] + best.dir[0] * s, z: best.w.a[1] + best.dir[1] * s, dir: best.dir };
    }
  }
  return null;
}
