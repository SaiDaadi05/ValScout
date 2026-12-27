import { test } from "node:test";
import assert from "node:assert/strict";
import { MapTransform, UU_PER_METER, type Vec2 } from "../src/lib/mapTransform.ts";
import { sceneFrame, dirToHeading } from "../src/lib/board3d/coordinates.ts";
import { buildModel, rasterToCells, type RasterImage } from "../src/lib/board3d/geometry.ts";
import { deckAt, floorAt, inDeck, surfaceNear, surfacesAt, lineOfSight, mountOnWall, snapToFloor, standable, rayToSolid, wireSpan, wireThrough } from "../src/lib/board3d/collision.ts";
import { viewshed, visibleShare } from "../src/lib/board3d/visibility.ts";
import { anchoredCallouts, mapConfig3D } from "../src/lib/board3d/mapRegistry.ts";
import { pointInPoly } from "../src/lib/board3d/detail.ts";
import { loopsCross, polygons, selfCrossing, slopeCells, vectorize } from "../src/lib/board3d/vector.ts";
import { COVER, FLOOR, LEDGE, VOID, WALL } from "../src/lib/board3d/types.ts";
import { MAPS, cropped } from "./fixtures.ts";

const close = (a: number, b: number, eps = 1e-6, msg?: string) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b)), msg ?? `${a} != ${b}`);

// ---------- coordinates ----------

const frames = () =>
  MAPS.flatMap((m) => [0, 1, 2, 3].map((rot) => ({ name: `${m.name} rot ${rot}`, tf: MapTransform.fromMeta(cropped(m, rot)) })));

test("2D -> 3D -> 2D round trip keeps every position (all maps, all rotations)", () => {
  for (const { name, tf } of frames()) {
    const f = sceneFrame(tf);
    for (const w of [[0, 0], [1234, -5678], [-4200, 3100], [9000, 9000]] as Vec2[]) {
      const s = f.worldToScene(w, 2.5);
      assert.equal(s[1], 2.5);
      const back = f.sceneToWorld(s);
      close(back[0], w[0], 1e-9, `${name} x`);
      close(back[1], w[1], 1e-9, `${name} y`);
      // and the same through map uv, as the 2D board stores it
      const uv = tf.worldToMap(w);
      const s2 = f.mapToScene(uv);
      close(s2[0], s[0], 1e-9);
      close(s2[2], s[2], 1e-9);
      const uv2 = f.sceneToMap(s2);
      close(uv2[0], uv[0], 1e-12);
      close(uv2[1], uv[1], 1e-12);
    }
  }
});

test("one scene unit is one meter in every direction", () => {
  for (const { name, tf } of frames()) {
    const f = sceneFrame(tf);
    const a: Vec2 = [500, -300];
    for (const ang of [0, 30, 90, 137, 270]) {
      const r = (ang * Math.PI) / 180;
      const b: Vec2 = [a[0] + Math.cos(r) * 7.5 * UU_PER_METER, a[1] + Math.sin(r) * 7.5 * UU_PER_METER];
      const sa = f.worldToScene(a);
      const sb = f.worldToScene(b);
      close(Math.hypot(sb[0] - sa[0], sb[2] - sa[2]), 7.5, 1e-9, `${name} ${ang}`);
    }
  }
});

test("facing round trip: yaw -> rotation.y -> yaw, and the direction matches the 2D heading", () => {
  for (const { name, tf } of frames()) {
    const f = sceneFrame(tf);
    for (const yaw of [0, 15, 90, 180, 271, 359]) {
      const back = f.rotYToYaw(f.yawToRotY(yaw));
      close(((back - yaw + 540) % 360) - 180, 0, 1e-9, `${name} yaw ${yaw}`);
      const [dx, dz] = f.yawToDir(yaw);
      close(dirToHeading(dx, dz), tf.yawToMapHeading(yaw), 1e-9);
      close(((f.dirToYaw(dx, dz) - yaw + 540) % 360) - 180, 0, 1e-9);
      // a three.js object looking down -Z turned by rotation.y looks along (-sin, -cos)
      const ry = f.yawToRotY(yaw);
      close(-Math.sin(ry), dx, 1e-9);
      close(-Math.cos(ry), dz, 1e-9);
    }
  }
});

