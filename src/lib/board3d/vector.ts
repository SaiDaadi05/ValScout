/**
 * Turns the cell grid into clean outlines: walls, floors and boxes become polygons with straight
 * (also diagonal) edges instead of stacks of 0.25 m cells. Pure, so it runs in node tests.
 *
 * Method: trace the boundary of a cell mask (every cell edge between inside and outside, chained
 * into loops with the inside on the left), then simplify each loop with Douglas-Peucker. A diagonal
 * wall drawn as a staircase of cells becomes one straight edge; right-angle corners are kept.
 */
import { COVER, FLOOR, LEDGE, VOID, WALL, type MapModel, type XZ } from "./types.ts";
import { wallHeights } from "./detail.ts";

/** section cuts are measured from levels this far apart (m) */
const CUT_STEP = 1.25;
/** a cell with its height band, and for walls the level a section cut is measured from */
type CellH = [number, number, number, number?];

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

/** True when two non-adjacent edges of the closed loop cross (a loop pinched at a shared corner, as pixel traces can be, does not count). */
export function selfCrossing(l: XZ[]): boolean {
  const k = l.length;
  const cr = (a: XZ, b: XZ, c: XZ) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const bb = l.map((a, i) => {
    const b = l[(i + 1) % k];
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  });
  for (let i = 0; i < k; i++)
    for (let j = i + 2; j < k; j++) {
      if (i === 0 && j === k - 1) continue;
      const A = bb[i];
      const B = bb[j];
      if (A[2] < B[0] - 1e-9 || B[2] < A[0] - 1e-9 || A[3] < B[1] - 1e-9 || B[3] < A[1] - 1e-9) continue;
      const a = l[i];
      const b = l[(i + 1) % k];
      const c = l[j];
      const d = l[(j + 1) % k];
      const d1 = cr(a, b, c);
      const d2 = cr(a, b, d);
      const d3 = cr(c, d, a);
      const d4 = cr(c, d, b);
      if (((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))) return true;
    }
  return false;
}

/** Mask -> simplified polygons in scene meters. clean: straighten them as architecture (cleanLoop). */
export function polygons(mask: Uint8Array, n: number, cell: number, eps = 0.3, minArea = 0.2, clean: boolean | "box" = false): Poly[] {
  const toM = (l: XZ[]) => l.map(([x, y]) => [x * cell, y * cell] as XZ);
  // each loop as drawn (straightened) and its fallbacks: the plain simplified trace, then a finer trace
  const cand = traceLoops(mask, n)
    .map((raw) => {
      const s = toM(simplifyLoop(raw, eps / cell));
      if (s.length < 3 || Math.abs(area(s)) < minArea) return null;
      const opts: XZ[][] = [];
      const fine = toM(simplifyLoop(raw, Math.min(eps, 0.1) / cell));
      if (clean) opts.push(clean === "box" && area(s) < 0 ? rectify(s) : cleanLoop(s), cleanLoop(s, 4, 0.8, 0.1), cleanLoop(fine));
      opts.push(s, fine);
      // straightening (or a coarse simplification) can fold a loop over itself near tight corners
      const A = Math.abs(area(s));
      const ok = opts.filter((l) => l.length >= 3 && Math.sign(area(l)) === Math.sign(area(s)) && Math.abs(Math.abs(area(l)) - A) <= 0.1 * A + 0.5 && !selfCrossing(l));
      return ok.length ? ok : [opts[0]];
    })
    .filter((o): o is XZ[][] => !!o && o[0].length >= 3 && Math.abs(area(o[0])) >= minArea);
  const first = new Map(cand.map((o) => [o[0], o]));
  const polys = nest(cand.map((o) => o[0]));
  // a straightened hole may cut across its outline: fall back to the hole's plainer versions
  for (const p of polys)
    p.holes = p.holes.map((h) => {
      const alts = first.get(h) ?? [h];
      return alts.find((a) => !loopsCross(p.outer, a)) ?? alts[alts.length - 1];
    });
  return polys;
}

/** True when an edge of loop a crosses an edge of loop b. */
export function loopsCross(a: XZ[], b: XZ[]): boolean {
  const cr = (p: XZ, q: XZ, r: XZ) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < a.length; i++) {
    const p = a[i];
    const q = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const r = b[j];
      const t = b[(j + 1) % b.length];
      const d1 = cr(p, q, r);
      const d2 = cr(p, q, t);
      const d3 = cr(r, t, p);
      const d4 = cr(r, t, q);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
  }
  return false;
}

