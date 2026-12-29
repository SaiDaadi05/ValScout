import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { abilitySpec, ABILITIES } from "../src/lib/abilityData.ts";
import { migrateBoard } from "../src/lib/board.ts";
import { boardToPlan } from "../src/lib/plan/bridge.ts";
import { eventsOf, legsOf, lifeOf, measure, poseAt, stageAt, stamp, worldAt } from "../src/lib/plan/clock.ts";
import { addPhase, backTo, begin, change, clearLayer, copyOf, dropKind, faceAt, keepVersion, newPage, newPlan, order, redo, remove, sendTo, setFive, swapAgent, swapSides, turned, undo, whole } from "../src/lib/plan/edit.ts";
import { curved, dist, hit, len, rounded, sees, simplify, view, within } from "../src/lib/plan/geo.ts";
import { ALL_MAPS, type MapFile, type PlanMap, calloutAt, openMap } from "../src/lib/plan/maps.ts";
import { openFile, planFile, readPlan } from "../src/lib/plan/persist.ts";
import { blockersAt, issuesOf, landing, shapesOf } from "../src/lib/plan/place.ts";
import { type AbilityObj, type AgentObj, PACE, type Vec2 } from "../src/lib/plan/types.ts";
import { route } from "../src/lib/route.ts";

const open = (k: string): PlanMap => openMap(JSON.parse(readFileSync(new URL(`../src/lib/plan/maps/${k}.json`, import.meta.url), "utf8")) as MapFile);
const maps = new Map(ALL_MAPS.map((k) => [k, open(k)]));
const haven = maps.get("haven")!;
const spot = (m: PlanMap, name: string): Vec2 => {
  const c = m.file.callouts.find((x) => x.name === name)!;
  return m.tf.mapToWorld([c.u, c.v]);
};
const agent = (at: Vec2, over: Partial<AgentObj> = {}): AgentObj => ({ kind: "agent", id: 1, team: "atk", agent: "omen", x: at[0], y: at[1], yaw: 0, moves: [], looks: [], ...over });
const ability = (name: string, at: Vec2, over: Partial<AbilityObj> = {}): AbilityObj => ({ kind: "ability", id: 2, team: "atk", agent: "omen", ability: name, x: at[0], y: at[1], yaw: 0, t: 0, ...over });

test("all 13 maps open with a floor, walls and a grid, and their transform is reversible to a millimetre", () => {
  assert.equal(maps.size, 13);
  for (const [k, m] of maps) {
    assert.ok(m.floor.length && m.walls.length > 100, k);
    for (const p of [[0, 0], [1234.5, -5678.9], [9000, 4000]] as Vec2[]) {
      const [x, y] = m.tf.boxToWorld(m.tf.worldToBox(p));
      assert.ok(Math.hypot(x - p[0], y - p[1]) < 0.1, `${k}: ${x},${y}`);
    }
    // 1 m is the same length in the box in every direction
    const a = m.tf.worldToBox([0, 0]);
    for (const q of [[100, 0], [0, 100], [70.710678, 70.710678]] as Vec2[]) assert.ok(Math.abs(dist(a, m.tf.worldToBox(q)) - m.unit) < 1e-6, k);
  }
});

test("every callout on every map can be walked to from the attackers' spawn", () => {
  for (const [k, m] of maps) {
    const s = m.file.callouts.find((c) => /^attacker/i.test(c.name))!;
    // four callouts sit on top of large boxes, which a flat map has no way up to
    const onBox = new Set(["abyss B Danger", "corrode B Tower", "icebox A Pipes", "summit B Tower"]);
    for (const c of m.file.callouts) if (!onBox.has(`${k} ${c.name}`)) assert.ok(route(m.grid, [s.u, s.v], [c.u, c.v]), `${k}: ${c.name}`);
  }
});

