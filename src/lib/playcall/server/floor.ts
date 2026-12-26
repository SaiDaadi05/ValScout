import { onRoute } from "../../mapRoutes.ts";
import { onSite } from "../../siteSpots.ts";
import type { MapMeta } from "../../types.ts";
import { GRID, type MapData } from "../types.ts";
import type { Pixels } from "./png.ts";

const N = GRID * GRID;
const SQRT2 = Math.SQRT2;

/**
 * Zone of a callout. Names carry a site letter or "Mid". The pipeline drops the letter from names that start with it
 * ("C Cubby" became "Cubby"), so those still say their site; the few that carry neither go to a site next to them.
 */
export function zoneOfCallout(name: string, u: number, v: number, sites: { name: string; u: number; v: number }[]): string {
  if (/^[A-C] /.test(name)) return name[0];
  if (!/Side|Spawn|Mid/.test(name) && sites.some((s) => s.name === name[0])) return name[0];
  if (name.includes("Spawn") || name.startsWith("Attacker Side")) return "Spawn";
  if (name.includes("Mid")) return "Mid";
  const near = [...sites].sort((a, b) => Math.hypot(a.u - u, a.v - v) - Math.hypot(b.u - u, b.v - v))[0];
  return near && Math.hypot(near.u - u, near.v - v) < 0.16 ? near.name : "Mid";
}

/** Shortest walk from one cell to every other walkable cell, with the cell each one is reached from. */
function walkFrom(open: Uint8Array, start: number) {
  const dist = new Float64Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const heapD: number[] = [];
  const heapC: number[] = [];
  const push = (d: number, c: number) => {
    let i = heapD.length;
    heapD.push(d);
    heapC.push(c);
    while (i) {
      const p = (i - 1) >> 1;
      if (heapD[p] <= d) break;
      heapD[i] = heapD[p];
      heapC[i] = heapC[p];
      i = p;
    }
    heapD[i] = d;
    heapC[i] = c;
  };
  const pop = (): [number, number] => {
    const top: [number, number] = [heapD[0], heapC[0]];
    const d = heapD.pop()!;
    const c = heapC.pop()!;
    const n = heapD.length;
    if (n) {
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= n) break;
        if (k + 1 < n && heapD[k + 1] < heapD[k]) k++;
        if (heapD[k] >= d) break;
        heapD[i] = heapD[k];
        heapC[i] = heapC[k];
        i = k;
      }
      heapD[i] = d;
      heapC[i] = c;
    }
    return top;
  };
  dist[start] = 0;
  push(0, start);
  while (heapD.length) {
    const [d, c] = pop();
    if (d > dist[c]) continue;
    const x = c % GRID;
    const y = (c - x) / GRID;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= GRID || Y >= GRID) continue;
        const k = Y * GRID + X;
        if (!open[k]) continue;
        // no cutting across the corner of a wall
        if (dx && dy && (!open[y * GRID + X] || !open[Y * GRID + x])) continue;
        const nd = d + (dx && dy ? SQRT2 : 1);
        if (nd < dist[k] - 1e-9) {
          dist[k] = nd;
          from[k] = c;
          push(nd, k);
        }
      }
    }
  }
  return { dist, from };
}

function simplify(p: [number, number][], eps: number): [number, number][] {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  let far = 0;
  let at = 0;
  p.forEach((q, i) => {
    const d = Math.abs(dx * (q[1] - a[1]) - dy * (q[0] - a[0])) / len;
    if (d > far) {
      far = d;
      at = i;
    }
  });
  return far > eps ? [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)] : [a, b];
}

