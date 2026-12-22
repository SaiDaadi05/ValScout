/**
 * Turns the cell grid into clean outlines: walls, floors and boxes become polygons with straight
 * (also diagonal) edges instead of stacks of 0.25 m cells. Pure, so it runs in node tests.
 *
 * Method: trace the boundary of a cell mask (every cell edge between inside and outside, chained
 * into loops with the inside on the left), then simplify each loop with Douglas-Peucker. A diagonal
 * wall drawn as a staircase of cells becomes one straight edge; right-angle corners are kept.
 */
import { COVER, FLOOR, LEDGE, VOID, WALL, type MapModel, type XZ } from "./types.ts";

export interface Poly {
  outer: XZ[];
  holes: XZ[][];
}

/** Closed loops (in cell units) around the true cells of `mask`. Outer loops are counter-clockwise in x/z, holes clockwise. */
export function traceLoops(mask: Uint8Array, n: number): XZ[][] {
  // directed edges keyed by start vertex; vertex id = y * (n + 1) + x
  const out = new Map<number, number[]>();
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const a = y0 * (n + 1) + x0;
    const b = y1 * (n + 1) + x1;
    const l = out.get(a);
    if (l) l.push(b);
    else out.set(a, [b]);
  };
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && mask[y * n + x] === 1;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!at(x, y)) continue;
      // inside on the left when walking (x right, y down => clockwise on screen)
      if (!at(x, y - 1)) add(x + 1, y, x, y);
      if (!at(x + 1, y)) add(x + 1, y + 1, x + 1, y);
      if (!at(x, y + 1)) add(x, y + 1, x + 1, y + 1);
      if (!at(x - 1, y)) add(x, y, x, y + 1);
    }
  const loops: XZ[][] = [];
  const W = n + 1;
  for (const [start] of out) {
    while ((out.get(start)?.length ?? 0) > 0) {
      const loop: XZ[] = [];
      let a = start;
      let prev = -1;
      for (let guard = 0; guard < 4 * n * n; guard++) {
        const l = out.get(a);
        if (!l || !l.length) break;
        let k = 0;
        if (l.length > 1 && prev >= 0) {
          // at a pinch point, turn so the loop keeps hugging the same region
          const px = (a % W) - (prev % W);
          const py = Math.floor(a / W) - Math.floor(prev / W);
          let best = -Infinity;
          l.forEach((b, j) => {
            const bx = (b % W) - (a % W);
            const by = Math.floor(b / W) - Math.floor(a / W);
            const cross = px * by - py * bx;
            if (cross > best) {
              best = cross;
              k = j;
            }
          });
        }
        const b = l.splice(k, 1)[0];
        loop.push([a % W, Math.floor(a / W)]);
        prev = a;
        a = b;
        if (a === start) break;
      }
      if (loop.length >= 4) loops.push(loop);
    }
  }
  return loops;
}

export function area(p: XZ[]) {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]);
  return s / 2;
}

function perpDist(p: XZ, a: XZ, b: XZ) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L = Math.hypot(dx, dz);
  if (L < 1e-9) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs(dx * (a[1] - p[1]) - (a[0] - p[0]) * dz) / L;
}

function dp(pts: XZ[], eps: number): XZ[] {
  if (pts.length < 3) return pts;
  let idx = -1;
  let md = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > md) {
      md = d;
      idx = i;
    }
  }
  if (md <= eps) return [pts[0], pts[pts.length - 1]];
  const l = dp(pts.slice(0, idx + 1), eps);
  const r = dp(pts.slice(idx), eps);
  return l.slice(0, -1).concat(r);
}