test("runs take the real walk around walls at the real speed", () => {
  const a = agent(spot(haven, "C Long"), { moves: [{ t: 10, to: [spot(haven, "C Site")], pace: "run" }] });
  const [l] = legsOf(a, haven);
  const straight = dist(l.path[0], l.path[l.path.length - 1]) / haven.unit;
  assert.ok(l.m >= straight - 1e-6);
  assert.ok(Math.abs(l.t1 - l.t0 - l.m / PACE.run) < 1e-6);
  for (let t = l.t0; t < l.t1; t += 0.25) {
    const p = poseAt(a, haven, t).p;
    const g = haven.grid;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) near ||= !!g.ok[(Math.floor((p[1] / 1000) * g.n) + dy) * g.n + Math.floor((p[0] / 1000) * g.n) + dx];
    assert.ok(near, `off the floor at ${t}`);
  }
  assert.deepEqual(poseAt(a, haven, 5).p, haven.tf.worldToBox([a.x, a.y]));
  assert.ok(dist(poseAt(a, haven, 99).p, haven.tf.worldToBox(spot(haven, "C Site"))) < 1e-6);
  const slow = legsOf({ ...a, moves: [{ ...a.moves[0], pace: "walk" }] }, haven)[0];
  assert.ok(slow.t1 > l.t1);
});

test("a run that starts before the last one ended cuts it short", () => {
  const a = agent(spot(haven, "Attacker Spawn"), { moves: [{ t: 0, to: [spot(haven, "C Site")], pace: "run" }, { t: 4, to: [spot(haven, "Attacker Spawn")], pace: "run" }] });
  const [one, two] = legsOf(a, haven);
  assert.equal(one.t1, 4);
  assert.ok(Math.abs(one.m - 4 * PACE.run) < 0.01);
  assert.ok(dist(one.path[one.path.length - 1], two.path[0]) < 1e-6);
});

test("looks hold until the next run, and a look during a run wins", () => {
  const yaw = haven.tf.mapHeadingToYaw(90);
  const a = agent(spot(haven, "Attacker Spawn"), { yaw: haven.tf.mapHeadingToYaw(0), looks: [[3, yaw]], moves: [{ t: 5, to: [spot(haven, "C Long")], pace: "run" }] });
  const near = (x: number, y: number) => assert.ok(Math.abs(((x - y + 540) % 360) - 180) < 0.01, `${x} vs ${y}`);
  near(poseAt(a, haven, 1).h, 0);
  near(poseAt(a, haven, 4).h, 90);
  assert.ok(Math.abs(poseAt(a, haven, 6).h - 90) > 1);
  near(poseAt({ ...a, looks: [[3, yaw], [6, yaw]] }, haven, 7).h, 90);
});

test("dragging a player: the start spot at the start, a run later, a small correction when they stand", () => {
  const from = spot(haven, "C Long");
  const to = spot(haven, "C Site");
  const a = agent(from);
  assert.equal(dropKind(a, haven, 0, 0, haven.tf.worldToBox(to)), "start");
  const moved = sendTo(a, haven, 0, 0, to);
  assert.deepEqual([moved.x, moved.y, moved.moves.length], [to[0], to[1], 0]);
  const ran = sendTo(a, haven, 12, 0, to);
  assert.equal(ran.moves.length, 1);
  assert.deepEqual([ran.x, ran.y], from);
  // still on the way: the same run gets a new end
  const again = sendTo(ran, haven, 13, 0, from);
  assert.equal(again.moves.length, 1);
  const end = legsOf(ran, haven)[0].t1;
  const fixed = sendTo(ran, haven, end + 1, 0, [to[0] + 100, to[1]]);
  assert.equal(fixed.moves.length, 1);
  assert.deepEqual(fixed.moves[0].to[0], [to[0] + 100, to[1]]);
  // facing works the same way
  assert.equal(faceAt(a, haven, 0, 0, 45).yaw, 45);
  assert.deepEqual(faceAt(a, haven, 20, 0, 45).looks, [[20, 45]]);
});

