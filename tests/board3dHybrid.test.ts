import { test } from "node:test";
import assert from "node:assert/strict";
import { polygons, simplifyLoop, traceLoops, area } from "../src/lib/board3d/vector.ts";
import { DEFAULT_MECH, detailHeight, rotatingDoorSegment, stampDetail, wallHeights } from "../src/lib/board3d/detail.ts";
import { FLOOR, LEDGE, WALL, type MapConfig3D, type MapDetail } from "../src/lib/board3d/types.ts";

test("a filled square traces to one 4-corner polygon", () => {
  const n = 8;
  const m = new Uint8Array(n * n);
  for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) m[y * n + x] = 1;
  const loops = traceLoops(m, n);
  assert.equal(loops.length, 1);
  assert.equal(simplifyLoop(loops[0], 0.5).length, 4);
  const p = polygons(m, n, 0.25, 0.1, 0);
  assert.equal(p.length, 1);
  assert.equal(p[0].holes.length, 0);
  assert.ok(Math.abs(Math.abs(area(p[0].outer)) - 1) < 1e-9);
});

test("a ring keeps its hole", () => {
  const n = 10;
  const m = new Uint8Array(n * n);
  for (let y = 1; y < 9; y++) for (let x = 1; x < 9; x++) if (x < 3 || x > 6 || y < 3 || y > 6) m[y * n + x] = 1;
  const p = polygons(m, n, 1, 0.1, 0);
  assert.equal(p.length, 1);
  assert.equal(p[0].holes.length, 1);
});

test("a staircase diagonal simplifies to a straight edge", () => {
  const n = 40;
  const m = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x <= y; x++) m[y * n + x] = 1;
  const p = polygons(m, n, 0.25, 0.3, 0);
  assert.ok(p[0].outer.length <= 4, `got ${p[0].outer.length} corners`);
});

const detail: MapDetail = {
  zones: [{ name: "platform", rect: [0, 0, 2, 2], y: 1, conf: "medium" }],
  stairs: [{ rect: [2, 0, 3, 2], up: "w", y0: 0, y1: 1, conf: "medium" }],
  walls: [{ name: "wall", a: [0, 5], b: [4, 5], t: 0.5, h: 4, openings: [{ s0: 1, s1: 2, top: 3 }, { s0: 2.5, s1: 3.5, top: 3, sill: 1.1 }], conf: "medium" }],
  doors: [{ type: "shutter", name: "door", a: [6, 0], b: [6, 3], h: 3, conf: "high" }],
  refs: [],
  open: [],
};

test("zones and stairs give stepped floor heights", () => {
  assert.equal(detailHeight(detail, 1, 1), 1);
  assert.equal(detailHeight(detail, 5, 5), null);
  const low = detailHeight(detail, 2.95, 1)!;
  const high = detailHeight(detail, 2.05, 1)!;
  assert.ok(low < high && high <= 1 && low > 0);
});

test("wall doorways stay walkable, windows block only up to the sill, doors follow their state", () => {
  const n = 40;
  const cell = 0.25;
  const fresh = () => new Uint8Array(n * n).fill(FLOOR);
  const at = (x: number, z: number) => Math.floor(z / cell) * n + Math.floor(x / cell);
  let kind = fresh();
  const first = stampDetail(kind, n, cell, detail, DEFAULT_MECH);
  const { above, own } = first;
  assert.equal(kind[at(1.5, 5)], FLOOR, "doorway");
  assert.equal(kind[at(0.4, 5)], WALL, "wall");
  assert.equal(above[at(0.4, 5)], 4);
  assert.equal(kind[at(3, 5)], WALL, "window");
  assert.ok(Math.abs(above[at(3, 5)] - 1.1) < 1e-6);
  assert.equal(own[at(1.5, 5)], 1);
  assert.equal(kind[at(6, 1.5)], WALL, "closed door");
  kind = fresh();
  stampDetail(kind, n, cell, detail, { doors: "open", rotation: 0 });
  assert.equal(kind[at(6, 1.5)], FLOOR, "open door");
});

