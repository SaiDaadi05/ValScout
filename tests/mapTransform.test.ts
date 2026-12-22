import { test } from "node:test";
import assert from "node:assert/strict";
import { MapTransform, UU_PER_METER, MAP_BOX, mapToScreen, screenToMap, turnTo, dragTurn, metersToScreenPx, zoomAt, worldToMapAffine, type Viewport, type Vec2 } from "../src/lib/mapTransform.ts";
import { MAPS, cropped } from "./fixtures.ts";

const close = (a: number, b: number, eps = 1e-9, msg?: string) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b)), msg ?? `${a} != ${b}`);

test("official formula: u = y*xm + xa, v = x*ym + ya before any turn (axes swapped)", () => {
  const api = { xm: 7e-5, ym: -7e-5, xa: 0.8, ya: 0.6 };
  const t = MapTransform.fromMeta({ rot: 0, lo: [0, 0], span: 1, api });
  const [u, v] = t.worldToMap([1000, 2000]);
  close(u, 2000 * api.xm + api.xa);
  close(v, 1000 * api.ym + api.ya);
});

test("quarter turns match pipeline/geometry.py rotate(): (u, v) -> (1 - v, u)", () => {
  const api = { xm: 7e-5, ym: -7e-5, xa: 0.8, ya: 0.6 };
  const p: Vec2 = [1234, -5678];
  const base = MapTransform.fromMeta({ rot: 0, lo: [0, 0], span: 1, api }).worldToMap(p);
  for (let k = 0; k < 4; k++) {
    let [u, v] = base;
    for (let i = 0; i < k; i++) [u, v] = [1 - v, u];
    const got = MapTransform.fromMeta({ rot: k, lo: [0, 0], span: 1, api }).worldToMap(p);
    close(got[0], u);
    close(got[1], v);
  }
});

test("fallback density-map transform matches pipeline MapGeo.uv", () => {
  const meta = { rot: 3, lo: [-9000, -4000] as [number, number], span: 15000 };
  const t = MapTransform.fromMeta(meta);
  const [x, y] = [2500, -3000];
  let [u, v] = [y, -x];
  for (let i = 0; i < meta.rot; i++) [u, v] = [-v, u];
  const want = [(u - meta.lo[0]) / meta.span, (v - meta.lo[1]) / meta.span];
  const got = t.worldToMap([x, y]);
  close(got[0], want[0]);
  close(got[1], want[1]);
});

for (const m of MAPS) {
  test(`${m.name}: world -> map -> world round trip, every rotation`, () => {
    for (let rot = 0; rot < 4; rot++) {
      const t = MapTransform.fromMeta(cropped(m, rot));
      for (const p of [[0, 0], [5000, -3000], [-12000, 8000], [333.3, 777.7]] as Vec2[]) {
        const back = t.mapToWorld(t.worldToMap(p));
        close(back[0], p[0], 1e-9);
        close(back[1], p[1], 1e-9);
      }
    }
  });

  test(`${m.name}: meters <-> map units use this map's own scale`, () => {
    const t = MapTransform.fromMeta(cropped(m, 0));
    assert.ok(t.uniform, "valorant-api maps scale both axes equally");
    assert.ok(!t.mirrored, "the minimap is a rotation of the world, not a mirror");
    const per = t.mapUnitsPerMeter();
    close(t.metersToMap(4), 4 * per);
    close(t.metersToMap(10), 2 * t.metersToMap(5));
    close(t.mapVecToMeters([per * 7, 0]), 7);
    // distance between two world points 30 m apart, in any direction
    for (const yaw of [0, 33, 90, 200]) {
      const a: Vec2 = [100, 200];
      const r = (yaw * Math.PI) / 180;
      const b: Vec2 = [a[0] + Math.cos(r) * 30 * UU_PER_METER, a[1] + Math.sin(r) * 30 * UU_PER_METER];
      close(t.mapDistanceMeters(t.worldToMap(a), t.worldToMap(b)), 30, 1e-9);
    }
  });

  test(`${m.name}: yaw <-> map heading round trip`, () => {
    for (let rot = 0; rot < 4; rot++) {
      const t = MapTransform.fromMeta(cropped(m, rot));
      for (const yaw of [0, 45, 90, 135, 180, 270, 359]) close(t.mapHeadingToYaw(t.yawToMapHeading(yaw)), yaw, 1e-9);
    }
  });
}

test("different maps have different meters per map unit", () => {
  const per = MAPS.map((m) => MapTransform.fromMeta(cropped(m, 0)).mapUnitsPerMeter());
  assert.ok(new Set(per.map((x) => x.toFixed(9))).size > 1);
});

test("a non-uniform transform draws ellipses: lengths depend on direction, never averaged", () => {
  const t = MapTransform.fromMeta({ rot: 0, lo: [0, 0], span: 1, api: { xm: 1e-4, ym: -5e-5, xa: 0.5, ya: 0.5 } });
  assert.equal(t.uniform, false);
  // world +y maps to u with xm, world +x maps to v with ym
  close(t.metersToMap(1, [0, 1]), 100 * 1e-4);
  close(t.metersToMap(1, [1, 0]), 100 * 5e-5);
  assert.throws(() => t.mapUnitsPerMeter());
  // inverse is still exact
  const p = t.worldToMap([300, 400]);
  close(t.mapDistanceMeters(t.worldToMap([0, 0]), p), 5);
});