test("heading 0 points up the 2D map, which is -Z in the scene", () => {
  const { tf } = frames()[0];
  const f = sceneFrame(tf);
  const [dx, dz] = f.yawToDir(tf.mapHeadingToYaw(0));
  close(dx, 0, 1e-9);
  close(dz, -1, 1e-9);
});

// ---------- geometry from a synthetic minimap ----------

/**
 * 200 x 200 px synthetic minimap of a 50 m map (4 px per meter): a floor rectangle with an outline,
 * a solid block in the middle, a 2 x 2 m outlined box, and a free-standing line (a ledge).
 */
function synthetic(): RasterImage {
  const w = 200;
  const data = new Uint8ClampedArray(w * w * 4);
  const px = (x: number, y: number, kind: "floor" | "line" | "clear") => {
    const i = (y * w + x) * 4;
    if (kind === "clear") data[i + 3] = 0;
    else if (kind === "floor") data.set([36, 48, 68, 255], i);
    else data.set([120, 138, 164, 255], i);
  };
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) px(x, y, "clear");
  // floor 20..180 px (5..45 m)
  for (let y = 20; y < 180; y++) for (let x = 20; x < 180; x++) px(x, y, x < 22 || x >= 178 || y < 22 || y >= 178 ? "line" : "floor");
  // solid block 80..120 px (20..30 m), outlined
  for (let y = 80; y < 120; y++) for (let x = 80; x < 120; x++) px(x, y, x < 82 || x >= 118 || y < 82 || y >= 118 ? "line" : "clear");
  // a 2 x 2 m box at 40 m, 10 m (160..168, 40..48), outlined, floor inside
  for (let y = 40; y < 48; y++) for (let x = 160; x < 168; x++) px(x, y, x < 161 || x >= 167 || y < 41 || y >= 47 ? "line" : "floor");
  // a free-standing 8 m line at z = 40 m from x = 10..18 m
  for (let x = 40; x < 72; x++) for (let y = 160; y < 162; y++) px(x, y, "line");
  return { data, w, h: w };
}

const cfg = { ...mapConfig3D("test"), elevations: {} };

test("minimap cells: clear, floor and line are told apart", () => {
  const c = rasterToCells(synthetic(), 100);
  assert.equal(c[0], 0);
  assert.equal(c[30 * 100 + 30], 1);
  assert.equal(c[10 * 100 + 30], 2);
});

test("model: outside is void, outline and enclosed blocks are walls, outlined squares are boxes, lone lines are ledges", () => {
  const m = buildModel(synthetic(), 50, cfg);
  assert.equal(m.n, 200);
  close(m.cell, 0.25);
  const at = (x: number, z: number) => m.kind[Math.floor(z / m.cell) * m.n + Math.floor(x / m.cell)];
  assert.equal(at(1, 1), VOID);
  assert.equal(at(10, 10), FLOOR);
  assert.equal(at(25, 25), WALL, "inside the solid block");
  assert.equal(at(20.2, 25), WALL, "its outline");
  assert.equal(at(5.2, 25), WALL, "outer outline");
  assert.equal(at(41, 11), COVER, "inside the box");
  assert.equal(at(14, 40.2), LEDGE, "free-standing line");
  assert.ok(m.blocks.length > 0 && m.blocks.length < 200, `merged into ${m.blocks.length} blocks`);
  const cover = m.blocks.filter((b) => b.kind === "cover");
  assert.ok(cover.length >= 1);
  for (const b of cover) close(b.y1, cfg.coverHeight.m, 1e-6);
});

test("snapping: a spot inside a wall moves to the floor next to it; floor spots stay put", () => {
  const m = buildModel(synthetic(), 50, cfg);
  assert.equal(standable(m, 25, 25), false);
  const s = snapToFloor(m, 20.6, 25, 6)!;
  assert.ok(s && standable(m, s[0], s[1]));
  assert.ok(Math.hypot(s[0] - 20.6, s[1] - 25) < 1.5, "lands beside the wall, not across the map");
  assert.deepEqual(snapToFloor(m, 10.2, 10.2), [10.2, 10.2]);
});