/** Splits the floor of a map into its callouts and works out how they connect on foot. */
export function buildFloor(meta: MapMeta, img: Pixels): MapData {
  const callouts = onSite(meta.map, meta.callouts ?? []);
  if (!callouts.length || !meta.api) throw new Error(`no callouts for ${meta.map}`);
  const step = img.width / GRID;
  const floor = new Uint8Array(N);
  const open = new Uint8Array(N);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (onRoute(meta.map, (x + 0.5) / GRID, (y + 0.5) / GRID)) continue;
      let solid = 0;
      let wall = 0;
      let n = 0;
      for (let py = Math.floor(y * step); py < (y + 1) * step; py++) {
        for (let px = Math.floor(x * step); px < (x + 1) * step; px++) {
          const k = (py * img.width + px) * 4;
          n++;
          if (img.rgba[k + 3] < 100) continue;
          solid++;
          // walls are drawn as light lines on the dark floor
          if (img.rgba[k] > 90) wall++;
        }
      }
      floor[y * GRID + x] = solid / n > 0.5 ? 1 : 0;
      open[y * GRID + x] = (solid - wall) / n > 0.5 && wall / n < 0.08 ? 1 : 0;
    }
  }
  const nearest = (u: number, v: number) => {
    let best = 0;
    let bd = Infinity;
    for (let c = 0; c < N; c++) {
      if (!open[c]) continue;
      const d = ((c % GRID) + 0.5 - u * GRID) ** 2 + (Math.floor(c / GRID) + 0.5 - v * GRID) ** 2;
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  };
  const starts = callouts.map((c) => nearest(c.u, c.v));
  const walks = starts.map((s) => walkFrom(open, s));
  // every walkable cell belongs to the callout that is the shortest walk away
  const cell = new Int16Array(N).fill(-1);
  const queue: number[] = [];
  for (let c = 0; c < N; c++) {
    let bd = Infinity;
    walks.forEach((w, i) => {
      if (w.dist[c] < bd) {
        bd = w.dist[c];
        cell[c] = i;
      }
    });
    if (cell[c] >= 0) queue.push(c);
  }
  // the edges of walls and boxes take the callout next to them
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    const x = c % GRID;
    for (const [k, ok] of [
      [c - 1, x > 0],
      [c + 1, x < GRID - 1],
      [c - GRID, c >= GRID],
      [c + GRID, c < N - GRID],
    ] as [number, boolean][]) {
      if (ok && cell[k] < 0) {
        cell[k] = cell[c];
        queue.push(k);
      }
    }
  }
  for (let c = 0; c < N; c++) if (!floor[c]) cell[c] = -1;
  const rle: number[] = [];
  for (let c = 0, n = 0; c < N; c++) {
    n++;
    if (c === N - 1 || cell[c + 1] !== cell[c]) {
      rle.push(cell[c], n);
      n = 0;
    }
  }
  const mpu = 1 / (100 * Math.abs(meta.api.xm));
  const touch = new Set<number>();
  for (let c = 0; c < N; c++) {
    for (const k of [c % GRID < GRID - 1 ? c + 1 : -1, c + GRID < N ? c + GRID : -1]) {
      if (k >= 0 && cell[c] >= 0 && cell[k] >= 0 && cell[c] !== cell[k]) touch.add(Math.min(cell[c], cell[k]) * 1000 + Math.max(cell[c], cell[k]));
    }
  }
  const links = [...touch].flatMap((key) => {
    const a = Math.floor(key / 1000);
    const b = key % 1000;
    const d = walks[a].dist[starts[b]];
    if (!Number.isFinite(d)) return [];
    const path: [number, number][] = [];
    for (let c = starts[b]; c >= 0; c = walks[a].from[c]) path.push([((c % GRID) + 0.5) / GRID, (Math.floor(c / GRID) + 0.5) / GRID]);
    return [
      {
        a,
        b,
        d: Math.round((d / GRID) * mpu * 10) / 10,
        path: simplify(path.reverse(), 0.004).map(([u, v]) => [+u.toFixed(3), +v.toFixed(3)] as [number, number]),
      },
    ];
  });
  // a callout reached only by a jump or a rope joins the closest one it can be reached from
  const group = callouts.map((_, i) => i);
  const join = (a: number, b: number) => {
    const [x, y] = [group[a], group[b]];
    group.forEach((g, i) => {
      if (g === y) group[i] = x;
    });
  };
  for (const l of links) join(l.a, l.b);
  while (new Set(group).size > 1) {
    let best = { a: 0, b: 0, d: Infinity };
    callouts.forEach((a, i) =>
      callouts.forEach((b, j) => {
        const d = Math.hypot(a.u - b.u, a.v - b.v);
        if (i < j && group[i] !== group[j] && d < best.d) best = { a: i, b: j, d };
      }),
    );
    const { a, b, d } = best;
    links.push({
      a,
      b,
      d: Math.round(d * mpu * 10) / 10,
      path: [
        [callouts[a].u, callouts[a].v],
        [callouts[b].u, callouts[b].v],
      ],
    });
    join(a, b);
  }
  const sites = onSite(meta.map, meta.sites).map((s) => ({ name: s.name, u: s.u, v: s.v }));
  return {
    map: meta.map,
    names: callouts.map((c) => c.name),
    reg: callouts.map((c) => zoneOfCallout(c.name, c.u, c.v, sites)),
    cen: callouts.map((c) => [c.u, c.v]),
    sites,
    spawn: meta.spawn,
    rle,
    links,
    mpu: Math.round(mpu * 10) / 10,
  };
}