test("utility is up at its second, cast a little earlier, and gone after its published time", () => {
  const smoke = lifeOf({ ability: "Sky Smoke", t: 20 });
  assert.deepEqual([smoke.cast, smoke.on, smoke.off], [19, 20, 39.25]);
  assert.equal(stageAt(smoke, 13), "later");
  assert.equal(stageAt(smoke, 15), "soon");
  assert.equal(stageAt(smoke, 19.5), "forming");
  assert.equal(stageAt(smoke, 20), "on");
  assert.equal(stageAt(smoke, 39.3), "gone");
  // Sage's 40 s count from the cast
  assert.equal(lifeOf({ ability: "Barrier Orb", t: 2 }).off, 40);
  assert.equal(lifeOf({ ability: "Turret", t: 2 }).off, Infinity);
  assert.equal(lifeOf({ ability: "Sky Smoke", t: 20, dur: null }).off, Infinity);
  assert.equal(lifeOf({ ability: "Toxic Screen", t: 20 }).known, false);
});

test("every ability of every agent is drawn on every map at its real size, or says it has none", () => {
  for (const [k, m] of maps) {
    const at = m.file.sites[0];
    const w = m.tf.mapToWorld([at.u, at.v]);
    for (const spec of ABILITIES) {
      const shapes = shapesOf(spec, { x: w[0], y: w[1], yaw: 30 }, m);
      assert.equal(shapes.length >= spec.zones.length, true, `${k} ${spec.name}`);
      for (const z of spec.zones) {
        if (z.geo.type !== "circle" || !z.geo.r) continue;
        const s = shapes.find((x) => x.type === "disc" && x.label === z.label);
        assert.ok(s?.type === "disc" && Math.abs(s.r / m.unit - z.geo.r.v) < 1e-6, `${k} ${spec.name}`);
      }
      for (const s of shapes)
        for (const p of s.type === "strip" ? s.pts : s.type === "wall" || s.type === "way" ? s.line : []) assert.ok(p.every(Number.isFinite), `${k} ${spec.name}`);
    }
  }
});

test("walls stop at terrain where the game stops them, and steered ones follow the way drawn, up to their length", () => {
  const at = spot(haven, "C Long");
  const wire = shapesOf(abilitySpec("Trapwire")!, { x: at[0], y: at[1], yaw: 0 }, haven).find((s) => s.type === "wall")!;
  assert.ok(wire.type === "wall" && len(wire.line) / haven.unit <= 15 + 1e-6);
  const go = abilitySpec("High Tide")!;
  const path: Vec2[] = [[at[0] + 4000, at[1]], [at[0] + 4000, at[1] + 4000]];
  const tide = shapesOf(go, { x: at[0], y: at[1], yaw: 0, path }, haven).find((s) => s.type === "wall")!;
  assert.ok(tide.type === "wall" && tide.line.length === 3 && Math.abs(len(tide.line) / haven.unit - 60) < 0.01);
  const strip = shapesOf(abilitySpec("Fault Line")!, { x: at[0], y: at[1], yaw: 0, len: 20 }, haven).find((s) => s.type === "strip")!;
  assert.ok(strip.type === "strip" && Math.abs(dist(strip.pts[0], strip.pts[1]) / haven.unit - 20) < 0.01);
});

