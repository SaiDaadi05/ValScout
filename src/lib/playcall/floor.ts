import { clamp, type Point } from "./math.ts";
import { GRID, type MapData } from "./types.ts";

/** The floor of a map: which callout a spot is in, what can be seen from where, and how to walk between two spots. */
export function openFloor(map: MapData) {
  const count = map.names.length;
  const cell = new Int16Array(GRID * GRID);
  for (let i = 0, at = 0; i < map.rle.length; i += 2) {
    cell.fill(map.rle[i], at, at + map.rle[i + 1]);
    at += map.rle[i + 1];
  }

  /** Callout index at a spot. Spots just off the floor take the callout next to them. */
  function calloutAt(u: number, v: number): number {
    const x = clamp(Math.floor(u * GRID), 0, GRID - 1);
    const y = clamp(Math.floor(v * GRID), 0, GRID - 1);
    const c = cell[y * GRID + x];
    if (c >= 0) return c;
    for (let d = 1; d < 12; d++) {
      for (const [a, b] of [
        [d, 0],
        [-d, 0],
        [0, d],
        [0, -d],
        [d, d],
        [-d, -d],
        [d, -d],
        [-d, d],
      ]) {
        const X = x + a;
        const Y = y + b;
        if (X < 0 || Y < 0 || X >= GRID || Y >= GRID) continue;
        const k = cell[Y * GRID + X];
        if (k >= 0) return k;
      }
    }
    return 0;
  }
  const zoneAt = (u: number, v: number) => map.reg[calloutAt(u, v)];

  /** True when a straight line between two spots stays on the floor. Heights and smokes are not in the data. */
  function clearLine(u1: number, v1: number, u2: number, v2: number, steps = 60) {
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const x = Math.floor((u1 + (u2 - u1) * t) * GRID);
      const y = Math.floor((v1 + (v2 - v1) * t) * GRID);
      if (x < 0 || y < 0 || x >= GRID || y >= GRID || cell[y * GRID + x] < 0) return false;
    }
    return true;
  }

  // shortest way between any two callouts, over the callouts that touch
  const walk = Array.from({ length: count }, (_, i) => Array.from({ length: count }, (_, j) => (i === j ? 0 : Infinity)));
  const next = Array.from({ length: count }, () => new Array<number>(count).fill(-1));
  const lines = new Map<number, Point[]>();
  for (const l of map.links) {
    walk[l.a][l.b] = walk[l.b][l.a] = l.d;
    next[l.a][l.b] = l.b;
    next[l.b][l.a] = l.a;
    lines.set(l.a * count + l.b, l.path);
    lines.set(l.b * count + l.a, [...l.path].reverse());
  }
  for (let k = 0; k < count; k++) {
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        if (walk[i][k] + walk[k][j] < walk[i][j] - 1e-6) {
          walk[i][j] = walk[i][k] + walk[k][j];
          next[i][j] = next[i][k];
        }
      }
    }
  }
  /** Callouts passed on the way from one to another, both ends included. */
  function hops(a: number, b: number): number[] {
    const out = [a];
    for (let g = 0; a !== b && g < 16; g++) {
      a = next[a][b];
      if (a < 0) break;
      out.push(a);
    }
    return out;
  }
  const line = (a: number, b: number): Point[] => lines.get(a * count + b) ?? [];

  /** Pulls a walked line tight without crossing a wall. */
  function tighten(p: Point[]): Point[] {
    const out = [p[0]];
    let i = 0;
    while (i < p.length - 1) {
      let j = p.length - 1;
      while (j > i + 1 && !clearLine(p[i][0], p[i][1], p[j][0], p[j][1], 26)) j--;
      out.push(p[j]);
      i = j;
    }
    return out;
  }
  /** The way someone would walk between two spots. */
  function route(p: Point, q: Point): Point[] {
    const a = calloutAt(p[0], p[1]);
    const b = calloutAt(q[0], q[1]);
    if (a === b) return [p, q];
    const h = hops(a, b);
    let out: Point[] = [p];
    for (let i = 1; i < h.length; i++) {
      const s = line(h[i - 1], h[i]);
      out = out.concat(i === 1 ? s.slice(Math.min(1, s.length - 1)) : s.slice(1));
    }
    out = out.slice(0, -1);
    out.push(q);
    return tighten(out);
  }

  return { map, cell, count, calloutAt, zoneAt, clearLine, walk, hops, line, route };
}
export type Floor = ReturnType<typeof openFloor>;

/** Seconds between two entries of the position grid, and how many there are. */
export const STEP = 2.5;
export const STEPS = 41;
export const stepOf = (t: number) => clamp(Math.floor(t / STEP + 1e-6), 0, STEPS - 1);

/** How a position is known: 0 recorded within 1.5 s, 1 between two close records, 2 estimated. */
export type Certainty = 0 | 1 | 2;

/**
 * Where all ten players are every 2.5 s: [callout, certainty] packed as callout + certainty * count, -1 when
 * dead or unknown. uv keeps the spot itself for the line-of-sight test.
 */
export function positionGrid(r: { S: number[][]; K: number[][]; dur: number }, floor: Floor) {
  const cells = new Int16Array(STEPS * 10).fill(-1);
  const uv = new Float32Array(STEPS * 20);
  for (let j = 0; j < 10; j++) {
    const s = r.S[j];
    if (!s?.length) continue;
    let dead = Infinity;
    for (const k of r.K) if (k[2] === j) dead = Math.min(dead, k[0]);
    let p = 0;
    for (let i = 0; i < STEPS; i++) {
      const t = i * STEP;
      if (t > r.dur + 0.5 || t > dead + 0.05) break;
      while (p + 3 < s.length && s[p + 3] <= t) p += 3;
      let u = s[p];
      let v = s[p + 1];
      let q: Certainty;
      if (t <= s[p] || p + 3 >= s.length) {
        q = Math.abs(s[p] - t) <= 1.5 ? 0 : 2;
        u = s[p + 1];
        v = s[p + 2];
      } else {
        const g = s[p + 3] - s[p];
        const f = (t - s[p]) / Math.max(1e-6, g);
        u = s[p + 1] + f * (s[p + 4] - s[p + 1]);
        v = s[p + 2] + f * (s[p + 5] - s[p + 2]);
        q = Math.min(t - s[p], s[p + 3] - t) <= 1.5 ? 0 : g <= 6 ? 1 : 2;
      }
      cells[i * 10 + j] = floor.calloutAt(u, v) + floor.count * q;
      uv[(i * 10 + j) * 2] = u;
      uv[(i * 10 + j) * 2 + 1] = v;
    }
  }
  return { cells, uv };
}