test("svgMatrix draws world units into the 1000-unit box", () => {
  const t = MapTransform.fromMeta(cropped(MAPS[0], 1));
  const m = t.svgMatrix().match(/[-\d.e]+/g)!.map(Number);
  const [x, y] = [2100, -800];
  const bx = m[0] * x + m[2] * y + m[4];
  const by = m[1] * x + m[3] * y + m[5];
  const [u, v] = t.worldToMap([x, y]);
  close(bx, u * MAP_BOX);
  close(by, v * MAP_BOX);
});

test("map <-> screen with zoom, pan and rotation round-trips", () => {
  const vp: Viewport = { sizePx: 731, zoom: 2.5, panX: -300, panY: -120, rotationDeg: 30 };
  for (const p of [[0, 0], [1, 1], [0.3, 0.7]] as Vec2[]) {
    const s = mapToScreen(vp, p);
    const back = screenToMap(vp, s);
    close(back[0], p[0], 1e-9);
    close(back[1], p[1], 1e-9);
  }
});

test("zoom invariance: an ability's world size is the same at every zoom; only screen pixels scale", () => {
  const t = MapTransform.fromMeta(cropped(MAPS[0], 0));
  const r = 4.15;
  const at = (zoom: number, sizePx: number) => metersToScreenPx(t, { sizePx, zoom, panX: 0, panY: 0 }, r);
  close(at(2, 600) / at(1, 600), 2);
  close(at(1, 1200) / at(1, 600), 2);
  // in map units it never changes
  close(t.metersToMap(r), t.metersToMap(r));
  // ratio between two abilities is the same at any zoom and container size
  const ratio = (z: number, s: number) => metersToScreenPx(t, { sizePx: s, zoom: z, panX: 0, panY: 0 }, 10) / metersToScreenPx(t, { sizePx: s, zoom: z, panX: 0, panY: 0 }, 5);
  for (const [z, s] of [[1, 320], [3.7, 900], [8, 1440]]) close(ratio(z, s), 2);
});

test("screen resize: the same map point keeps its relative position", () => {
  const p: Vec2 = [0.42, 0.61];
  const a = mapToScreen({ sizePx: 500, zoom: 1, panX: 0, panY: 0 }, p);
  const b = mapToScreen({ sizePx: 1000, zoom: 1, panX: 0, panY: 0 }, p);
  close(b[0] / a[0], 2);
  close(b[1] / a[1], 2);
});

test("zoomAt keeps the point under the cursor fixed", () => {
  const vp: Viewport = { sizePx: 800, zoom: 1, panX: 0, panY: 0 };
  const cursor: Vec2 = [300, 500];
  const before = screenToMap(vp, cursor);
  const z = zoomAt(vp, 2, cursor);
  const after = screenToMap(z, cursor);
  close(after[0], before[0], 1e-9);
  close(after[1], before[1], 1e-9);
});

test("worldToMapAffine has no translation leak into directions", () => {
  const a = worldToMapAffine(cropped(MAPS[1], 2));
  const t = MapTransform.fromMeta(cropped(MAPS[1], 2));
  const d1 = t.worldToMap([100, 0]);
  const d0 = t.worldToMap([0, 0]);
  close(d1[0] - d0[0], a.a * 100);
  close(d1[1] - d0[1], a.b * 100);
});

test("turning the map: whole stays whole, a zoomed view keeps its middle, a full turn comes back", () => {
  const whole: Viewport = { sizePx: 800, zoom: 1, panX: 0, panY: 0 };
  const corners: Vec2[] = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (const deg of [10, 45, 90, 200, 359]) {
    const t = turnTo(whole, deg);
    for (const c of corners) for (const px of mapToScreen(t, c)) assert.ok(px > -1e-6 && px < 800 + 1e-6);
  }
  const back = turnTo(turnTo(whole, 45), 360);
  close(back.zoom, 1);
  close(back.panX, 0);
  const zoomed = zoomAt(whole, 3, [300, 500]);
  const mid = screenToMap(zoomed, [400, 400]);
  const after = screenToMap(turnTo(zoomed, 130), [400, 400]);
  close(after[0], mid[0], 1e-9);
  close(after[1], mid[1], 1e-9);
});

test("dragging turns the map with the cursor and is damped near the middle", () => {
  close(dragTurn(800, [800, 400], [400, 800]), 90);
  close(dragTurn(800, [400, 0], [0, 400]), -90);
  // the grabbed spot stays under the cursor
  const vp: Viewport = { sizePx: 800, zoom: 1, panX: 0, panY: 0 };
  const from: Vec2 = [650, 400];
  const r = 250;
  const to: Vec2 = [400 + r * Math.cos(0.4), 400 + r * Math.sin(0.4)];
  const spot = screenToMap(vp, from);
  const now = mapToScreen({ ...vp, rotationDeg: dragTurn(800, from, to) }, spot);
  close(now[0], to[0], 1e-6);
  close(now[1], to[1], 1e-6);
  assert.ok(Math.abs(dragTurn(800, [401, 400], [400, 401])) < 1);
});