/**
 * A traced box outline that is nearly a rectangle (its area at least `fill` of the smallest rectangle
 * around it) becomes that exact rectangle, turned to the nearest multiple of 45 degrees when within
 * `snapDeg`; anything less box-like (L shapes, trucks, rounded pieces) goes through cleanLoop instead.
 */
export function rectify(loop: XZ[], fill = 0.86, snapDeg = 7): XZ[] {
  const hull = convexHull(loop);
  if (hull.length < 3) return cleanLoop(loop);
  let best: { a: number; u0: number; u1: number; v0: number; v1: number; A: number } | null = null;
  for (let i = 0; i < hull.length; i++) {
    const p0 = hull[i];
    const p1 = hull[(i + 1) % hull.length];
    const a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const c = Math.cos(a);
    const sn = Math.sin(a);
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const [x, z] of hull) {
      const u = x * c + z * sn;
      const v = -x * sn + z * c;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A) best = { a, u0, u1, v0, v1, A };
  }
  if (!best || Math.abs(area(loop)) < fill * best.A) return cleanLoop(loop);
  let { a } = best;
  const k = Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
  if (Math.abs(a - k) <= (snapDeg * Math.PI) / 180) a = k;
  // the rectangle at angle a around the outline's own points (re-measured after any snap)
  const c = Math.cos(a);
  const sn = Math.sin(a);
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const [x, z] of loop) {
    const u = x * c + z * sn;
    const v = -x * sn + z * c;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  const at = (u: number, v: number): XZ => [u * c - v * sn, u * sn + v * c];
  const r = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
  // keep the traced winding
  return Math.sign(area(r)) === Math.sign(area(loop)) ? r : r.reverse();
}