test("line of sight: blocked by the solid block, clear across open floor, over a box only from above", () => {
  const m = buildModel(synthetic(), 50, cfg);
  const eye = (x: number, z: number, h = 1.6): [number, number, number] => [x, floorAt(m, x, z) + h, z];
  assert.equal(lineOfSight(m, eye(10, 25), eye(40, 25)).clear, false, "through the block");
  assert.equal(lineOfSight(m, eye(10, 10), eye(40, 15)).clear, true, "open floor");
  // box spans 40..42 m x 10..12 m and is 1.8 m tall
  assert.equal(lineOfSight(m, eye(37, 11, 1.0), eye(43.5, 11, 1.0)).clear, false, "crouched behind the box");
  assert.equal(lineOfSight(m, eye(37, 11, 2.2), eye(43.5, 11, 2.2)).clear, true, "eyes above the box");
  const r = lineOfSight(m, eye(10, 25), eye(40, 25));
  close(r.distance, 30, 1e-9);
});

test("viewshed: wider when nothing blocks, and the block casts a shadow", () => {
  const m = buildModel(synthetic(), 50, cfg);
  const open = viewshed(m, 10, 10, { heading: 90, fov: 60, range: null });
  const blocked = viewshed(m, 10, 25, { heading: 90, fov: 20, range: null });
  // looking at the block, the floor behind it (x > 30 m) is never visible
  for (const r of blocked.rays)
    for (let k = 0; k < r.samples.length; k++) {
      const x = 10 + r.dx * r.samples[k];
      if (x > 31 && Math.abs(25 + r.dz * r.samples[k] - 25) < 3) assert.equal(r.visible[k], 0);
    }
  assert.ok(visibleShare(open) > 0.9, `open share ${visibleShare(open)}`);
  // a range limit stops rays there
  const lim = viewshed(m, 10, 10, { heading: 90, fov: 10, range: 5 });
  for (const r of lim.rays) assert.ok(r.samples[r.samples.length - 1] <= 5 + 1e-6);
});

test("rays stop at walls tall enough to block, not at the floor", () => {
  const m = buildModel(synthetic(), 50, cfg);
  const d = rayToSolid(m, 10, 25, 1, 0, 60);
  assert.ok(d > 9 && d < 11.5, `hit the block outline at ~10 m, got ${d}`);
});

test("elevations: a configured callout raises its area and blends into a ramp", () => {
  const m = buildModel(synthetic(), 50, { ...cfg, elevations: { High: 2 }, rampMeters: 3 }, [
    { name: "High", u: 0.2, v: 0.2 },
    { name: "Low", u: 0.8, v: 0.8 },
  ]);
  assert.ok(floorAt(m, 10, 10) > 1.5, `raised area ${floorAt(m, 10, 10)}`);
  assert.ok(Math.abs(floorAt(m, 40, 40)) < 0.3, `level area ${floorAt(m, 40, 40)}`);
});

test("every map gets a 3D config, with heights labelled as estimates", () => {
  for (const k of ["haven", "ascent", "bind", "split", "lotus", "sunset", "abyss", "corrode", "unknown-map"]) {
    const c = mapConfig3D(k);
    assert.equal(c.wallHeight.accuracy, "estimated");
    assert.ok(c.notes.length > 0);
    assert.ok(c.references.missing.length > 0);
  }
  assert.equal(mapConfig3D("haven").elevationAccuracy, "estimated");
  // Ascent has hand-placed platforms and stairs (estimated); maps without any stay flat
  assert.equal(mapConfig3D("ascent").elevationAccuracy, "estimated");
  assert.ok(mapConfig3D("ascent").detail?.walls?.some((w) => w.name === "Boathouse divider"));
  assert.equal(mapConfig3D("unknown-map").elevationAccuracy, "missing");
  // every supported map now carries reconstruction data, every figure tagged with a confidence
  for (const k of ["abyss", "ascent", "bind", "breeze", "corrode", "fracture", "haven", "icebox", "lotus", "pearl", "split", "summit", "sunset"]) {
    const d = mapConfig3D(k).detail;
    assert.ok(d, k);
    for (const z of d.zones ?? []) assert.ok(["high", "medium", "low"].includes(z.conf), `${k} ${z.name}`);
  }
});

