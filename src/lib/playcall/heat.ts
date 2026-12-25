import type { Floor } from "./floor.ts";
import type { Model, Round, Spot } from "./model.ts";
import type { Point } from "./math.ts";
import { GRID } from "./types.ts";

/** Cells per side of a heat map. */
export const HEAT = 100;

export interface HeatPoint {
  u: number;
  v: number;
  /** weight, 1 when left out */
  w?: number;
}
export type Placed = Spot & { r: Round; j: number };

export function createHeat(M: Model, floor: Floor = M.floor) {
  /** Spreads points into a smooth share of time per cell. Off the floor counts half, so heat does not leak through walls. */
  function density(points: HeatPoint[], sigma = 2.2): Float32Array {
    const g = new Float32Array(HEAT * HEAT);
    const reach = Math.ceil(sigma * 3);
    for (const p of points) {
      const x0 = p.u * HEAT;
      const y0 = p.v * HEAT;
      const w = p.w ?? 1;
      for (let y = Math.max(0, Math.floor(y0 - reach)); y <= Math.min(HEAT - 1, y0 + reach); y++) {
        for (let x = Math.max(0, Math.floor(x0 - reach)); x <= Math.min(HEAT - 1, x0 + reach); x++) {
          g[y * HEAT + x] += Math.exp(-((x + 0.5 - x0) ** 2 + (y + 0.5 - y0) ** 2) / 2 / sigma / sigma) * w;
        }
      }
    }
    let total = 0;
    const k = GRID / HEAT;
    for (let i = 0; i < g.length; i++) {
      const x = i % HEAT;
      const y = (i - x) / HEAT;
      if (floor.cell[y * k * GRID + x * k] < 0) g[i] *= 0.5;
      total += g[i];
    }
    if (total) for (let i = 0; i < g.length; i++) g[i] /= total;
    return g;
  }
  /** Where these rounds stood at a moment. Estimated spots are left out of heat unless asked for. */
  function points(
    rs: Round[],
    t: number | ((r: Round) => number | null),
    { names, who, certainty = 1 }: { names?: string[]; who?: (r: Round) => number[]; certainty?: number } = {},
  ): Placed[] {
    const out: Placed[] = [];
    for (const r of rs) {
      const T = typeof t === "function" ? t(r) : t;
      if (T === null || T > r.dur) continue;
      for (const j of who ? who(r) : [0, 1, 2, 3, 4]) {
        if (names && !names.includes(r.pn[j])) continue;
        const p = M.at(r, j, T);
        if (p && p.q <= certainty) out.push({ ...p, r, j });
      }
    }
    return out;
  }
  return { density, points };
}
export type Heat = ReturnType<typeof createHeat>;

/** The part of the map image worth showing, in thousandths: all of the floor, closer in on the sites, or the defenders' end. */
export function framesOf(floor: Floor): Record<"full" | "near" | "close" | "back", [number, number, number, number]> {
  let [x0, y0, x1, y1] = [GRID, GRID, 0, 0];
  for (let i = 0; i < floor.cell.length; i++) {
    if (floor.cell[i] < 0) continue;
    const x = i % GRID;
    const y = (i - x) / GRID;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const s = 1000 / GRID;
  const [l, t, r, b] = [x0 * s - 14, y0 * s - 14, (x1 + 1) * s + 14, (y1 + 1) * s + 14];
  const h = b - t;
  const topSite = Math.min(...floor.map.sites.map((z) => z.v * 1000)) - 90;
  const cut = (from: number, to: number): [number, number, number, number] => {
    const top = Math.max(t, Math.min(t + h * from, topSite));
    return [l, top, r - l, t + h * to - top];
  };
  return { full: [l, t, r - l, h], near: cut(0.09, 0.88), close: cut(0.2, 0.9), back: [l, t, r - l, h * 0.76] };
}

/** A smooth curve through a walked line, in thousandths of the map. */
export function smooth(p: Point[]): string {
  const f = (x: number) => (x * 1000).toFixed(1);
  if (p.length < 3) return `M${p.map((q) => `${f(q[0])} ${f(q[1])}`).join("L")}`;
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${f(p[i][0])} ${f(p[i][1])} ${f((p[i][0] + p[i + 1][0]) / 2)} ${f((p[i][1] + p[i + 1][1]) / 2)}`;
  const end = p[p.length - 1];
  return `${d}L${f(end[0])} ${f(end[1])}`;
}
export const polyline = (p: Point[]) => `M${p.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("L")}`;