function convexHull(pts: XZ[]): XZ[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: XZ, a: XZ, b: XZ) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: XZ[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: XZ[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/**
 * Architectural cleanup of a traced outline (scene meters, closed). A traced wall is straight only to
 * within a pixel, so: every edge within `snapDeg` of a multiple of 45 degrees takes that exact direction;
 * neighbouring edges that then run the same way within `join` m of each other become one line (a
 * straight wall split in two by the simplifier); corners are re-made where the lines cross. Then
 * points that lie on a line and needle-thin spikes go. Edges that snap to nothing (a real odd angle, or
 * the short facets of a curve) keep their traced points, so curves and intentional angles stay.
 */
export function cleanLoop(loop: XZ[], snapDeg = 4, minEdge = 0.8, join = 0.3): XZ[] {
  let p = loop.slice();
  if (p.length < 4) return p;
  const N = p.length;
  type Line = { ax: number; az: number; dx: number; dz: number; len: number; snap: boolean };
  const lines: Line[] = [];
  for (let i = 0; i < N; i++) {
    const a = p[i];
    const b = p[(i + 1) % N];
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const len = Math.hypot(ex, ez);
    const ang = Math.atan2(ez, ex);
    const k = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
    const snap = len >= minEdge && Math.abs(ang - k) <= (snapDeg * Math.PI) / 180;
    const [dx, dz] = snap ? [Math.round(Math.cos(k) * 1e9) / 1e9, Math.round(Math.sin(k) * 1e9) / 1e9] : [ex / (len || 1), ez / (len || 1)];
    lines.push({ ax: (a[0] + b[0]) / 2, az: (a[1] + b[1]) / 2, dx, dz, len, snap });
  }
  // offset of a line along its normal
  const off = (l: Line) => l.ax * -l.dz + l.az * l.dx;
  // merge runs of snapped edges with the same direction and nearly the same offset (and the short
  // jogs between them) into one line, its offset weighted by length
  const same = (a: Line, b: Line) => a.snap && b.snap && Math.abs(a.dx - b.dx) < 1e-6 && Math.abs(a.dz - b.dz) < 1e-6 && Math.abs(off(a) - off(b)) <= join;
  for (let i = 0; i < N; i++) {
    const a = lines[i];
    // a short unsnapped jog between two same-way snapped edges belongs to them
    const b = lines[(i + 1) % N];
    const c = lines[(i + 2) % N];
    if (a.snap && !b.snap && b.len < 0.6 && same(a, c)) {
      b.snap = true;
      b.dx = a.dx;
      b.dz = a.dz;
      b.ax = (a.ax + c.ax) / 2;
      b.az = (a.az + c.az) / 2;
    }
  }
  for (let i = 0; i < N; i++) {
    const a = lines[i];
    const b = lines[(i + 1) % N];
    if (a !== b && same(a, b)) {
      const o = (off(a) * a.len + off(b) * b.len) / (a.len + b.len);
      for (const l of [a, b]) {
        const d = o - off(l);
        l.ax += -l.dz * d;
        l.az += l.dx * d;
      }
    }
  }
  // corners where consecutive lines cross (or the traced point, when they are parallel or the crossing
  // would move the corner far)
  const out: XZ[] = [];
  for (let i = 0; i < N; i++) {
    const a = lines[(i + N - 1) % N];
    const b = lines[i];
    const v = p[i];
    if (!a.snap && !b.snap) {
      out.push(v);
      continue;
    }
    const cr = a.dx * b.dz - a.dz * b.dx;
    if (Math.abs(cr) < 1e-3) {
      // same line: the point drops out below; offset lines: project onto the snapped one
      const l = b.snap ? b : a;
      const t = (v[0] - l.ax) * l.dx + (v[1] - l.az) * l.dz;
      out.push([l.ax + l.dx * t, l.az + l.dz * t]);
      continue;
    }
    const t = ((b.ax - a.ax) * b.dz - (b.az - a.az) * b.dx) / cr;
    const x = a.ax + a.dx * t;
    const z = a.az + a.dz * t;
    out.push(Math.hypot(x - v[0], z - v[1]) <= 0.6 ? [x, z] : v);
  }
  p = out;
  // drop points on a line, duplicates and needle spikes, until nothing changes
  for (let changed = true; changed && p.length > 3; ) {
    changed = false;
    for (let i = 0; i < p.length && p.length > 3; i++) {
      const a = p[(i + p.length - 1) % p.length];
      const b = p[i];
      const c = p[(i + 1) % p.length];
      const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const dev = perpDist(b, a, c);
      const cosT = l1 > 1e-9 && l2 > 1e-9 ? ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (l1 * l2) : 1;
      const spike = cosT < -0.94 && Math.min(l1, l2) < 0.6;
      if (l1 < 0.02 || dev < 0.03 || spike) {
        p.splice(i, 1);
        changed = true;
        i--;
      }
    }
  }
  return p;
}

export type LayerKind = "floor" | "wall" | "cover" | "ledge";

/** A vertical prism: polygon footprint from y0 to y1 (scene meters). */
export interface Prism {
  poly: Poly;
  y0: number;
  y1: number;
  /** level a section cut is measured from, when not y0 (walls beside a ramp keep one level cut) */
  cb?: number;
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

/** Groups cells by a (y0, y1) key and traces one set of polygons per group (each on its own bounding window). */
function grouped(n: number, cell: number, cells: Iterable<CellH>, eps: number, minArea: number, step = Q, clean: boolean | "box" = false): Prism[] {
  const groups = new Map<string, { y0: number; y1: number; cb?: number; idx: number[]; x0: number; z0: number; x1: number; z1: number }>();
  const r = (v: number) => Math.round(v / step) * step;
  for (const [i, y0, y1, cb] of cells) {
    const k = `${r(y0)}|${r(y1)}|${cb === undefined ? "" : r(cb)}`;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { y0: r(y0), y1: r(y1), cb: cb === undefined ? undefined : r(cb), idx: [], x0: n, z0: n, x1: -1, z1: -1 }));
    g.idx.push(i);
    const x = i % n;
    const z = (i / n) | 0;
    if (x < g.x0) g.x0 = x;
    if (x > g.x1) g.x1 = x;
    if (z < g.z0) g.z0 = z;
    if (z > g.z1) g.z1 = z;
  }
  const out: Prism[] = [];
  for (const g of groups.values()) {
    // a window one cell larger than the group on each side, traced and shifted back into place
    const ox = g.x0 - 1;
    const oz = g.z0 - 1;
    const wn = Math.max(g.x1 - g.x0, g.z1 - g.z0) + 3;
    const mask = new Uint8Array(wn * wn);
    for (const i of g.idx) mask[(((i / n) | 0) - oz) * wn + ((i % n) - ox)] = 1;
    for (const poly of polygons(mask, wn, cell, eps, minArea, clean)) {
      const sh = (l: XZ[]) => l.map(([x, z]) => [x + ox * cell, z + oz * cell] as XZ);
      out.push({ poly: { outer: sh(poly.outer), holes: poly.holes.map(sh) }, y0: g.y0, y1: g.y1, ...(g.cb !== undefined && g.cb !== g.y0 ? { cb: g.cb } : {}) });
    }
  }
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
  // simplified maps: every gentle level change is a smooth surface (up to 30 cm a cell); only authored
  // stairs keep their treads
  const simplify = !!m.config.detail?.simplify;
  const lim = simplify ? 0.3 : 0.15;
  const treads = simplify ? (m.config.detail?.stairs ?? []).filter((s) => !s.ramp).map((s) => s.rect) : [];
  for (let i = 0; i < n * n; i++) {
    if (m.kind[i] !== FLOOR) continue;
    if (treads.length) {
      const x = ((i % n) + 0.5) * m.cell;
      const z = (((i / n) | 0) + 0.5) * m.cell;
      if (treads.some(([x0, z0, x1, z1]) => x >= x0 - 0.3 && x <= x1 + 0.3 && z >= z0 - 0.3 && z <= z1 + 0.3)) continue;
    }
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
    if (hi > (simplify ? 1e-4 : 0.004) && hi < lim) out[i] = 1;
  }
  // simplified maps: the smooth surface also runs two cells under the walls beside it, so where a wall's
  // (pixel-traced) face stands inside a cell the slope shows there too, instead of cell steps
  if (simplify)
    for (let pass = 0; pass < 2; pass++) {
      const add: number[] = [];
      for (let i = 0; i < n * n; i++) {
        if (out[i] || m.kind[i] !== WALL) continue;
        const x = i % n;
        if ((x > 0 && out[i - 1]) || (x < n - 1 && out[i + 1]) || (i >= n && out[i - n]) || (i < n * n - n && out[i + n])) add.push(i);
      }
      for (const i of add) out[i] = 1;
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
  // simplified maps: the ground reaches well under the masses, so no gap opens where a mass edge and the grid disagree
  const slabMask = dilate(walk, n, m.config.detail?.simplify ? 6 : 2);
  const band = dilate(walk, n, Math.max(1, Math.round(1 / m.cell)));
  const floorCells: CellH[] = [];
  const wall: CellH[] = [];
  const core: CellH[] = [];
  // solid = everything that is drawn as wall; its core is what lies more than ~0.75 m inside
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = (m.kind[i] === WALL && !m.authored?.[i]) || (m.kind[i] === VOID && band[i]) ? 1 : 0;
  const notSolid = new Uint8Array(N);
  for (let i = 0; i < N; i++) notSolid[i] = solid[i] ? 0 : 1;
  const rim = dilate(notSolid, n, Math.max(1, Math.round(0.75 / m.cell)));
  const cover: CellH[] = [];
  const ledge: CellH[] = [];
  const slope = slopeCells(m);
  // cliff-edged maps: the band outside the outline is a parapet, not a wall
  const rimH = m.config.detail?.rim?.h;
  const simplify = !!m.config.detail?.simplify;
  const wallH = m.config.detail?.wallTops?.length ? wallHeights(m.config, n, m.cell) : null;
  for (let i = 0; i < N; i++) {
    const k = m.kind[i];
    const f = m.floor[i];
    if (walk[i] && !slope[i] && Math.round(f / FLOOR_STEP) * FLOOR_STEP > base + FLOOR_STEP / 2) floorCells.push([i, base, f]);
    if (k === WALL && m.authored?.[i]) continue;
    const into = rim[i] ? wall : core;
    if (k === WALL) {
      // the section cut is measured from a coarse level (1.25 m steps), so small floor differences don't
      // break a mass's cut top into layers; inside a mass the bottom is hidden, so it sits on the base
      const lv = Math.round((m.wallBase ? Math.max(f, m.wallBase[i]) : f) / CUT_STEP) * CUT_STEP;
      // simplified maps: walls reach down to the base (the part below a floor is hidden by that floor), so a
      // wall run is one piece instead of many thin height bands
      const y0 = into === core || simplify ? base : f;
      into.push([i, y0, Number.isFinite(m.top[i]) ? m.top[i] : f + wallHeight, lv]);
    }
    else if (k === VOID && band[i]) {
      // the band outside the outline matches the wall it backs (same top, same cut level), so an outer wall
      // doesn't read as two layers beside raised ground
      const wb = m.wallBase?.[i];
      const lv = rimH === undefined && wb !== undefined && Number.isFinite(wb) ? Math.max(base, wb) : base;
      const t = rimH !== undefined ? base + rimH : Math.round((lv + (wallH?.[i] ?? wallHeight)) * 2) / 2;
      into.push([i, base, t, Math.round(lv / CUT_STEP) * CUT_STEP]);
    }
    else if (k === COVER) cover.push([i, f, m.top[i]]);
    else if (k === LEDGE) ledge.push([i, f, m.top[i]]);
  }
  // raised floors reach one cell under the walls beside them, so no strip of base floor shows where
  // the (thinner, pixel-traced) wall face stands inside a wall cell
  // (simplified maps: three cells, so a slanted wall face never shows the cell steps of the floor's edge)
  {
    let lvl = new Float32Array(N).fill(-Infinity);
    for (let i = 0; i < N; i++) if (walk[i] && (simplify || !slope[i])) lvl[i] = Math.round(m.floor[i] / FLOOR_STEP) * FLOOR_STEP;
    for (let pass = 0; pass < (simplify ? 3 : 1); pass++) {
      const nx = new Float32Array(lvl);
      for (let i = 0; i < N; i++) {
        if (!solid[i] || (simplify && lvl[i] > -Infinity)) continue;
        const x = i % n;
        const y = (i / n) | 0;
        let hi = lvl[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          hi = Math.max(hi, lvl[yy * n + xx]);
        }
        nx[i] = hi;
      }
      lvl = nx;
    }
    for (let i = 0; i < N; i++) if (solid[i] && !slope[i] && lvl[i] > base + FLOOR_STEP / 2) floorCells.push([i, base, lvl[i]]);
  }
  const fine = m.fine ? fineLayers(m, wall, core, cover, ledge) : null;
  // simplified maps: what the minimap only hints at is left out: tiny stubs, rails against a wall, and thin
  // panels or small bits of box outline stuck to a wall (authored crates are kept as authored)
  if (fine && simplify) {
    const touchesWall = (p: Prism) => {
      const xs = p.poly.outer.map((q) => q[0]);
      const zs = p.poly.outer.map((q) => q[1]);
      const r = 0.4;
      const x0 = Math.max(0, Math.floor((Math.min(...xs) - r) / m.cell));
      const x1 = Math.min(n - 1, Math.floor((Math.max(...xs) + r) / m.cell));
      const z0 = Math.max(0, Math.floor((Math.min(...zs) - r) / m.cell));
      const z1 = Math.min(n - 1, Math.floor((Math.max(...zs) + r) / m.cell));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (m.kind[z * n + x] === WALL) return true;
      return false;
    };
    const thin = (p: Prism) => {
      const xs = p.poly.outer.map((q) => q[0]);
      const zs = p.poly.outer.map((q) => q[1]);
      return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) < 0.8;
    };
    const authoredBox = new Set(fine.cover.slice(fine.cover.length - (m.config.detail?.boxes ?? []).filter((b) => !b.profile).length));
    fine.ledge = fine.ledge.filter((p) => Math.abs(area(p.poly.outer)) >= 1 && !touchesWall(p));
    fine.cover = fine.cover.filter((p) => authoredBox.has(p) || (Math.abs(area(p.poly.outer)) >= 0.6 && !(touchesWall(p) && (thin(p) || Math.abs(area(p.poly.outer)) < 1.5))));
  }
  return {
    base,
    slab: polygons(slabMask, n, m.cell, 0.3, 1),
    floor: grouped(n, m.cell, floorCells, simplify ? 0.25 : 0.2, simplify ? 0.4 : 0.1, FLOOR_STEP, simplify),
    ...(fine ?? {
      wall: grouped(n, m.cell, wall, 0.3, 0.2),
      core: grouped(n, m.cell, core, 0.3, 0.5),
      footprint: polygons(solid, n, m.cell, 0.3, 0.5),
      cover: grouped(n, m.cell, cover, 0.12, 0.05),
      ledge: grouped(n, m.cell, ledge, 0.12, 0.05),
    }),
  };
}

/** outlines traced from pixels are simplified this much (m): diagonals come out straight, corners stay put */
const FINE_EPS = 0.09;

/**
 * Walls, building masses, boxes and ledges traced from the minimap's own pixels, so the 3D outlines sit
 * exactly on the lines of the 2D map. The cell grid still decides what each thing is and how tall it is:
 * every pixel takes the kind and height of its cell (or, for a line pixel at a cell border, of the solid
 * cell next to it). Drawn lines become wall faces with lit tops, the transparent inside of a building
 * becomes its hatched mass, as on the minimap.
 */
function fineLayers(m: MapModel, wall: CellH[], core: CellH[], cover: CellH[], ledge: CellH[]) {
  const n = m.n;
  const { w, cls } = m.fine!;
  const px = m.side / w;
  // per cell: its height band and layer (0 none, 1 solid, 2 cover, 3 ledge)
  const y0 = new Float32Array(n * n);
  const y1 = new Float32Array(n * n);
  const layer = new Uint8Array(n * n);
  const cb = new Float32Array(n * n);
  const put = (list: CellH[], L: number) => {
    for (const [i, a, b, c] of list) {
      y0[i] = a;
      y1[i] = b;
      cb[i] = c ?? a;
      layer[i] = L;
    }
  };
  put(wall, 1);
  put(core, 1);
  put(cover, 2);
  put(ledge, 3);
  const fw: CellH[] = [];
  const fc: CellH[] = [];
  const fb: CellH[] = [];
  const fl: CellH[] = [];
  const foot = new Uint8Array(w * w);
  // boxes: their outline pixels, then the floor-coloured fill those outlines enclose
  const boxLine = new Uint8Array(w * w);
  const boxSrc = new Int32Array(w * w).fill(-1);
  // pixels within 0.6 m of an authored crate belong to that crate (its traced outline is not drawn twice)
  const boxes = (m.config.detail?.boxes ?? []).map((b) => ({ b, r: Math.hypot(b.w, b.d) / 2 + 0.6, co: Math.cos(((b.rot ?? 0) * Math.PI) / 180), si: Math.sin(((b.rot ?? 0) * Math.PI) / 180) }));
  const nearAuthored = (p: number) => {
    if (!boxes.length) return false;
    const x = ((p % w) + 0.5) * px;
    const z = (((p / w) | 0) + 0.5) * px;
    for (const { b, r, co, si } of boxes) {
      const dx = x - b.c[0];
      const dz = z - b.c[1];
      if (Math.abs(dx) > r || Math.abs(dz) > r) continue;
      if (Math.abs(dx * co + dz * si) <= b.w / 2 + 0.6 && Math.abs(-dx * si + dz * co) <= b.d / 2 + 0.6) return true;
    }
    return false;
  };
  const nearBox = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (layer[i] !== 2) continue;
    const x = i % n;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy * n + dx;
        if (j >= 0 && j < n * n && Math.abs((j % n) - x) <= 1) nearBox[j] = 1;
      }
  }
  const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let py = 0; py < w; py++) {
    const cy = Math.min(n - 1, Math.floor((py * n) / w));
    for (let pxi = 0; pxi < w; pxi++) {
      const p = py * w + pxi;
      const k = cls[p];
      const cx = Math.min(n - 1, Math.floor((pxi * n) / w));
      const c = cy * n + cx;
      // floor pixels are floor, except inside a box (its outline is drawn around a floor-coloured fill)
      if (k === 1) continue;
      // the pixel's own cell, else the nearest neighbour that is solid / a box / a ledge
      let src = -1;
      for (const [dx, dy] of near) {
        const xx = cx + dx;
        const yy = cy + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx;
        if (layer[j] && (dx === 0 && dy === 0 ? true : k === 2 || layer[j] === 1)) {
          src = j;
          break;
        }
      }
      if (src < 0) continue;
      const L = layer[src];
      if (L === 1) {
        foot[p] = 1;
        (k === 2 ? fw : fc).push([p, y0[src], y1[src], cb[src]]);
        // a wall line right next to a box cell is part of that box's outline (small walled pockets are boxes)
        if (k === 2 && nearBox[c]) boxLine[p] = 2;
      } else if (L === 2) {
        boxLine[p] = 1;
        boxSrc[p] = src;
      }
      else if (k === 2) fl.push([p, y0[src], y1[src]]);
    }
  }
  {
    // flood the outside of every box outline; what the flood cannot reach is inside a box. The outlines
    // are faint and antialiased, so they are thickened by a pixel first (closing small gaps) and the
    // filled shapes thinned by the same pixel afterwards.
    const grow = (src: Uint8Array, on: number) => {
      const o = new Uint8Array(src);
      for (let i = 0; i < w * w; i++) {
        if (src[i] === on) continue;
        const x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w, x > 0 ? i - w - 1 : -1, x < w - 1 ? i - w + 1 : -1, x > 0 ? i + w - 1 : -1, x < w - 1 ? i + w + 1 : -1])
          if (j >= 0 && j < w * w && src[j] === on) {
            o[i] = on;
            break;
          }
      }
      return o;
    };
    const closed = grow(boxLine.map((v) => (v ? 1 : 0)), 1);
    const out = new Uint8Array(w * w);
    const q: number[] = [];
    for (let i = 0; i < w; i++)
      for (const j of [i, w * w - w + i, i * w, i * w + w - 1])
        if (!closed[j] && !out[j]) {
          out[j] = 1;
          q.push(j);
        }
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
        if (j >= 0 && j < w * w && !out[j] && !closed[j]) {
          out[j] = 1;
          q.push(j);
        }
    }
    // thin back by a pixel: a pixel next to the outside is outside again
    const inside = grow(out, 1);
    for (let i = 0; i < w * w; i++) {
      if (boxLine[i] === 2) continue; // drawn as wall already
      if (inside[i] && !boxLine[i]) continue;
      if (out[i]) continue;
      let src = boxSrc[i];
      if (src < 0) {
        // inside: take the box of the cell this pixel is in, or of the nearest outline pixel to its left
        const cy = Math.min(n - 1, Math.floor((((i / w) | 0) * n) / w));
        const cx = Math.min(n - 1, Math.floor(((i % w) * n) / w));
        src = layer[cy * n + cx] === 2 ? cy * n + cx : -1;
        for (let x = i % w, j = i; src < 0 && x >= 0; x--, j--) if (boxSrc[j] >= 0) src = boxSrc[j];
      }
      if (src >= 0 && !nearAuthored(i)) fb.push([i, y0[src], y1[src]]);
    }
  }
  // authored crates are drawn from their own exact (rotated) footprint, stacked ones on top of the one below
  // shaped (profiled) pieces are drawn by the renderer from their profile
  const exact: Prism[] = (m.config.detail?.boxes ?? []).filter((b) => !b.profile).map((b) => {
    const r = ((b.rot ?? 0) * Math.PI) / 180;
    const co = Math.cos(r);
    const si = Math.sin(r);
    const outer = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => {
      const lx = (u * b.w) / 2;
      const lz = (v * b.d) / 2;
      return [b.c[0] + lx * co - lz * si, b.c[1] + lx * si + lz * co] as XZ;
    });
    const gx = Math.min(n - 1, Math.max(0, Math.floor(b.c[0] / m.cell)));
    const gz = Math.min(n - 1, Math.max(0, Math.floor(b.c[1] / m.cell)));
    const f = m.floor[gz * n + gx] + (b.y0 ?? 0);
    return { poly: { outer, holes: [] }, y0: f, y1: f + b.h };
  });
  if (m.config.detail?.simplify) {
    const solid = simpleSolid(m, w, px, cls, fw.concat(fc));
    return {
      wall: [],
      core: solid,
      // the ground under the masses is exactly their outline
      footprint: solid.filter((p) => p.cb === undefined).map((p) => p.poly),
      cover: grouped(w, px, fb, 0.25, 0.3, Q, "box").concat(exact),
      ledge: grouped(w, px, fl, 0.25, 0.02),
    };
  }
  return {
    wall: grouped(w, px, fw, FINE_EPS, 0.02),
    core: grouped(w, px, fc, FINE_EPS * 1.5, 0.2),
    footprint: polygons(foot, w, px, FINE_EPS * 1.5, 0.2),
    cover: grouped(w, px, fb, FINE_EPS * 0.8, 0.05).concat(exact),
    ledge: grouped(w, px, fl, FINE_EPS * 0.8, 0.02),
  };
}

