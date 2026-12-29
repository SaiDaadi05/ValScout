import { test } from "node:test";
import assert from "node:assert/strict";
import { abilitySpec, type AbilitySpec, type Zone } from "../src/lib/abilityData.ts";
import { rectPts, resolveCast, zonePrims, zoneProgress, type Placement, type Prim } from "../src/lib/abilityGeometry.ts";
import { MapTransform, UU_PER_METER, type Vec2 } from "../src/lib/mapTransform.ts";
import { MAPS, cropped } from "./fixtures.ts";

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const at = { x: 1000, y: -2000, yaw: 30 };
const spec = (n: string) => abilitySpec(n)!;
const abilityPrims = (a: AbilitySpec, p: Placement, opts?: Parameters<typeof zonePrims>[2]) => a.zones.map((z) => zonePrims(z, p, opts));
const fig = (v: number) => ({ v, s: "game-files" as const });
const zone = (geo: Zone["geo"]): Zone => ({ id: "z", label: "z", role: "area", geo });

test("a circle's world radius is the table's meters x 100", () => {
  const [z] = abilityPrims(spec("Sky Smoke"), at);
  const p = z.prims[0] as Extract<Prim, { kind: "circle" }>;
  close(p.r, 4.15 * UU_PER_METER);
  assert.deepEqual(p.c, [at.x, at.y]);
});

test("a 10 m radius is exactly twice a 5 m radius, on the map too, on every map", () => {
  const r = (m: number) => (zonePrims(zone({ type: "circle", r: fig(m) }), at).prims[0] as Extract<Prim, { kind: "circle" }>).r;
  close(r(10), 2 * r(5));
  for (const m of MAPS) {
    const t = MapTransform.fromMeta(cropped(m, 1));
    close(t.metersToMap(r(10) / UU_PER_METER), 2 * t.metersToMap(r(5) / UU_PER_METER));
  }
});

test("the same ability is a different number of map units on maps of different scale, and the same meters", () => {
  const r = 4.15;
  const [a, b] = [MAPS[0], MAPS[1]].map((m) => MapTransform.fromMeta(cropped(m, 0)));
  assert.notEqual(a.metersToMap(r).toFixed(6), b.metersToMap(r).toFixed(6));
  close(a.mapVecToMeters([a.metersToMap(r), 0]), r);
  close(b.mapVecToMeters([0, b.metersToMap(r)]), r);
});

test("strips rotate with the facing and keep their length and width", () => {
  for (const yaw of [0, 45, 90, 173, 270]) {
    const [z] = abilityPrims(spec("Convergent Paths"), { ...at, yaw });
    const pts = (z.prims[0] as Extract<Prim, { kind: "poly" }>).pts;
    const len = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    const wid = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
    close(len, 36 * UU_PER_METER);
    close(wid, 13.5 * UU_PER_METER);
    // it starts 3 m ahead of the caster, along the facing
    const mid: Vec2 = [(pts[0][0] + pts[3][0]) / 2, (pts[0][1] + pts[3][1]) / 2];
    const r = (yaw * Math.PI) / 180;
    close(mid[0], at.x + Math.cos(r) * 300);
    close(mid[1], at.y + Math.sin(r) * 300);
  }
});

test("rectPts is a true rectangle (perpendicular sides)", () => {
  const p = rectPts([0, 0], [Math.SQRT1_2, Math.SQRT1_2], 100, 500, 200);
  const d1 = [p[1][0] - p[0][0], p[1][1] - p[0][1]];
  const d2 = [p[3][0] - p[0][0], p[3][1] - p[0][1]];
  close(d1[0] * d2[0] + d1[1] * d2[1], 0);
});

test("a direction drawn on the map matches the world facing after the map's quarter turns", () => {
  for (let rot = 0; rot < 4; rot++) {
    const t = MapTransform.fromMeta(cropped(MAPS[2], rot));
    const [z] = abilityPrims(spec("Hunter's Fury"), { x: 0, y: 0, yaw: 0 });
    const pts = (z.prims[0] as Extract<Prim, { kind: "poly" }>).pts.map((p) => t.worldToMap(p));
    const dir = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]];
    const heading = ((Math.atan2(dir[0], -dir[1]) * 180) / Math.PI + 360) % 360;
    close(heading, t.yawToMapHeading(0), 1e-6);
  }
});

