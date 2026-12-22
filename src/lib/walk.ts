"use client";

import { useEffect, useState } from "react";
import { inShutDoor, onRoute } from "./mapRoutes";
import { mapImage } from "./useData";

/**
 * Walkable grid from the minimap (floor pixels are dark and opaque, walls are light lines,
 * outside the map is transparent), so reconstructed movement goes around walls instead of
 * through them.
 */
export interface WalkGrid {
  n: number;
  ok: Uint8Array;
}

const N = 250;
const grids = new Map<string, Promise<WalkGrid>>();

function build(map: string): Promise<WalkGrid> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const S = img.naturalWidth || 1000;
      const c = document.createElement("canvas");
      c.width = S;
      c.height = S;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return reject(new Error("no canvas"));
      ctx.drawImage(img, 0, 0, S, S);
      const d = ctx.getImageData(0, 0, S, S).data;
      const ok = new Uint8Array(N * N);
      const cell = S / N;
      for (let gy = 0; gy < N; gy++) {
        for (let gx = 0; gx < N; gx++) {
          let floor = 0;
          let wall = 0;
          let tot = 0;
          const x0 = Math.floor(gx * cell);
          const y0 = Math.floor(gy * cell);
          const x1 = Math.floor((gx + 1) * cell);
          const y1 = Math.floor((gy + 1) * cell);
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * S + x) * 4;
              tot++;
              if (d[i + 3] < 100) continue;
              if (d[i] > 90) wall++;
              else floor++;
            }
          }
          ok[gy * N + gx] = floor > tot * 0.5 && wall === 0 && !onRoute(map, (gx + 0.5) / N, (gy + 0.5) / N) ? 1 : 0;
        }
      }
      resolve({ n: N, ok });
    };
    img.onerror = () => reject(new Error("map image failed"));
    img.src = mapImage(map);
  });
}

/** The grid as sight sees it: one-way doors block. Movement keeps the plain grid, since players do come out of them. */
export function withDoorsShut(map: string, g: WalkGrid): WalkGrid {
  const ok = g.ok.map((v, i) => (v && !inShutDoor(map, ((i % g.n) + 0.5) / g.n, (Math.floor(i / g.n) + 0.5) / g.n) ? 1 : 0));
  return { n: g.n, ok };
}

const outlines = new WeakMap<WalkGrid, [number, number][]>();

/** The outermost floor cells of every row, in map units: enough to fit the drawn map in a frame at any angle. */
export function floorOutline(g: WalkGrid): [number, number][] {
  const known = outlines.get(g);
  if (known) return known;
  const out: [number, number][] = [];
  for (let y = 0; y < g.n; y++) {
    const row = g.ok.subarray(y * g.n, (y + 1) * g.n);
    const a = row.indexOf(1);
    if (a < 0) continue;
    const b = row.lastIndexOf(1) + 1;
    for (const v of [y / g.n, (y + 1) / g.n]) out.push([a / g.n, v], [b / g.n, v]);
  }
  outlines.set(g, out);
  return out;
}

export function useWalkGrid(map: string | undefined): WalkGrid | null {
  const [g, setG] = useState<{ map: string; grid: WalkGrid } | null>(null);
  useEffect(() => {
    if (!map) return;
    let live = true;
    if (!grids.has(map)) grids.set(map, build(map));
    grids
      .get(map)!
      .then((grid) => live && setG({ map, grid }))
      .catch(() => grids.delete(map));
    return () => {
      live = false;
    };
  }, [map]);
  return g && g.map === map ? g.grid : null;
}