test("smokes and walls block a look, cages of light do not", () => {
  const a = haven.tf.worldToBox(spot(haven, "C Long"));
  // a clear line on C Long, a smoke in the middle of it
  let b = a;
  for (let d = 5; d < 40; d++) {
    const q = [a[0], a[1] - d * haven.unit] as [number, number];
    if (!sees(a, q, haven)) break;
    b = q;
  }
  assert.ok(dist(a, b) / haven.unit > 12, "C Long has a clear line");
  const mid = haven.tf.boxToWorld([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  const g = newPage("x", { objs: [ability("Dark Cover", mid, { t: 10 })] });
  assert.equal(sees(a, b, blockersAt(g, haven, 5)), true);
  assert.equal(sees(a, b, blockersAt(g, haven, 12)), false);
  assert.equal(sees(a, b, blockersAt(g, haven, 40)), true);
  const seen = view(a, 0, 103, blockersAt(g, haven, 12));
  assert.equal(within(b, [seen]), false);
  const cross = newPage("x", { objs: [ability("Barrier Mesh", mid, { t: 10 })] });
  assert.equal(sees(a, b, blockersAt(cross, haven, 12)), true);
});

test("a cast is checked against its range from where the player stands at that second", () => {
  const a = agent(spot(haven, "Attacker Spawn"));
  const spec = abilitySpec("Trademark")!;
  const far = spot(haven, "C Site");
  assert.equal(issuesOf(spec, { x: far[0], y: far[1] }, { x: a.x, y: a.y, name: "Chamber" }, haven).length, 1);
  assert.deepEqual(issuesOf(spec, { x: far[0], y: far[1] }, null, haven), []);
  // things that hang on walls snap to the nearest one and face away from it
  const cam = landing(abilitySpec("Spycam")!, [], { team: "def", agent: "cypher" }, spot(haven, "C Long"), 0, haven, 0);
  const p = haven.tf.worldToBox([cam.x, cam.y]);
  assert.ok(Math.min(...haven.walls.map((s) => hit(p, 0, 1, [s], 9e9))) >= 0);
  const h = (haven.tf.yawToMapHeading(cam.yaw) * Math.PI) / 180;
  assert.ok(hit(p, Math.sin(h), -Math.cos(h), haven.walls, 500) > 2 * haven.unit, "faces the open side");
});

test("selection, groups, order and copies", () => {
  const w = spot(haven, "C Long");
  let g = newPage("x", { objs: [agent(w, { id: 1, group: 9 }), agent(w, { id: 2, agent: "sova", group: 9 }), ability("Dark Cover", w, { id: 3, by: 1 }), agent(w, { id: 4, agent: "jett", lock: true })] });
  assert.deepEqual([...whole(g, [1])].sort(), [1, 2]);
  assert.deepEqual(order(g, new Set([1]), "front").objs.map((o) => o.id), [2, 3, 4, 1]);
  assert.deepEqual(order(g, new Set([3]), -1).objs.map((o) => o.id), [1, 3, 2, 4]);
  assert.deepEqual(order(g, new Set([4]), 1).objs.map((o) => o.id), [1, 2, 3, 4]);
  g = remove(g, new Set([1, 4]));
  assert.deepEqual(g.objs.map((o) => o.id), [2, 3, 4], "locked things stay");
  assert.equal((g.objs[1] as AbilityObj).by, undefined);
  const p = newPlan("haven", "x", { pages: [newPage("x", { objs: [agent(w, { id: 1, group: 9 }), ability("Dark Cover", w, { id: 3, by: 1, group: 9 })] })] });
  const c = copyOf(p, p.pages[0].objs, 300, 0);
  assert.equal(new Set([...c, ...p.pages[0].objs].map((o) => o.id)).size, 4);
  assert.equal((c[1] as AbilityObj).by, c[0].id);
  assert.ok(c[0].group === c[1].group && c[0].group !== 9);
  assert.equal((c[0] as AgentObj).x, w[0] + 300);
  assert.equal(clearLayer(p.pages[0], "utility").objs.length, 1);
});

test("turning a selection keeps every distance", () => {
  const w = spot(haven, "C Long");
  const a = agent([w[0] + 500, w[1]], { moves: [{ t: 1, to: [[w[0] + 900, w[1] + 200]], pace: "run" }] });
  const b = turned(a, w, 90);
  assert.ok(Math.abs(Math.hypot(b.x - w[0], b.y - w[1]) - 500) < 1e-6);
  assert.equal(b.yaw, 90);
  assert.ok(Math.abs(Math.hypot(b.moves[0].to[0][0] - b.x, b.moves[0].to[0][1] - b.y) - Math.hypot(400, 200)) < 1e-6);
});

test("undo and redo go back one step at a time, and one drag is one step", () => {
  let h = begin(newPlan("haven"));
  const name = (s: string) => (p: ReturnType<typeof newPlan>) => ({ ...p, name: s });
  h = change(h, name("a"));
  h = change(h, name("b"), "drag1");
  h = change(h, name("c"), "drag1");
  h = change(h, name("d"), "drag2");
  h = undo(h);
  assert.equal(h.now.name, "c");
  h = undo(h);
  assert.equal(h.now.name, "a");
  h = redo(h);
  assert.equal(h.now.name, "c");
  h = change(h, name("e"));
  assert.equal(h.next.length, 0);
});

test("versions: keep, go back, and nothing is lost on the way", () => {
  let p = newPlan("haven");
  p = keepVersion(p, "first");
  assert.equal(keepVersion(p, "same").versions.length, 1);
  const w = spot(haven, "C Long");
  p = { ...p, pages: p.pages.map((g) => ({ ...g, objs: [agent(w)] })) };
  p = backTo(p, 1);
  assert.equal(p.pages[0].objs.length, 0);
  assert.equal(p.versions[p.versions.length - 1].pages[0].objs.length, 1);
});

test("lineups, agent swaps and side swaps", () => {
  const w = spot(haven, "C Long");
  let p = newPlan("haven", "x", { us: "atk", rosters: { atk: [{ agent: "omen", name: "P1" }], def: [{ agent: "omen" }] }, pages: [newPage("x", { objs: [agent(w, { name: "P1", moves: [{ t: 3, to: [w], pace: "run" }] }), ability("Dark Cover", w), agent(w, { id: 5, team: "def" })] })] });
  p = swapAgent(p, "atk", "omen", "astra");
  const o = p.pages[0].objs;
  assert.deepEqual(o.map((x) => x.kind === "agent" && [x.agent, x.team, x.moves.length]), [["astra", "atk", 1], ["omen", "def", 0]]);
  const s = swapSides(p);
  assert.equal(s.us, "def");
  assert.equal((s.pages[0].objs[0] as AgentObj).team, "def");
  assert.equal(setFive(p, "atk", []).pages[0].objs.length, 1);
  assert.equal(addPhase(p.pages[0], 20, "Fake").phases.map((x) => x.t).join(), "0,20,40,65");
});

test("a plan survives storage and files; broken parts are dropped, not guessed", () => {
  const w = spot(haven, "C Long");
  const p = newPlan("haven", "C split", { pages: [newPage("x", { objs: [agent(w, { moves: [{ t: 3, to: [w], pace: "run" }] }), ability("Dark Cover", w)], plant: { t: 50, x: w[0], y: w[1] } })] });
  assert.deepEqual(JSON.parse(JSON.stringify(readPlan(JSON.parse(JSON.stringify(p))))), JSON.parse(JSON.stringify(p)));
  const f = openFile(planFile(p))!;
  assert.equal(f.name, "C split");
  assert.notEqual(f.id, p.id);
  assert.deepEqual((f.pages[0].objs[0] as AgentObj).x, w[0]);
  assert.equal(openFile("not a plan"), null);
  assert.equal(readPlan({ v: 2, items: [] }), null);
  const bad = readPlan({ ...p, pages: [{ ...p.pages[0], objs: [{ kind: "agent", id: 1, agent: "omen", x: null, y: 2 }, { kind: "what" }, ...p.pages[0].objs] }] })!;
  assert.equal(bad.pages[0].objs.length, 2);
});

test("boards saved by the old versions become a plan with every spot, facing and drawing kept", () => {
  const uv: Vec2 = [0.42, 0.61];
  const old = migrateBoard({ items: [{ id: 3, kind: "agent", team: "def", agent: "sage", u: uv[0], v: uv[1], rot: 90, vision: true }, { id: 4, kind: "ability", team: "def", agent: "sage", ability: "Barrier Orb", u: 0.4, v: 0.6, rot: 0, vision: true }], strokes: [{ c: "#fff", pts: [[1, 2], [30, 40]] }], rosters: { def: ["sage"] }, us: "def" }, haven.tf);
  const g = boardToPlan(old, "haven", "Saved board").pages[0];
  assert.equal(g.objs.length, 3);
  const placed = g.objs.filter((o) => o.kind === "agent" || o.kind === "ability");
  assert.deepEqual(placed.map((i) => [i.id, i.x, i.y, i.yaw]), old.items.map((i) => [i.id, i.x, i.y, i.yaw]));
  assert.deepEqual(g.objs.flatMap((o) => (o.kind === "line" ? [o.pts] : [])), old.strokes.map((s) => s.pts));
  assert.equal(poseAt(g.objs.find((o) => o.kind === "agent") as AgentObj, haven, 0).h, 90);
});

test("plans, files and boards that still carry a height open with everything else unchanged", () => {
  const w = spot(haven, "C Long");
  const p = newPlan("haven", "C split", { pages: [newPage("x", { objs: [agent(w, { yaw: 40, looks: [[5, 90]], moves: [{ t: 3, to: [w], pace: "run" }] }), ability("Dark Cover", w, { t: 12, dur: 15 }), { kind: "line", id: 7, made: "pen", pts: [w, [w[0] + 300, w[1]]], color: "#fff", width: 3, dash: 0, alpha: 1 }], plant: { t: 50, x: w[0], y: w[1] } })] });
  const plain = JSON.parse(JSON.stringify(keepVersion(p, "before"))) as typeof p;
  const high = (q: typeof p): unknown => JSON.parse(JSON.stringify(q), (k, v) => (v && (v.kind === "agent" || v.kind === "ability") ? { ...v, lift: 1.8 } : v));
  assert.match(JSON.stringify(high(plain)), /"lift":1.8/);
  assert.deepEqual(JSON.parse(JSON.stringify(readPlan(high(plain)))), plain);
  assert.deepEqual(openFile(JSON.stringify(high(plain)))!.pages, readPlan(plain)!.pages);
  const item = { id: 3, kind: "agent", team: "def", agent: "sage", x: w[0], y: w[1], yaw: 10, vision: false };
  const flat = (lift?: number) => boardToPlan(migrateBoard({ v: 2, items: [{ ...item, ...(lift ? { lift } : {}) }], strokes: [], rosters: {}, us: "def" }, haven.tf), "haven", "Saved board").pages[0].objs;
  assert.deepEqual(flat(2), flat());
});

test("the round clock: buy time, round time, then the spike's own 45 seconds", () => {
  assert.deepEqual(stamp(-12), { s: "0:12", spike: false, buy: true });
  assert.equal(stamp(0).s, "1:40");
  assert.equal(stamp(57.4, 57.4).s, "0:45");
  assert.equal(stamp(57.4, 57.4).spike, true);
  const g = newPage("x", { plant: { t: 53, x: 0, y: 0 } });
  assert.deepEqual(eventsOf(g), [0, 40, 53, 57, 65]);
});

test("measuring gives metres and seconds, straight or walked", () => {
  const a = spot(haven, "Attacker Spawn");
  const b = spot(haven, "C Site");
  const s = measure(haven, a, b, false);
  const w = measure(haven, a, b, true);
  assert.ok(Math.abs(s.metres - Math.hypot(a[0] - b[0], a[1] - b[1]) / 100) < 1e-6);
  assert.ok(w.metres > s.metres);
  assert.ok(Math.abs(w.run - w.metres / 5.4) < 1e-9);
  assert.equal(calloutAt(haven, ...(haven.tf.worldToMap(b) as [number, number])), "C Site");
  const at = worldAt(agent(a, { moves: [{ t: 0, to: [b], pace: "run" }] }), haven, 200);
  assert.ok(Math.hypot(at.x - b[0], at.y - b[1]) < 1e-3);
});

test("a freehand line keeps its shape at a fraction of its points", () => {
  const raw = Array.from({ length: 400 }, (_, i): [number, number] => [i, 40 * Math.sin(i / 30)]);
  const s = simplify(raw, 0.8);
  assert.ok(s.length < 60);
  for (const p of raw) assert.ok(Math.min(...s.slice(1).map((q, i) => dist(p, [s[i][0], s[i][1]]) + dist(p, q) - dist(s[i], q))) < 1.5);
  assert.match(curved(s), /^M0 0C/);
  assert.match(rounded(s), /^M0 0L/);
});