test("ability footprints keep their table size in the 3D scene (all maps, all rotations)", async () => {
  const { abilitySpec } = await import("../src/lib/abilityData.ts");
  const { abilityPrims } = await import("../src/lib/abilityGeometry.ts");
  const smoke = abilitySpec("Dark Cover")!;
  const r = smoke.zones[0].geo.type === "circle" ? smoke.zones[0].geo.r!.v : NaN;
  assert.ok(r > 0);
  for (const { name, tf } of frames()) {
    const f = sceneFrame(tf);
    const [zp] = abilityPrims(smoke, { x: 1200, y: -800, yaw: 30 });
    const c = zp.prims[0];
    assert.equal(c.kind, "circle");
    if (c.kind !== "circle") continue;
    const centre = f.worldToScene(c.c);
    const rim = f.worldToScene([c.c[0] + c.r, c.c[1]]);
    close(Math.hypot(rim[0] - centre[0], rim[2] - centre[2]), r, 1e-9, name);
  }
});

test("a spot on a box top is above the floor, and line of sight from there clears the box", () => {
  const m = buildModel(synthetic(), 50, cfg);
  const top = m.top[Math.floor(11 / m.cell) * m.n + Math.floor(41 / m.cell)];
  close(top, cfg.coverHeight.m, 1e-6);
  assert.equal(standable(m, 41, 11), false, "a box is not floor");
  // standing on the box, eyes 1.6 m above its top, sees over another box-height obstacle
  assert.equal(lineOfSight(m, [41, top + 1.6, 11], [30, 1.0, 11]).clear, true);
});

// ---------- phase 3: hard edges, stacked floors, cliff rims, anchors ----------

const twoAreas = [
  { name: "High", u: 0.2, v: 0.2 },
  { name: "Low", u: 0.8, v: 0.8 },
];

test("an area a storey up keeps a hard edge (no fake ramp); a small rise still blends", () => {
  const hard = buildModel(synthetic(), 50, { ...cfg, elevations: { High: 3 } }, twoAreas);
  let mid = 0;
  for (let i = 0; i < hard.n * hard.n; i++) if (hard.kind[i] === FLOOR && hard.floor[i] > 0.3 && hard.floor[i] < 2.7) mid++;
  assert.equal(mid, 0, "no cells halfway up a 3 m step");
  assert.equal(slopeCells(hard).reduce((a, b) => a + b, 0), 0);
  const soft = buildModel(synthetic(), 50, { ...cfg, elevations: { High: 1 } }, twoAreas);
  let ramp = 0;
  for (let i = 0; i < soft.n * soft.n; i++) if (soft.kind[i] === FLOOR && soft.floor[i] > 0.2 && soft.floor[i] < 0.8) ramp++;
  assert.ok(ramp > 20, `ramp cells ${ramp}`);
  assert.ok(slopeCells(soft).reduce((a, b) => a + b, 0) > 20, "gentle ramps are drawn as a smooth surface");
});

test("a deck is a floor over a floor: it carries agents and blocks sight between the levels", () => {
  const m = buildModel(synthetic(), 50, { ...cfg, detail: { refs: [], open: [], decks: [{ name: "bridge", rect: [8, 8, 18, 12], y: 3, t: 0.4, conf: "low" }] } });
  assert.equal(deckAt(m, 12, 10), 3, "standing on the deck");
  assert.equal(deckAt(m, 12, 10, 1.5), null, "nothing to stand on below 1.5 m there but the floor");
  assert.equal(deckAt(m, 30, 10), null);
  assert.ok(inDeck(m, 12, 2.8, 10), "the slab sits just under the walk surface");
  assert.ok(!inDeck(m, 12, 1.7, 10), "head height under the deck is free");
  close(floorAt(m, 12, 10), 0, 1e-6, "the ground floor under the deck is still there");
  assert.ok(!lineOfSight(m, [12, 1.6, 10], [12.5, 4.6, 10.5]).clear, "under -> on top: the slab blocks");
  assert.ok(lineOfSight(m, [9, 1.6, 10], [17, 1.6, 10]).clear, "under the deck you can see along it");
  assert.ok(lineOfSight(m, [9, 4.6, 10], [17, 4.6, 10]).clear, "on the deck too");
});