function nearestOk(g: WalkGrid, x: number, y: number): number | null {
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

function lineClear(g: WalkGrid, a: number, b: number) {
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

/** Sample i of a flat track [t, u, v, t, u, v, ...]. */
const at = (f: number[], i: number): [number, number, number] => [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]];

export interface TrackPos {
  u: number;
  v: number;
  /** seconds to the nearest real sample: 0 = seen there, larger = reconstructed */
  gap: number;
  /** waiting at the last recorded spot: the feed has no position yet and they haven't started moving */
  held?: boolean;
  /** time of the last real sample before t */
  seen?: number;
}

/** Running speed with a knife, m/s (wiki: 6.75 m/s). Convert per map with runSpeedUV(). */
export const RUN_MPS = 6.75;
/** Fallback running speed in map units per second when a map's scale is unknown (6.75 m/s on a 135 m map). */
const RUN = 0.05;
/** Running speed in this map's units per second. Maps differ in size, so one constant can't fit them all. */
export const runSpeedUV = (mapUnitsPerMeter: number | null | undefined) => (mapUnitsPerMeter ? RUN_MPS * mapUnitsPerMeter : RUN);

/**
 * Samples the feed gets wrong: positions outside the map (some abilities report a far-away spot)
 * and single spikes far from both neighbours while those neighbours sit close together.
 */
const cleaned = new WeakMap<number[], number[]>();
export function cleanTrack(raw: number[]): number[] {
  const hit = cleaned.get(raw);
  if (hit) return hit;
  const pts: number[][] = [];
  for (let i = 0; i + 2 < raw.length; i += 3) {
    const u = raw[i + 1];
    const v = raw[i + 2];
    if (u >= -0.01 && u <= 1.01 && v >= -0.01 && v <= 1.01) pts.push([raw[i], u, v]);
  }
  const d = (a: number[], b: number[]) => Math.hypot(a[1] - b[1], a[2] - b[2]);
  const out: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i + 1];
    if (a && b && d(a, pts[i]) > 0.15 && d(pts[i], b) > 0.15 && d(a, b) < 0.06) continue;
    out.push(pts[i][0], pts[i][1], pts[i][2]);
  }
  cleaned.set(raw, out);
  return out;
}

/**
 * Where a player was at time t, from their samples. In a gap the player waits at the last recorded
 * spot and walks the path to the next one at running speed, arriving just in time. Faster than any
 * run (a teleport or dash) they jump at the next sample instead of sliding. Returns null before the
 * first or after the last sample when `hold` is false.
 */
export function posAt(raw: number[], t: number, g: WalkGrid | null, hold = true, run = RUN): TrackPos | null {
  const f = cleanTrack(raw);
  const k = f.length / 3;
  if (!k) return null;
  const [t0, u0, v0] = at(f, 0);
  if (t <= t0) return hold || t0 - t < 0.5 ? { u: u0, v: v0, gap: t0 - t } : null;
  const [tl, ul, vl] = at(f, k - 1);
  if (t >= tl) return hold ? { u: ul, v: vl, gap: t - tl, held: true, seen: tl } : t - tl < 0.5 ? { u: ul, v: vl, gap: 0 } : null;
  let lo = 0;
  let hi = k - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (f[m * 3] <= t) lo = m;
    else hi = m;
  }
  const [ta, ua, va] = at(f, lo);
  const [tb, ub, vb] = at(f, hi);
  const gap = Math.min(t - ta, tb - t);
  const path = g && tb - ta > 0.6 ? route(g, [ua, va], [ub, vb]) : null;
  const pts: [number, number][] = path && path.length > 2 ? path : [[ua, va], [ub, vb]];
  const seg: number[] = [];
  let tot = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(d);
    tot += d;
  }
  // The feed says nothing about when inside the gap they moved. Keep them where they were last seen
  // and start moving only when they must, at running speed, to reach the next sighting in time.
  // too far to run in the time: a teleport, dash or bad sample, so no slide across walls
  if (tot > 0.04 && tot / Math.max(0.01, tb - ta) > run * 3) return t < tb - 0.05 ? { u: ua, v: va, gap, seen: ta } : { u: ub, v: vb, gap, seen: ta };
  const go = Math.max(ta, tb - tot / run);
  if (t < go) return { u: ua, v: va, gap, held: true, seen: ta };
  const frac = (t - go) / Math.max(0.01, tb - go);
  let want = tot * frac;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const q = seg[i] ? Math.min(1, want / seg[i]) : 0;
      return { u: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * q, v: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * q, gap, seen: ta };
    }
    want -= seg[i];
  }
  return { u: ub, v: vb, gap, seen: ta };
}

/**
 * Path drawn by a player between t0 and t1 as SVG path data in the 0..1000 map box, following walls
 * when a grid is given. Jumps (teleports) and straight lines through walls (no path found) are left
 * as breaks instead of lines across the map.
 */