/** Douglas-Peucker on a closed loop, anchored at its two farthest-apart corners so it is stable. */
export function simplifyLoop(loop: XZ[], eps: number): XZ[] {
  if (loop.length <= 4) return loop;
  // drop collinear points first
  const c: XZ[] = [];
  for (let i = 0; i < loop.length; i++) {
    const p = loop[(i + loop.length - 1) % loop.length];
    const q = loop[i];
    const r = loop[(i + 1) % loop.length];
    if ((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) !== 0) c.push(q);
  }
  if (c.length <= 4) return c;
  const i0 = 0;
  let i1 = 0;
  let md = -1;
  for (let i = 0; i < c.length; i++) {
    const d = Math.hypot(c[i][0] - c[0][0], c[i][1] - c[0][1]);
    if (d > md) {
      md = d;
      i1 = i;
    }
  }
  const a = c.slice(i0, i1 + 1);
  const b = c.slice(i1).concat([c[0]]);
  const out = dp(a, eps).slice(0, -1).concat(dp(b, eps).slice(0, -1));
  return out.length >= 3 ? out : c;
}

/** Nest loops into polygons: every hole goes to the smallest outer loop that contains it. */
export function nest(loops: XZ[][]): Poly[] {
  const outers = loops.filter((l) => area(l) < 0).map((l) => ({ l, a: -area(l), holes: [] as XZ[][] }));
  for (const h of loops.filter((l) => area(l) > 0)) {
    const p = h[0];
    let best: (typeof outers)[number] | null = null;
    for (const o of outers) if (o.a > area(h) && inside(o.l, p[0] + 0.01, p[1] + 0.01) && (!best || o.a < best.a)) best = o;
    best?.holes.push(h);
  }
  return outers.map((o) => ({ outer: o.l, holes: o.holes }));
}

function inside(p: XZ[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i];
    const [xj, zj] = p[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** Mask -> simplified polygons in scene meters. */
export function polygons(mask: Uint8Array, n: number, cell: number, eps = 0.3, minArea = 0.2): Poly[] {
  const loops = traceLoops(mask, n)
    .map((l) => simplifyLoop(l, eps / cell))
    .filter((l) => l.length >= 3 && Math.abs(area(l)) * cell * cell >= minArea)
    .map((l) => l.map(([x, y]) => [x * cell, y * cell] as XZ));
  return nest(loops);
}

export type LayerKind = "floor" | "wall" | "cover" | "ledge";

/** A vertical prism: polygon footprint from y0 to y1 (scene meters). */
export interface Prism {
  poly: Poly;
  y0: number;
  y1: number;
}

export interface VectorMap {
  /** lowest floor height: the base slab and the outer wall band stand on it */
  base: number;
  /** the walkable footprint (reaching a little under walls so no gap shows at their foot), flat at `base` */
  slab: Poly[];
  /** floor levels above the base, one prism per level (stairs come out as treads) */
  floor: Prism[];
  /** walls and the rim (outer ~0.75 m) of building masses, including a 1 m band around the map */
  wall: Prism[];
  /** inside of thick masses: drawn as a hatched section (poché) when walls are cut */
  core: Prism[];
  /** ground plan of every solid (walls and cores), for the hatch under them */
  footprint: Poly[];
  /** boxes and crates */
  cover: Prism[];
  /** low free-standing lines: steps, railings, low walls */
  ledge: Prism[];
}

const Q = 0.05;
/** floor levels are drawn in 10 cm terraces: ramps read as ramps, steps and stairs keep their edges */
const FLOOR_STEP = 0.1;
const q = (v: number) => Math.round(v / Q) * Q;

/** Groups cells by a (y0, y1) key and traces one set of polygons per group. */
function grouped(n: number, cell: number, cells: Iterable<[number, number, number]>, eps: number, minArea: number, step = Q): Prism[] {
  const groups = new Map<string, { y0: number; y1: number; mask: Uint8Array }>();
  const r = (v: number) => Math.round(v / step) * step;
  for (const [i, y0, y1] of cells) {
    const k = `${r(y0)}|${r(y1)}`;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { y0: r(y0), y1: r(y1), mask: new Uint8Array(n * n) }));
    g.mask[i] = 1;
  }
  const out: Prism[] = [];
  for (const g of groups.values()) for (const poly of polygons(g.mask, n, cell, eps, minArea)) out.push({ poly, y0: g.y0, y1: g.y1 });
  return out;
}

/**
 * The model as clean prisms per layer. Cells with the same kind, floor and top become one outline,
 * so authored heights (window sills, stacked crates, raised floors, stairs) all come through.
 */