test("Sage's wall is 10.4 x 1.5 m, across the facing, centred, in 4 segments", () => {
  const [z] = abilityPrims(spec("Barrier Orb"), { x: 0, y: 0, yaw: 0 });
  const [body, ...seams] = z.prims as Extract<Prim, { kind: "poly" | "line" }>[];
  const pts = (body as Extract<Prim, { kind: "poly" }>).pts;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  close(Math.max(...ys) - Math.min(...ys), 1040);
  close(Math.max(...xs) - Math.min(...xs), 150);
  close((Math.max(...ys) + Math.min(...ys)) / 2, 0);
  assert.equal(seams.length, 3);
});

test("walls that stop at terrain are cut where the ray says", () => {
  const ray = (_: Vec2, __: number, max: number) => Math.min(max, 700);
  const [z] = abilityPrims(spec("Trapwire"), { x: 0, y: 0, yaw: 0 }, { ray });
  const l = z.prims[0] as Extract<Prim, { kind: "line" }>;
  close(Math.hypot(l.pts[1][0] - l.pts[0][0], l.pts[1][1] - l.pts[0][1]), 700);
  const [free] = abilityPrims(spec("Trapwire"), { x: 0, y: 0, yaw: 0 });
  const f = free.prims[0] as Extract<Prim, { kind: "line" }>;
  close(Math.hypot(f.pts[1][0] - f.pts[0][0], f.pts[1][1] - f.pts[0][1]), 1500);
});

test("Fast Lane: two walls 3.5 m apart, 45 m ahead and 1.5 m behind", () => {
  const [z] = abilityPrims(spec("Fast Lane"), { x: 0, y: 0, yaw: 0 });
  const [a, b] = z.prims as Extract<Prim, { kind: "line" }>[];
  close(a.pts[0][0], -150);
  close(a.pts[1][0], 4500);
  close(Math.abs(a.pts[0][1] - b.pts[0][1]), 350);
});

test("cones and line-of-sight zones carry their radius, angle and facing", () => {
  const [z] = abilityPrims(spec("Bassquake"), at);
  const p = z.prims[0] as Extract<Prim, { kind: "sight" }>;
  close(p.r!, 4000);
  assert.equal(p.fov, 60);
  assert.equal(p.yaw, at.yaw);
  const [f] = abilityPrims(spec("Flashpoint"), at);
  assert.equal((f.prims[0] as Extract<Prim, { kind: "sight" }>).r, null, "flashes have no range limit");
});

test("abilities with several zones keep them apart (inner and outer damage, detection and effect)", () => {
  const raze = abilityPrims(spec("Showstopper"), at).map((z) => (z.prims[0] as Extract<Prim, { kind: "circle" }>).r);
  assert.deepEqual(raze, [700, 400]);
  const tm = spec("Trademark");
  assert.deepEqual(tm.zones.map((z) => z.role), ["detect", "area"]);
});

test("unknown sizes are drawn as unknown, not as a guess", () => {
  // every area in the table has a size now, so check the rule on a copy with the radius removed
  const slow = spec("Slow Orb");
  const noSize = { ...slow, zones: slow.zones.map((z) => ({ ...z, geo: { type: "circle" as const, r: null } })) };
  const [z] = abilityPrims(noSize, at);
  assert.equal(z.unknown, true);
  assert.equal(z.prims.length, 0);
});

test("cast range: inside, outside, and fixed-distance abilities", () => {
  const sky = spec("Sky Smoke");
  const caster = { x: 0, y: 0, yaw: 0 };
  assert.equal(resolveCast(sky, caster, [5400, 0], 0).outOfRange, false);
  const far = resolveCast(sky, caster, [5600, 0], 0);
  assert.equal(far.outOfRange, true);
  close(far.distanceM!, 56);
  const leer = resolveCast(spec("Leer"), caster, [0, 9000], 0);
  close(leer.place.x, 0);
  close(leer.place.y, 1000, 1e-9);
  close(leer.place.yaw, 90);
  const dc = resolveCast(spec("Dark Cover"), caster, [6400, 0], 0);
  close(dc.travelSeconds!, 1, 1e-9);
  // no caster on the board: lands where asked, range can't be checked
  assert.equal(resolveCast(sky, null, [99999, 0], 0).outOfRange, false);
});

test("zones wait for their windup and grow over their expansion time", () => {
  const pit = spec("Viper's Pit") as AbilitySpec;
  const cloud = pit.zones[0];
  assert.deepEqual(zoneProgress(pit, cloud, 0.5), { k: 0, armed: false });
  close(zoneProgress(pit, cloud, 1 + 2.5).k, 0.5);
  close(zoneProgress(pit, cloud, 10).k, 1);
  const orb = spec("Orbital Strike");
  assert.equal(zoneProgress(orb, orb.zones[0], 1.9).armed, false);
  assert.equal(zoneProgress(orb, orb.zones[0], 2.1).armed, true);
});
