/**
 * Map transforms for the tests. These are synthetic numbers in the shape valorant-api returns
 * (xMultiplier, yMultiplier, xScalarToAdd, yScalarToAdd), close to real maps' magnitudes, and
 * deliberately different per map. The tests check the math, not any one map's live values; the
 * live values (read 2026-12-20) are in tests/valoplant_reference.json and are checked in valoplant.test.ts.
 */
import type { MapMeta } from "../src/lib/types.ts";

export interface ApiMap {
  name: string;
  xm: number;
  ym: number;
  xa: number;
  ya: number;
}

export const MAPS: ApiMap[] = [
  { name: "map-a", xm: 7e-5, ym: -7e-5, xa: 0.8139, ya: 0.5732 },
  { name: "map-b", xm: 5.9e-5, ym: -5.9e-5, xa: 0.5767, ya: 0.9678 },
  { name: "map-c", xm: 7.8e-5, ym: -7.8e-5, xa: 0.842, ya: 0.6979 },
  { name: "map-d", xm: 7.5e-5, ym: -7.5e-5, xa: 1.0934, ya: 0.6424 },
  { name: "map-e", xm: 8.1e-5, ym: -8.1e-5, xa: 0.5, ya: 0.5 },
];

/** The meta pipeline/geometry.py writes: crop folded in (side 0.9, offset 0.05), then `rot` turns. */
export function cropped(m: ApiMap, rot: number, side = 0.9, bx = 0.05, by = 0.04): Pick<MapMeta, "rot" | "lo" | "span" | "api"> {
  return { rot, lo: [0, 0], span: 1, api: { xm: m.xm / side, ym: m.ym / side, xa: (m.xa - bx) / side, ya: (m.ya - by) / side } };
}