test("a cliff-edged map draws its outline as a parapet, inner blocks stay full walls", () => {
  const m = buildModel(synthetic(), 50, { ...cfg, detail: { refs: [], open: [], rim: { h: 1, conf: "low" } } });
  const at = (x: number, z: number) => Math.floor(z / m.cell) * m.n + Math.floor(x / m.cell);
  const edge = at(25, 5.2);
  assert.equal(m.kind[edge], WALL);
  close(m.top[edge] - m.floor[edge], 1, 1e-6, "outline wall is 1 m");
  const block = at(20.2, 25);
  assert.equal(m.kind[block], WALL);
  assert.ok(m.top[block] - m.floor[block] > 3, "the block in the middle is a full wall");
});

test("corrected callout anchors replace the published point (Sunset), others pass through", () => {
  const side = 130;
  const pub = [{ name: "A Elbow", u: 106 / side, v: 65 / side }, { name: "Nowhere", u: 0.5, v: 0.5 }];
  const out = anchoredCallouts("sunset", side, pub);
  close(out[0].u * side, 118.2, 1e-9);
  close(out[0].v * side, 51.5, 1e-9);
  assert.equal(out[1], pub[1]);
  assert.equal(anchoredCallouts("unknown-map", side, pub), pub);
});

test("3D wall faces follow the minimap's drawn lines to the pixel, not to the 25 cm collision cell", () => {
  // 800 px for 50 m (6.25 cm a pixel): floor 4..46 m outlined by a 0.3 m line, so the wall face is at 4.3 m
  const w = 800;
  const px = 50 / w;
  const data = new Uint8ClampedArray(w * w * 4);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const X = (x + 0.5) * px;
      const Y = (y + 0.5) * px;
      const inMap = X > 4 && X < 46 && Y > 4 && Y < 46;
      const inner = X > 4.3 && X < 45.7 && Y > 4.3 && Y < 45.7;
      if (!inMap) data[i + 3] = 0;
      else if (inner) data.set([36, 48, 68, 255], i);
      else data.set([120, 138, 164, 255], i);
    }
  const m = buildModel({ data, w, h: w }, 50, cfg);
  assert.ok(m.fine && m.fine.w === w);
  const v = vectorize(m);
  const xs = v.wall.flatMap((p) => [p.poly.outer, ...p.poly.holes].flat().map(([x]) => x));
  const face = xs.filter((x) => x > 4 && x < 5).sort((a, b) => Math.abs(a - 4.3) - Math.abs(b - 4.3))[0];
  assert.ok(Math.abs(face - 4.3) < 0.07, `wall face at ${face}`);
  const onFloor = v.wall.some((p) => pointInPoly(p.poly.outer, 4.45, 25) && !p.poly.holes.some((h) => pointInPoly(h, 4.45, 25)));
  assert.ok(!onFloor, "no wall over the floor next to the line");
});

// ---------- things on walls ----------

test("a wall-mounted item sits on the open side of the wall it was dropped on, facing out", () => {
  const m = buildModel(synthetic(), 50, cfg);
  // the outer wall on the left: clicked on its face, on its top, and on the floor beside it
  const face = mountOnWall(m, 5.5, 25, [1, 0])!;
  const top = mountOnWall(m, 5.1, 25)!;
  const floor = mountOnWall(m, 8, 25)!;
  for (const p of [face, top, floor]) {
    assert.ok(p, "found the wall");
    assert.ok(standable(m, p.x, p.z), "on the open side");
    assert.ok(!standable(m, p.x - 0.15, p.z), "right against the wall");
    close(p.out[0], 1, 1e-6);
    close(p.out[1], 0, 1e-6);
    close(p.top, cfg.wallHeight.m, 1e-6, "knows the wall's top");
  }
  assert.equal(mountOnWall(m, 12, 25, null, 2), null, "no wall within reach");
});

