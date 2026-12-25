/** Shortest ways over the floor of a map, on a grid of cells a player can stand on. */
export interface WalkGrid {
  n: number;
  ok: Uint8Array;
}

export function nearestOk(g: WalkGrid, x: number, y: number): number | null {
  const n = g.n;
  for (let r = 0; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < n && yy < n && g.ok[yy * n + xx]) return yy * n + xx;
      }
    }
  }
  return null;
}

export function lineClear(g: WalkGrid, a: number, b: number) {
  const n = g.n;
  const ax = a % n;
  const ay = (a / n) | 0;
  const bx = b % n;
  const by = (b / n) | 0;
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  for (let s = 1; s < steps; s++) {
    const x = Math.round(ax + ((bx - ax) * s) / steps);
    const y = Math.round(ay + ((by - ay) * s) / steps);
    if (!g.ok[y * n + x]) return false;
  }
  return true;
}

const routes = new WeakMap<WalkGrid, Map<string, [number, number][] | null>>();

/** Shortest walkable path between two map points (uv 0..1), or null when none is found. */
export function route(g: WalkGrid, a: [number, number], b: [number, number]): [number, number][] | null {
  let cache = routes.get(g);
  if (!cache) routes.set(g, (cache = new Map()));
  const key = `${a[0]},${a[1]},${b[0]},${b[1]}`;
  if (cache.has(key)) return cache.get(key)!;
  const n = g.n;
  const s = nearestOk(g, Math.min(n - 1, Math.max(0, Math.floor(a[0] * n))), Math.min(n - 1, Math.max(0, Math.floor(a[1] * n))));
  const e = nearestOk(g, Math.min(n - 1, Math.max(0, Math.floor(b[0] * n))), Math.min(n - 1, Math.max(0, Math.floor(b[1] * n))));
  let out: [number, number][] | null = null;
  if (s !== null && e !== null) {
    if (s === e || lineClear(g, s, e)) out = [a, b];
    else {
      const path = astar(g, s, e);
      if (path) {
        // keep only the corners: drop points that the previous corner can see past
        const keep = [path[0]];
        for (let i = 2; i < path.length; i++) if (!lineClear(g, keep[keep.length - 1], path[i])) keep.push(path[i - 1]);
        keep.push(path[path.length - 1]);
        out = [a, ...keep.slice(1, -1).map((c) => [((c % n) + 0.5) / n, (((c / n) | 0) + 0.5) / n] as [number, number]), b];
      }
    }
  }
  cache.set(key, out);
  return out;
}

function astar(g: WalkGrid, s: number, e: number): number[] | null {
  const n = g.n;
  const ex = e % n;
  const ey = (e / n) | 0;
  const gs = new Float32Array(n * n).fill(Infinity);
  const from = new Int32Array(n * n).fill(-1);
  const closed = new Uint8Array(n * n);
  const heap: [number, number][] = [];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  const h = (i: number) => {
    const dx = Math.abs((i % n) - ex);
    const dy = Math.abs(((i / n) | 0) - ey);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };
  gs[s] = 0;
  push(h(s), s);
  let it = 0;
  while (heap.length && it++ < 40000) {
    const [, i] = pop();
    if (i === e) {
      const path = [e];
      let c = e;
      while (from[c] >= 0) path.push((c = from[c]));
      return path.reverse();
    }
    if (closed[i]) continue;
    closed[i] = 1;
    const x = i % n;
    const y = (i / n) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx;
        if (!g.ok[j] || closed[j]) continue;
        // no corner cutting through a wall
        if (dx && dy && (!g.ok[y * n + xx] || !g.ok[yy * n + x])) continue;
        const ng = gs[i] + (dx && dy ? 1.414 : 1);
        if (ng < gs[j]) {
          gs[j] = ng;
          from[j] = i;
          push(ng + h(j), j);
        }
      }
    }
  }
  return null;
}
