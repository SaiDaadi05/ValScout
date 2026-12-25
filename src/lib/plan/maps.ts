import { MapTransform } from "../mapTransform.ts";
import type { MapMeta } from "../types.ts";
import { inShutDoor } from "../mapRoutes.ts";
import { type WalkGrid, nearestOk } from "../route.ts";
import { type P, type Seg, within } from "./geo.ts";

/** One map as lines instead of a picture, traced from the official minimap. Points are flat [x, y, x, y, ...] in the 1000-unit map box. */
export interface MapFile {
  map: string;
  /** enough to place world positions without the match data */
  transform: Pick<MapMeta, "rot" | "lo" | "span" | "api">;
  floor: number[][];
  boxes: number[][];
  /** steps, ledges, rails: drawn, but you see and walk over them */
  lines: number[][];
  /** thin walls inside the floor */
  walls: number[][];
  sites: { name: string; box: [number, number, number, number] | null; u: number; v: number }[];
  callouts: { name: string; u: number; v: number }[];
  doors: { kind: string; name: string; u: number; v: number }[];
  orbs: { u: number; v: number }[];
  ropes: { u: number; v: number }[];
  teleporters: { u: number; v: number }[];
}

/** A map ready to draw and to measure on. */
export interface PlanMap {
  key: string;
  file: MapFile;
  tf: MapTransform;
  /** box units per metre */
  unit: number;
  floor: P[][];
  /** everything that stops a look */
  walls: Seg[];
  grid: WalkGrid;
  /** the drawn floor's edges, in box units */
  bounds: [number, number, number, number];
}

const FILES: Record<string, () => Promise<unknown>> = {
  abyss: () => import("./maps/abyss.json"),
  ascent: () => import("./maps/ascent.json"),
  bind: () => import("./maps/bind.json"),
  breeze: () => import("./maps/breeze.json"),
  corrode: () => import("./maps/corrode.json"),
  fracture: () => import("./maps/fracture.json"),
  haven: () => import("./maps/haven.json"),
  icebox: () => import("./maps/icebox.json"),
  lotus: () => import("./maps/lotus.json"),
  pearl: () => import("./maps/pearl.json"),
  split: () => import("./maps/split.json"),
  summit: () => import("./maps/summit.json"),
  sunset: () => import("./maps/sunset.json"),
};
export const ALL_MAPS = Object.keys(FILES);

export const pairs = (a: number[]): P[] => {
  const out: P[] = [];
  for (let i = 0; i + 1 < a.length; i += 2) out.push([a[i], a[i + 1]]);
  return out;
};

const ring = (p: P[]): Seg[] => p.map((a, i): Seg => [a[0], a[1], p[(i + 1) % p.length][0], p[(i + 1) % p.length][1]]);
const open = (p: P[]): Seg[] => p.slice(1).map((b, i): Seg => [p[i][0], p[i][1], b[0], b[1]]);

const N = 250;
/** Cells a player can stand on: on the floor, not in a box, not on a thin wall. */
function walkGrid(floor: P[][], boxes: P[][], walls: P[][]): WalkGrid {
  const ok = new Uint8Array(N * N);
  const step = 1000 / N;
  // even-odd fill, one row of cells at a time
  const fill = (loops: P[][], paint: (from: number, to: number) => void) => {
    for (let gy = 0; gy < N; gy++) {
      const y = (gy + 0.5) * step;
      const xs: number[] = [];
      for (const l of loops)
        for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
          const [ax, ay] = l[i];
          const [bx, by] = l[j];
          if (ay > y !== by > y) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
        }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) paint(gy * N + Math.max(0, Math.ceil(xs[i] / step - 0.5)), gy * N + Math.min(N - 1, Math.floor(xs[i + 1] / step - 0.5)));
    }
  };
  fill(floor, (a, b) => {
    for (let i = a; i <= b; i++) ok[i] = 1;
  });
  for (const b of boxes)
    fill([b], (from, to) => {
      for (let i = from; i <= to; i++) ok[i] = 0;
    });
  for (const w of walls)
    for (const [ax, ay, bx, by] of open(w)) {
      const n = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let i = 0; i <= n; i++) {
        const x = Math.floor((ax + ((bx - ax) * i) / n) / step);
        const y = Math.floor((ay + ((by - ay) * i) / n) / step);
        if (x >= 0 && y >= 0 && x < N && y < N) ok[y * N + x] = 0;
      }
    }
  return { n: N, ok };
}

