/**
 * Geometry on the flat map, in the 1000-unit map box: what can be seen from a spot, where a line
 * meets a wall, and measuring along paths. Headings are degrees clockwise from up.
 */
export type P = [number, number];
export type Seg = [number, number, number, number];
export interface Disc {
  c: P;
  r: number;
}

export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
export const heading = (a: P, b: P) => (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI;
export const dirOf = (h: number): P => [Math.sin((h * Math.PI) / 180), -Math.cos((h * Math.PI) / 180)];
export const norm = (d: number) => ((d % 360) + 360) % 360;
/** Smallest turn from one heading to another, -180 to 180. */
export const turnBetween = (a: number, b: number) => ((b - a + 540) % 360 + 360) % 360 - 180;

export const len = (p: P[]) => {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]);
  return s;
};
/** The point `d` along a path, and which way it runs there. */
export function along(p: P[], d: number): { p: P; dir: number } {
  for (let i = 1; i < p.length; i++) {
    const l = dist(p[i - 1], p[i]);
    if (d <= l || i === p.length - 1) return { p: lerp(p[i - 1], p[i], l ? Math.max(0, Math.min(1, d / l)) : 1), dir: heading(p[i - 1], p[i]) };
    d -= l;
  }
  return { p: p[0], dir: 0 };
}
/** The first `d` of a path. */
export function cut(p: P[], d: number): P[] {
  const out: P[] = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const l = dist(p[i - 1], p[i]);
    if (d <= l) return [...out, lerp(p[i - 1], p[i], l ? d / l : 1)];
    out.push(p[i]);
    d -= l;
  }
  return out;
}
/** What is left of a path after `d`. */
export function rest(p: P[], d: number): P[] {
  if (p.length < 2 || d <= 0) return p;
  const out: P[] = [along(p, d).p];
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    s += dist(p[i - 1], p[i]);
    if (s > d + 0.01) out.push(p[i]);
  }
  return out;
}

/** Distance along a ray (unit direction) to the nearest of these lines, at most `max`. */
export function hit(o: P, dx: number, dy: number, segs: readonly Seg[], max: number): number {
  let best = max;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const ex = s[2] - s[0];
    const ey = s[3] - s[1];
    const det = dx * ey - dy * ex;
    if (det < 1e-9 && det > -1e-9) continue;
    const ax = s[0] - o[0];
    const ay = s[1] - o[1];
    const t = (ax * ey - ay * ex) / det;
    if (t <= 1e-6 || t >= best) continue;
    const q = (ax * dy - ay * dx) / det;
    if (q >= -1e-6 && q <= 1 + 1e-6) best = t;
  }
  return best;
}
/** Distance along a ray to the edge of the first smoke it enters. Smokes around the eye itself are handled by the caller. */
function smoked(o: P, dx: number, dy: number, discs: readonly Disc[], max: number): number {
  let best = max;
  for (const { c, r } of discs) {
    const fx = o[0] - c[0];
    const fy = o[1] - c[1];
    const in2 = fx * fx + fy * fy - r * r;
    if (in2 < 0) continue;
    const b = fx * dx + fy * dy;
    const q = b * b - in2;
    if (q < 0) continue;
    const t = -b - Math.sqrt(q);
    if (t > 0 && t < best) best = t;
  }
  return best;
}
const inside = (p: P, discs: readonly Disc[]) => discs.some((s) => dist(s.c, p) < s.r);

/** What stops a look: the walls of the map, plus smokes and ability walls standing right now. */
export interface Blockers {
  walls: readonly Seg[];
  smokes?: readonly Disc[];
  extra?: readonly Seg[];
}
const segsOf = (b: Blockers) => (b.extra?.length ? b.walls.concat(b.extra) : b.walls);

/**
 * Outline of everything seen from a point: exact against the walls, cut by smokes and ability walls.
 * Starts at the point itself for anything narrower than a full circle. From inside a smoke you see nothing.
 */
