import { readFile } from "node:fs/promises";
import path from "node:path";
import { contours } from "d3";
import { routeLines } from "../../mapRoutes.ts";
import { decodePng } from "../../playcall/server/png.ts";
import type { MapShape } from "../tree/types.ts";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");

/** Traces the official minimap pictures into outlines, so the maps stay sharp at any zoom. */

type Ring = [number, number][];
const area = (r: Ring) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2);
/** Douglas-Peucker on a closed ring. */
function thin(ring: Ring, eps: number): Ring {
  const pts = ring.slice(0, -1);
  if (pts.length < 5) return pts;
  // start at two far points, so the ring does not collapse
  let far = 0;
  pts.forEach((p, i) => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > Math.hypot(pts[far][0] - pts[0][0], pts[far][1] - pts[0][1]) && (far = i));
  const dp = (a: Ring): Ring => {
    if (a.length < 3) return a;
    const [p, q] = [a[0], a[a.length - 1]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let best = 0;
    let at = 0;
    for (let i = 1; i < a.length - 1; i++) {
      const d = Math.abs((q[0] - p[0]) * (p[1] - a[i][1]) - (p[0] - a[i][0]) * (q[1] - p[1])) / l;
      if (d > best) [best, at] = [d, i];
    }
    return best > eps ? [...dp(a.slice(0, at + 1)).slice(0, -1), ...dp(a.slice(at))] : [p, q];
  };
  return [...dp(pts.slice(0, far + 1)).slice(0, -1), ...dp([...pts.slice(far), pts[0]]).slice(0, -1)];
}
const inside = (x: number, y: number, poly: [number, number][]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > y !== poly[j][1] > y && x < ((poly[j][0] - poly[i][0]) * (y - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c;
  return c;
};

async function trace(map: string): Promise<MapShape> {
  const img = decodePng(await readFile(path.join(DATA_DIR, `maps/${map}.png`)));
  const W = img.width;
  const S = 1000 / W;
  const floor = new Float64Array(W * W);
  const walls = new Float64Array(W * W);
  const cut = routeLines(map);
  const box: MapShape["box"] = [1000, 1000, 0, 0];
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let a = img.rgba[i + 3] / 255;
      if (a && cut.some((p) => inside((x + 0.5) * S, (y + 0.5) * S, p))) a = 0;
      floor[y * W + x] = a;
      walls[y * W + x] = a * Math.max(0, Math.min(1, (img.rgba[i] - 50) / 60));
      if (a > 0.5) {
        box[0] = Math.min(box[0], x * S);
        box[1] = Math.min(box[1], y * S);
        box[2] = Math.max(box[2], x * S);
        box[3] = Math.max(box[3], y * S);
      }
    }
  /** `eps` is how far a line may be off, `least` the smallest area that is kept. */
  const line = (v: Float64Array, at: number, eps: number, least: number) => {
    let d = "";
    for (const poly of contours().size([W, W]).thresholds([at])(v as unknown as number[])[0].coordinates as Ring[][])
      for (const ring of poly) {
        const pts: Ring = ring.map(([x, y]) => [x * S, y * S]);
        if (area(pts) < least) continue;
        const t = thin(pts, eps);
        if (t.length > 2) d += `M${t.map(([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join("L")}Z`;
      }
    return d;
  };
  return { floor: line(floor, 0.5, 0.9, 30), walls: line(walls, 0.45, 0.45, 5), rough: line(floor, 0.5, 5, 500), box: box.map(Math.round) as MapShape["box"] };
}

const held = new Map<string, Promise<MapShape>>();
/** The outline of a map. Every map is traced once per server. */
export function outlineOf(map: string): Promise<MapShape> {
  let p = held.get(map);
  if (!p) {
    held.set(map, (p = trace(map)));
    p.catch(() => held.delete(map));
  }
  return p;
}