export function trail(f: number[], t0: number, t1: number, g: WalkGrid | null, step = 0.5, full: WalkGrid | null = g, speed = RUN): string {
  let d = "";
  let prev: TrackPos | null = null;
  let run = 0;
  for (let t = t0; t <= t1 + 1e-6; t += step) {
    const p = posAt(f, t, g, false, speed);
    if (!p) {
      prev = null;
      continue;
    }
    const jump = prev && (Math.hypot(p.u - prev.u, p.v - prev.v) > speed * 3 * step + 0.01 || (full && !clearUV(full, prev, p)));
    if (!prev || jump) {
      d += `M${(p.u * 1000).toFixed(1)} ${(p.v * 1000).toFixed(1)}`;
      run = 0;
    } else {
      d += `L${(p.u * 1000).toFixed(1)} ${(p.v * 1000).toFixed(1)}`;
      run++;
    }
    prev = p;
  }
  return run || d.includes("L") ? d : "";
}

function clearUV(g: WalkGrid, a: { u: number; v: number }, b: { u: number; v: number }) {
  const n = g.n;
  const cell = (u: number, v: number) => nearestOk(g, Math.min(n - 1, Math.max(0, Math.floor(u * n))), Math.min(n - 1, Math.max(0, Math.floor(v * n))));
  const s = cell(a.u, a.v);
  const e = cell(b.u, b.v);
  return s === null || e === null || s === e || lineClear(g, s, e);
}

/**
 * Area a point can see: rays cast across the field of view until they hit a wall or the radius.
 * `facing` is in degrees, 0 = up the screen, clockwise. Returns the outline in map units, starting
 * at the origin for anything narrower than a full circle.
 */
export function sight(g: WalkGrid, u: number, v: number, facing: number, fov: number, radius: number | null | ((dx: number, dy: number) => number)): [number, number][] {
  const n = g.n;
  const rays = Math.max(24, Math.round(fov * 1.5));
  const full = fov >= 360;
  const out: [number, number][] = full ? [] : [[u, v]];
  const step = 0.4 / n;
  // start from the nearest open cell so a point placed on a wall line still sees
  const startCell = nearestOk(g, Math.min(n - 1, Math.max(0, Math.floor(u * n))), Math.min(n - 1, Math.max(0, Math.floor(v * n))));
  const su = startCell === null ? u : ((startCell % n) + 0.5) / n;
  const sv = startCell === null ? v : (((startCell / n) | 0) + 0.5) / n;
  for (let i = 0; i <= rays; i++) {
    if (full && i === rays) break;
    const a = ((facing - fov / 2 + (fov * i) / rays) * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    // radius in map units along this ray: a function when the map's scale differs by direction, null = until a wall or the edge
    const lim = radius === null ? Infinity : typeof radius === "function" ? radius(dx, dy) : radius;
    let d = 0;
    let x = su;
    let y = sv;
    while (d < lim) {
      const nx = su + dx * (d + step);
      const ny = sv + dy * (d + step);
      const cx = Math.floor(nx * n);
      const cy = Math.floor(ny * n);
      if (cx < 0 || cy < 0 || cx >= n || cy >= n || !g.ok[cy * n + cx]) break;
      x = nx;
      y = ny;
      d += step;
    }
    // land exactly on the radius when no wall stopped the ray
    if (d >= lim && lim < Infinity) {
      x = su + dx * lim;
      y = sv + dy * lim;
    }
    out.push([x, y]);
  }
  return out;
}

/**
 * How far (map units) from (u, v) along the map direction (dx, dy) before the minimap shows a wall
 * or the map ends, capped at `max`. Used for abilities that stop at terrain (Trapwire, Fast Lane, Shear).
 */
export function rayToWall(g: WalkGrid, u: number, v: number, dx: number, dy: number, max: number): number {
  const n = g.n;
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const step = 0.4 / n;
  // ignore the wall the ability is mounted on: start from the first open cell along the ray
  let d = 0;
  const open = (t: number) => {
    const cx = Math.floor((u + ux * t) * n);
    const cy = Math.floor((v + uy * t) * n);
    return cx >= 0 && cy >= 0 && cx < n && cy < n && !!g.ok[cy * n + cx];
  };
  while (d < Math.min(max, 3 / n) && !open(d)) d += step;
  while (d < max && open(d + step)) d += step;
  return Math.min(max, d + step);
}