test("a tripwire runs from one solid to the next, and is refused when it can't", () => {
  const m = buildModel(synthetic(), 50, cfg);
  const at = mountOnWall(m, 8, 25)!;
  // left wall to the block in the middle of the map
  const w = wireSpan(m, at.x, 0.5, at.z, 1, 0, 15);
  assert.ok(w.ok);
  for (const [x, z] of [w.a, w.b]) assert.ok(!standable(m, x, z), "both ends touch something solid");
  for (let t = 0.05; t < 0.96; t += 0.05) assert.ok(standable(m, w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1]), "open all the way between");
  // the same wire from a spot in the middle of the gap finds both walls too
  const mid = wireSpan(m, 12, 0.5, at.z, 1, 0, 15);
  assert.ok(mid.ok);
  close(mid.a[0], w.a[0], 0.02);
  close(mid.b[0], w.b[0], 0.02);
  assert.equal(wireSpan(m, at.x, 0.5, at.z, 1, 0, 5).ok, false, "too short to reach");
  const across = wireThrough(m, 12, 0.5, at.z, 15)!;
  close(Math.abs(across.dir[0]), 1, 1e-6, "a click on the floor strings it straight across the gap");
  assert.ok(wireSpan(m, across.x, 0.5, across.z, across.dir[0], across.dir[1], 15).ok);
  assert.equal(wireSpan(m, at.x, 9, at.z, 1, 0, 15).ok, false, "above every wall: nothing to hold it");
});

test("standing height at a hard edge is the cell's own level, not halfway down the step", () => {
  const m = buildModel(synthetic(), 50, { ...cfg, detail: { refs: [], open: [], zones: [{ name: "platform", rect: [6, 6, 15, 15], y: 2, conf: "low" }] } });
  // just inside and just outside the platform edge at x = 15
  const inner = floorAt(m, 14.9, 10);
  const outer = floorAt(m, 15.1, 10);
  close(inner, 2, 1e-6, "on the platform at its edge");
  close(outer, 0, 1e-6, "below the platform at its foot");
});

test("surfaces under and on a stacked floor are both there; the nearest to the player's height wins", () => {
  const m = buildModel(synthetic(), 50, { ...cfg, detail: { refs: [], open: [], decks: [{ name: "bridge", rect: [8, 8, 18, 12], y: 3, t: 0.4, conf: "low" }] } });
  const s = surfacesAt(m, 12, 10);
  assert.deepEqual(s.map((x) => x.kind), ["floor", "deck"]);
  assert.equal(surfaceNear(m, 12, 10, 0.2)?.kind, "floor", "a player under the bridge stays under it");
  assert.equal(surfaceNear(m, 12, 10, 2.8)?.kind, "deck", "a player on the bridge stays on it");
  assert.equal(surfacesAt(m, 30, 10).length, 1);
});

test("a crate pushed against a raised platform shows its full height above the upper level", () => {
  // the 2 x 2 m box sits at x 40..42, z 10..12: put a 1 m platform under most of it
  const m = buildModel(synthetic(), 50, { ...cfg, detail: { refs: [], open: [], zones: [{ name: "step", rect: [40.5, 5, 46, 16], y: 1, conf: "low" }] } });
  let top = -Infinity;
  for (let i = 0; i < m.n * m.n; i++) if (m.kind[i] === COVER) top = Math.max(top, m.top[i]);
  assert.ok(top >= 1 + cfg.coverHeight.m - 0.01, `box top ${top}`);
});

test("straightened outlines never fold over themselves", () => {
  // a comb: thin teeth close together are where straightening can cross edges
  const n = 120;
  const mk = new Uint8Array(n * n);
  for (let y = 10; y < 110; y++) for (let x = 10; x < 110; x++) if (y < 30 || (x % 7 < 4 && y < 100)) mk[y * n + x] = 1;
  for (const p of polygons(mk, n, 0.25, 0.3, 0.2, true)) {
    assert.ok(!selfCrossing(p.outer));
    for (const h of p.holes) assert.ok(!selfCrossing(h) && !loopsCross(p.outer, h));
  }
});