/**
 * Simplified maps: every wall and filler mass is one solid with one flat top, traced once from the minimap.
 * Holes the minimap leaves inside a mass are filled. The section cut keeps a few coarse levels (so walls by
 * raised ground are cut higher); each level is smoothed (no saw-tooth edge) and drawn as a prism nested in
 * the one below it, so neighbouring levels never leave a gap between them.
 */
function simpleSolid(m: MapModel, w: number, px: number, src: Uint8Array, cells: CellH[]): Prism[] {
  const W = w * w;
  // lines the map clears (teleporter routes) are not floor: they count as transparent here
  const cls = new Uint8Array(src);
  for (let i = 0; i < W; i++) {
    if (cls[i] === 0) continue;
    const c = Math.min(m.n - 1, Math.floor((((i / w) | 0) * px) / m.cell)) * m.n + Math.min(m.n - 1, Math.floor(((i % w) * px) / m.cell));
    if (m.kind[c] === VOID) cls[i] = 0;
  }
  const lv = new Float32Array(W).fill(NaN);
  let base = Infinity;
  let top = -Infinity;
  for (const [p, a, b, c] of cells) {
    lv[p] = Math.round((c ?? a) / CUT_STEP) * CUT_STEP;
    base = Math.min(base, a);
    top = Math.max(top, b);
  }
  if (!Number.isFinite(base)) return [];
  const T = Math.round((m.config.detail?.solidTop ?? top) * 2) / 2;
  // the outside: transparent pixels the image border reaches. Every other transparent pixel is inside a
  // mass (filled), and the outside within 1 m of the map is the band behind the outer walls, measured in
  // pixels (round, not in cell steps)
  const out = new Uint8Array(W);
  const q: number[] = [];
  for (let i = 0; i < w; i++)
    for (const j of [i, W - w + i, i * w, i * w + w - 1])
      if (cls[j] === 0 && !out[j]) {
        out[j] = 1;
        q.push(j);
      }
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
      if (j >= 0 && j < W && !out[j] && cls[j] === 0) {
        out[j] = 1;
        q.push(j);
      }
  }
  // chamfer distance (in pixels) from the map, over the outside
  const d = new Float32Array(W);
  for (let i = 0; i < W; i++) d[i] = out[i] ? 1e9 : 0;
  const D1 = 1;
  const D2 = Math.SQRT2;
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + D1);
      if (y > 0) {
        v = Math.min(v, d[i - w] + D1);
        if (x > 0) v = Math.min(v, d[i - w - 1] + D2);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + D2);
      }
      d[i] = v;
    }
  for (let y = w - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + D1);
      if (y < w - 1) {
        v = Math.min(v, d[i + w] + D1);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + D2);
        if (x > 0) v = Math.min(v, d[i + w - 1] + D2);
      }
      d[i] = v;
    }
  const bandPx = 1 / px;
  const solidRects = m.config.detail?.solid ?? [];
  const inSolid = (i: number) => {
    if (!solidRects.length) return false;
    const x = ((i % w) + 0.5) * px;
    const z = (((i / w) | 0) + 0.5) * px;
    return solidRects.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  };
  const pits = m.config.detail?.pits ?? [];
  const inPit = (i: number) => {
    if (!pits.length) return false;
    const x = ((i % w) + 0.5) * px;
    const z = (((i / w) | 0) + 0.5) * px;
    return pits.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  };
  // the outer band: a low rim instead of a full wall where the map's edge is a cliff (detail.rim)
  const rimH = m.config.detail?.rim?.h;
  const rimMask = new Uint8Array(W);
  const want = new Uint8Array(W);
  for (let i = 0; i < W; i++) {
    if (inPit(i) && Number.isNaN(lv[i])) want[i] = 0;
    else if (out[i] && rimH !== undefined && d[i] <= bandPx && !inSolid(i)) {
      rimMask[i] = 1;
      want[i] = 0;
    } else if (out[i]) want[i] = d[i] <= bandPx || inSolid(i) ? 1 : 0;
    else if (!Number.isNaN(lv[i]) || inSolid(i)) want[i] = 1;
    else {
      // a transparent pixel inside the map is filled, unless the map made its cell walkable (detail.walkable)
      const c = Math.min(m.n - 1, Math.floor((((i / w) | 0) * px) / m.cell)) * m.n + Math.min(m.n - 1, Math.floor(((i % w) * px) / m.cell));
      want[i] = cls[i] === 0 && m.kind[c] !== FLOOR && m.kind[c] !== COVER && m.kind[c] !== LEDGE ? 1 : 0;
    }
    if (!want[i]) lv[i] = NaN;
  }
  // new pixels take the level of the nearest solid pixel
  const fr: number[] = [];
  for (let i = 0; i < W; i++) if (!Number.isNaN(lv[i])) fr.push(i);
  for (let h = 0; h < fr.length; h++) {
    const i = fr[h];
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
      if (j >= 0 && j < W && want[j] && Number.isNaN(lv[j])) {
        lv[j] = lv[i];
        fr.push(j);
      }
  }
  const solid = new Uint8Array(W);
  for (let i = 0; i < W; i++) solid[i] = Number.isNaN(lv[i]) ? 0 : 1;
  // each separate mass is cut at its most common level, so its cut top is one flat surface
  {
    const comp = new Int32Array(W).fill(-1);
    for (let s0 = 0; s0 < W; s0++) {
      if (!solid[s0] || comp[s0] >= 0) continue;
      const list = [s0];
      comp[s0] = s0;
      const count = new Map<number, number>();
      for (let h = 0; h < list.length; h++) {
        const i = list[h];
        count.set(lv[i], (count.get(lv[i]) ?? 0) + 1);
        const x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
          if (j >= 0 && j < W && solid[j] && comp[j] < 0) {
            comp[j] = s0;
            list.push(j);
          }
      }
      let mode = lv[s0];
      for (const [v, c] of count) if (c > (count.get(mode) ?? 0)) mode = v;
      for (const i of list) lv[i] = mode;
    }
  }
  const levels = [...new Set(Array.from(lv).filter((v) => !Number.isNaN(v)))].sort((a, b) => a - b);
  const res: Prism[] = [];
  let prev: Uint8Array = solid;
  levels.forEach((L, k) => {
    let mask: Uint8Array;
    if (k === 0) mask = solid;
    else {
      // every mass has one level, so its pixels are exactly its outline (no smoothing: corners stay square)
      mask = new Uint8Array(W);
      for (let i = 0; i < W; i++) mask[i] = prev[i] && lv[i] >= L - 1e-6 ? 1 : 0;
    }
    for (const poly of polygons(mask, w, px, 0.3, k === 0 ? 0.5 : 25, true)) res.push({ poly, y0: base, y1: T, ...(L !== base ? { cb: L } : {}) });
    prev = mask;
  });
  if (rimH !== undefined) for (const poly of polygons(rimMask, w, px, 0.3, 0.5, true)) res.push({ poly, y0: base, y1: base + rimH });
  return res;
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