test("a rotating door turns about its pivot", () => {
  const [a, b] = rotatingDoorSegment([10, 10], 6, "x", 90);
  assert.ok(Math.abs(a[0] - 10) < 1e-9 && Math.abs(b[0] - 10) < 1e-9);
  assert.ok(Math.abs(Math.abs(b[1] - a[1]) - 6) < 1e-9);
});

test("route lines marked as voids are cleared, with the walls that only bordered them", () => {
  const n = 40;
  const cell = 0.5;
  const kind = new Uint8Array(n * n);
  // a map (x 0-10 m) and a separate 1 m strip at x 15-16 m with walls either side
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const mx = x * cell;
      if (mx < 10) kind[z * n + x] = FLOOR;
      else if (mx >= 15 && mx < 16) kind[z * n + x] = FLOOR;
      else if ((mx >= 14 && mx < 15) || (mx >= 16 && mx < 17)) kind[z * n + x] = WALL;
    }
  stampDetail(kind, n, cell, { voids: [[15, 0, 16, 20]], refs: [], open: [] }, DEFAULT_MECH);
  assert.equal(kind[5 * n + 30], 0, "strip cleared");
  assert.equal(kind[5 * n + 28], 0, "its wall cleared");
  assert.equal(kind[5 * n + 4], FLOOR, "map untouched");
});

test("a closed door reaches the walls beside it, and the thin line it sits in is a wall", () => {
  const n = 40;
  const cell = 0.25;
  const kind = new Uint8Array(n * n).fill(FLOOR);
  const at = (x: number, z: number) => Math.floor(z / cell) * n + Math.floor(x / cell);
  // a wall line down x = 5 m: solid to z = 2, low ledge to 3, doorway to 6.5, ledge to 8, solid below
  for (let z = 0; z < 10; z += cell) if (z < 3 || z >= 6.5) kind[at(5, z)] = z < 2 || z >= 8 ? WALL : LEDGE;
  // the door was measured short of both ends
  stampDetail(kind, n, cell, { doors: [{ type: "auto", name: "door", a: [5.1, 3.6], b: [5.1, 6], h: 3, conf: "medium" }], refs: [], open: [] }, DEFAULT_MECH);
  for (let z = 0; z < 10; z += cell) assert.equal(kind[at(5, z)], WALL, `open at z ${z}`);
  // an opening wider than a tracing error stays open
  const open = new Uint8Array(n * n).fill(FLOOR);
  open[at(5, 0)] = WALL;
  stampDetail(open, n, cell, { doors: [{ type: "auto", name: "door", a: [5.1, 3.6], b: [5.1, 6], h: 3, conf: "medium" }], refs: [], open: [] }, DEFAULT_MECH);
  assert.equal(open[at(5, 2)], FLOOR);
});

test("measured wall heights apply near their points and blend between them; other walls keep the default", () => {
  const cfg = (wallTops?: MapDetail["wallTops"]) => ({ wallHeight: { m: 5, accuracy: "estimated" }, detail: { wallTops } }) as unknown as MapConfig3D;
  const n = 40;
  const cell = 1;
  const none = wallHeights(cfg(undefined), n, cell);
  assert.ok(none.every((h) => h === 5));
  const h = wallHeights(cfg([{ at: [5.5, 5.5], h: 10, r: 6, conf: "medium" }, { at: [11.5, 5.5], h: 6, r: 6, conf: "medium" }]), n, cell);
  assert.ok(Math.abs(h[5 * n + 5] - 10) < 0.2, `at point ${h[5 * n + 5]}`);
  assert.ok(Math.abs(h[5 * n + 11] - 6) < 0.2);
  assert.ok(Math.abs(h[5 * n + 8] - 8) < 0.5 && h[5 * n + 8] < 10 && h[5 * n + 8] > 6, `between ${h[5 * n + 8]}`);
  assert.equal(h[30 * n + 30], 5);
});