export function view(o: P, h: number, fov: number, b: Blockers, max = 1500): P[] {
  const smokes = b.smokes ?? [];
  if (inside(o, smokes)) return [];
  const near: Seg[] = [];
  const a0 = h - fov / 2;
  const list: number[] = [];
  const n = Math.max(24, Math.round(fov / (smokes.length || max < 1500 ? 1 : 3)));
  for (let i = 0; i <= n; i++) list.push((fov * i) / n);
  const corner = (x: number, y: number) => {
    const d = norm(heading(o, [x, y]) - a0);
    if (d <= fov) list.push(Math.max(0, d - 0.015), d, Math.min(fov, d + 0.015));
  };
  for (const s of segsOf(b)) {
    // lines out of reach can't matter
    const l2 = (s[2] - s[0]) ** 2 + (s[3] - s[1]) ** 2;
    const k = l2 ? Math.max(0, Math.min(1, ((o[0] - s[0]) * (s[2] - s[0]) + (o[1] - s[1]) * (s[3] - s[1])) / l2)) : 0;
    if (Math.hypot(s[0] + (s[2] - s[0]) * k - o[0], s[1] + (s[3] - s[1]) * k - o[1]) > max) continue;
    near.push(s);
    corner(s[0], s[1]);
    corner(s[2], s[3]);
  }
  list.sort((x, y) => x - y);
  const out: P[] = fov >= 360 ? [] : [o];
  let last = -1;
  for (const a of list) {
    if (a - last < 1e-4) continue;
    last = a;
    const [dx, dy] = dirOf(a0 + a);
    const t = smoked(o, dx, dy, smokes, hit(o, dx, dy, near, max));
    out.push([o[0] + dx * t, o[1] + dy * t]);
  }
  return out;
}
/** Whether two spots can see each other. Somebody standing in a smoke can't. */
export function sees(a: P, b: P, w: Blockers): boolean {
  const d = dist(a, b);
  if (d < 1) return true;
  const smokes = w.smokes ?? [];
  if (inside(a, smokes) || inside(b, smokes)) return false;
  const dx = (b[0] - a[0]) / d;
  const dy = (b[1] - a[1]) / d;
  return hit(a, dx, dy, segsOf(w), d) >= d - 0.5 && smoked(a, dx, dy, smokes, d) >= d - 1e-6;
}

/** Whether a point is inside closed loops, even-odd. */
export function within(p: P, loops: readonly P[][]): boolean {
  let on = false;
  for (const l of loops)
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const [ax, ay] = l[i];
      const [bx, by] = l[j];
      if (ay > p[1] !== by > p[1] && p[0] < ((bx - ax) * (p[1] - ay)) / (by - ay) + ax) on = !on;
    }
  return on;
}
export const nearestOn = (p: P, s: Seg): P => {
  const l2 = (s[2] - s[0]) ** 2 + (s[3] - s[1]) ** 2;
  const k = l2 ? Math.max(0, Math.min(1, ((p[0] - s[0]) * (s[2] - s[0]) + (p[1] - s[1]) * (s[3] - s[1])) / l2)) : 0;
  return [s[0] + (s[2] - s[0]) * k, s[1] + (s[3] - s[1]) * k];
};
/** The closest point on any wall, with the wall. */
export function nearestWall(p: P, walls: readonly Seg[]): { p: P; d: number; seg: Seg } | null {
  let best: { p: P; d: number; seg: Seg } | null = null;
  for (const s of walls) {
    const q = nearestOn(p, s);
    const d = dist(p, q);
    if (!best || d < best.d) best = { p: q, d, seg: s };
  }
  return best;
}
/** Distance from a point to a drawn line. */
export function distTo(p: P, line: P[], closed = false): number {
  if (line.length === 1) return dist(p, line[0]);
  let best = Infinity;
  for (let i = 1; i < line.length + (closed ? 1 : 0); i++) {
    const a = line[i - 1];
    const b = line[i % line.length];
    best = Math.min(best, dist(p, nearestOn(p, [a[0], a[1], b[0], b[1]])));
  }
  return best;
}

/** Drops points that say nothing: a freehand line keeps its shape at a tenth of the size. */
export function simplify(p: P[], eps: number): P[] {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = dist(p[i], nearestOn(p[i], [p[a][0], p[a][1], p[b][0], p[b][1]]));
      if (d > far) [far, at] = [d, i];
    }
    if (far > eps) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

const f1 = (x: number) => Math.round(x * 100) / 100;
const at = (q: P) => `${f1(q[0])} ${f1(q[1])}`;
export const path = (p: P[], close = false) => (p.length ? `M${p.map(at).join("L")}${close ? "Z" : ""}` : "");
/** The same line with rounded corners, for runs. */
export function rounded(p: P[], r = 9): string {
  if (p.length < 3) return path(p);
  let d = `M${at(p[0])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = dist(p[i - 1], p[i]) || 1;
    const b = dist(p[i], p[i + 1]) || 1;
    d += `L${at(lerp(p[i], p[i - 1], Math.min(0.5, r / a)))}Q${at(p[i])} ${at(lerp(p[i], p[i + 1], Math.min(0.5, r / b)))}`;
  }
  return `${d}L${at(p[p.length - 1])}`;
}
/** A smooth curve through every point (Catmull-Rom). */
export function curved(p: P[], closed = false): string {
  if (p.length < 3) return path(p, closed);
  const n = p.length;
  const g = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${at(p[0])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    d += `C${at([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${at([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${at(c)}`;
  }
  return closed ? `${d}Z` : d;
}