/** One-way doors: a line across each doorway, so nobody looks in through them. */
function shutDoors(map: string): Seg[] {
  const out: Seg[] = [];
  const seen = new Set<string>();
  // found on a fine grid, since the doors are kept as small rectangles
  const cells: P[] = [];
  for (let y = 0; y < 1000; y += 2) for (let x = 0; x < 1000; x += 2) if (inShutDoor(map, x / 1000, y / 1000)) cells.push([x, y]);
  while (cells.length) {
    const group = [cells.pop()!];
    for (let k = 0; k < group.length; k++)
      for (let i = cells.length - 1; i >= 0; i--) if (Math.abs(cells[i][0] - group[k][0]) <= 2 && Math.abs(cells[i][1] - group[k][1]) <= 2) group.push(...cells.splice(i, 1));
    const xs = group.map((p) => p[0]);
    const ys = group.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const mid = (a: number, b: number) => (a + b) / 2;
    const seg: Seg = x1 - x0 < y1 - y0 ? [mid(x0, x1), y0 - 2, mid(x0, x1), y1 + 2] : [x0 - 2, mid(y0, y1), x1 + 2, mid(y0, y1)];
    if (!seen.has(seg.join())) out.push(seg);
    seen.add(seg.join());
  }
  return out;
}

export function openMap(file: MapFile): PlanMap {
  const floor = file.floor.map(pairs);
  const walls = file.walls.map(pairs);
  const tf = MapTransform.fromMeta(file.transform);
  const all = floor.flat();
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  return {
    key: file.map,
    file,
    tf,
    unit: 1000 / tf.mapSideMeters(),
    floor,
    walls: [...floor.flatMap(ring), ...walls.flatMap(open), ...shutDoors(file.map)],
    grid: walkGrid(floor, file.boxes.map(pairs), walls),
    bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
}

const opened = new Map<string, Promise<PlanMap>>();
export function loadMap(key: string): Promise<PlanMap> {
  let p = opened.get(key);
  if (!p) {
    const file = FILES[key];
    p = file ? file().then((m) => openMap(((m as { default?: MapFile }).default ?? m) as MapFile)) : Promise.reject(new Error(`no drawing of ${key}`));
    p.catch(() => opened.delete(key));
    opened.set(key, p);
  }
  return p;
}

/** Callout nearest to a spot in map units. */
export function calloutAt(m: PlanMap, u: number, v: number): string {
  let best = "";
  let d = Infinity;
  for (const c of m.file.callouts) {
    const q = (c.u - u) ** 2 + (c.v - v) ** 2;
    if (q < d) [d, best] = [q, c.name];
  }
  return best;
}

/** The board opens on any map: the one picked at the top, else the one the app is on. */
export const boardMap = (picked: string, frame: string | undefined): string => (ALL_MAPS.includes(picked) ? picked : frame && ALL_MAPS.includes(frame) ? frame : "ascent");
/** The same point, or the closest one players can stand on when it is just outside the floor. Far off the map it stays. */
export function toFloor(m: PlanMap, p: P): P {
  if (within(p, m.floor)) return p;
  const g = m.grid;
  const c = nearestOk(g, Math.floor((p[0] / 1000) * g.n), Math.floor((p[1] / 1000) * g.n));
  return c === null ? p : [(((c % g.n) + 0.5) / g.n) * 1000, ((Math.floor(c / g.n) + 0.5) / g.n) * 1000];
}