/**
 * Floor cells on a gentle slope (the blended ramps between areas of different height): every walkable
 * neighbour is within 15 cm and at least one differs. They are drawn as a smooth surface instead of
 * 10 cm terraces, which read as jagged contour lines. Stairs (18 cm treads) and hard steps stay terraces.
 */
export function slopeCells(m: MapModel): Uint8Array {
  const n = m.n;
  const out = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (m.kind[i] !== FLOOR) continue;
    const x = i % n;
    const y = (i / n) | 0;
    let hi = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
      const j = yy * n + xx;
      if (m.kind[j] !== FLOOR) continue;
      hi = Math.max(hi, Math.abs(m.floor[j] - m.floor[i]));
    }
    if (hi > 0.004 && hi < 0.15) out[i] = 1;
  }
  return out;
}

export function vectorize(m: MapModel, wallHeight = m.config.wallHeight.m): VectorMap {
  const n = m.n;
  const N = n * n;
  const walk = new Uint8Array(N);
  let base = Infinity;
  for (let i = 0; i < N; i++)
    if (m.kind[i] === FLOOR || m.kind[i] === COVER || m.kind[i] === LEDGE) {
      walk[i] = 1;
      base = Math.min(base, m.floor[i]);
    }
  if (!Number.isFinite(base)) base = 0;
  base = q(base);
  const slabMask = dilate(walk, n, 2);
  const band = dilate(walk, n, Math.max(1, Math.round(1 / m.cell)));
  const floorCells: [number, number, number][] = [];
  const wall: [number, number, number][] = [];
  const core: [number, number, number][] = [];
  // solid = everything that is drawn as wall; its core is what lies more than ~0.75 m inside
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = (m.kind[i] === WALL && !m.authored?.[i]) || (m.kind[i] === VOID && band[i]) ? 1 : 0;
  const notSolid = new Uint8Array(N);
  for (let i = 0; i < N; i++) notSolid[i] = solid[i] ? 0 : 1;
  const rim = dilate(notSolid, n, Math.max(1, Math.round(0.75 / m.cell)));
  const cover: [number, number, number][] = [];
  const ledge: [number, number, number][] = [];
  const slope = slopeCells(m);
  // cliff-edged maps: the band outside the outline is a parapet, not a wall
  const rimH = m.config.detail?.rim?.h;
  for (let i = 0; i < N; i++) {
    const k = m.kind[i];
    const f = m.floor[i];
    if (walk[i] && !slope[i] && Math.round(f / FLOOR_STEP) * FLOOR_STEP > base + FLOOR_STEP / 2) floorCells.push([i, base, f]);
    if (k === WALL && m.authored?.[i]) continue;
    const into = rim[i] ? wall : core;
    if (k === WALL) into.push([i, f, Number.isFinite(m.top[i]) ? m.top[i] : f + wallHeight]);
    else if (k === VOID && band[i]) into.push([i, base, base + (rimH ?? wallHeight)]);
    else if (k === COVER) cover.push([i, f, m.top[i]]);
    else if (k === LEDGE) ledge.push([i, f, m.top[i]]);
  }
  return {
    base,
    slab: polygons(slabMask, n, m.cell, 0.3, 1),
    floor: grouped(n, m.cell, floorCells, 0.2, 0.1, FLOOR_STEP),
    wall: grouped(n, m.cell, wall, 0.3, 0.2),
    core: grouped(n, m.cell, core, 0.3, 0.5),
    footprint: polygons(solid, n, m.cell, 0.3, 0.5),
    cover: grouped(n, m.cell, cover, 0.12, 0.05),
    ledge: grouped(n, m.cell, ledge, 0.12, 0.05),
  };
}

function dilate(mask: Uint8Array, n: number, r: number): Uint8Array {
  let cur = mask;
  for (let k = 0; k < r; k++) {
    const nx = new Uint8Array(cur);
    for (let i = 0; i < n * n; i++) {
      if (cur[i]) continue;
      const x = i % n;
      const y = (i / n) | 0;
      for (let dy = -1; dy <= 1 && !nx[i]; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < n && yy < n && cur[yy * n + xx]) {
            nx[i] = 1;
            break;
          }
        }
    }
    cur = nx;
  }
  return cur;
}
