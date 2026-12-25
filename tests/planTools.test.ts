import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABILITIES } from "../src/lib/abilityData.ts";
import { crossfireOn, cutsOf, flagsOf, lineTo, menAt, overlap, runsTo, tradesAt, unwatched } from "../src/lib/plan/check.ts";
import { poseAt } from "../src/lib/plan/clock.ts";
import { eventsAfter, moveFrom, numbersOf, shiftTo } from "../src/lib/plan/compare.ts";
import { newPage, newPlan } from "../src/lib/plan/edit.ts";
import { factsOf, isSure, sizeSource } from "../src/lib/plan/facts.ts";
import { TOLERANCE_M, onlyThem, runsFrom, takeOver, withPlant } from "../src/lib/plan/fromRound.ts";
import { type P, dist, within } from "../src/lib/plan/geo.ts";
import { fromPx, nameRect, nameSides, spread, toPx } from "../src/lib/plan/labels.ts";
import { ALL_MAPS, type MapFile, type PlanMap, toFloor, openMap } from "../src/lib/plan/maps.ts";
import { pdfOf } from "../src/lib/plan/pdf.ts";
import type { Round } from "../src/lib/playcall/model.ts";
import { incomingKey, loadShelf, plansKey, saveShelf, takeIncoming } from "../src/lib/plan/persist.ts";
import { blockersAt } from "../src/lib/plan/place.ts";
import { type AbilityObj, type AgentObj, type Obj, PACE, type Page, type Plan, type Vec2 } from "../src/lib/plan/types.ts";
import { MAX_ZOOM, type View, fit, hold, matrix, slide, toBox, toScreen, turnTo, zoomAt } from "../src/lib/plan/view.ts";
import { webmOf } from "../src/lib/plan/webm.ts";

const open = (k: string): PlanMap => openMap(JSON.parse(readFileSync(new URL(`../src/lib/plan/maps/${k}.json`, import.meta.url), "utf8")) as MapFile);
const haven = open("haven");
const box = (name: string): P => {
  const c = haven.file.callouts.find((x) => x.name === name)!;
  return [c.u * 1000, c.v * 1000];
};
const spot = (name: string): Vec2 => haven.tf.boxToWorld(box(name));
const man = (id: number, team: "atk" | "def", at: Vec2, over: Partial<AgentObj> = {}): AgentObj => ({ kind: "agent", id, team, agent: `a${id}`, name: `P${id}`, x: at[0], y: at[1], yaw: 0, moves: [], looks: [], ...over });
const use = (id: number, ability: string, at: Vec2, t: number, over: Partial<AbilityObj> = {}): AbilityObj => ({ kind: "ability", id, team: "atk", agent: "omen", ability, x: at[0], y: at[1], yaw: 0, t, ...over });
const page = (objs: Obj[], over: Partial<Page> = {}): Page => newPage("P", { objs, start: 0, end: 100, ...over });
const named = (o: { agent: string; name?: string }) => o.name ?? o.agent;
const near = (a: P, b: P, e = 1e-6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${a} is not ${b}`);

const SCREENS: [number, number][] = [
  [390, 700],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];
const PAD = { l: 60, r: 30, t: 50, b: 40 };

test("the window onto the map is exact both ways at every size, turn and zoom", () => {
  for (const [w, h] of SCREENS)
    for (const turn of [0, 37, 90, 180, 271.5])
      for (const z of [0.4, 1, 3.3, 14]) {
        const v: View = { w, h, x: 480, y: 512, z, turn, whole: false };
        const m = matrix(v).match(/-?[\d.e-]+/g)!.map(Number);
        for (const p of [[0, 0], [1000, 1000], [123.4, 876.5]] as P[]) {
          near(toBox(v, toScreen(v, p)), p, 1e-9 * 1000);
          // the SVG transform puts a point exactly where the pointer maths expects it
          near([m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]], toScreen(v, p), 1e-6);
        }
        // one metre is the same number of pixels everywhere and in every direction
        const px = (a: P, b: P) => dist(toScreen(v, a), toScreen(v, b));
        assert.ok(Math.abs(px([100, 100], [100 + haven.unit, 100]) - px([700, 300], [700, 300 + haven.unit])) < 1e-6);
      }
});

test("the whole map fits the free part of every window on every map, at any turn", () => {
  for (const k of ALL_MAPS) {
    const m = open(k);
    const corners = m.floor.flat();
    for (const [w, h] of SCREENS)
      for (const turn of [0, 45, 90, 180]) {
        const v = fit({ w, h, x: 0, y: 0, z: 1, turn, whole: false }, corners, PAD);
        for (const p of corners) {
          const [x, y] = toScreen(v, p);
          assert.ok(x > PAD.l - 0.5 && x < w - PAD.r + 0.5 && y > PAD.t - 0.5 && y < h - PAD.b + 0.5, `${k} ${w}x${h} turned ${turn}: ${x},${y}`);
        }
      }
  }
});

test("zooming keeps the point under the cursor, sliding follows the hand, turning keeps the middle", () => {
  let v: View = { w: 1200, h: 800, x: 500, y: 500, z: 0.8, turn: 23, whole: true };
  const at: P = [310, 620];
  const under = toBox(v, at);
  for (const f of [1.2, 1.9, 0.6, 3]) {
    v = zoomAt(v, f, at, 0.35);
    near(toBox(v, at), under, 1e-6);
  }
  assert.equal(v.whole, false);
  assert.equal(zoomAt(v, 1e9, at, 0.35).z, MAX_ZOOM);
  const p = toBox(v, [100, 100]);
  near(toScreen(slide(v, 40, -25), p), [140, 75], 1e-6);
  near(toBox(turnTo(v, 199), [600, 400]), toBox(v, [600, 400]), 1e-6);
  const far = hold({ ...v, x: 9999, y: -9999 }, haven.bounds);
  assert.ok(far.x <= haven.bounds[2] && far.y >= haven.bounds[1]);
});

test("names never end on top of each other, and picked players always keep theirs", () => {
  const crowd: P[] = [
    [100, 100],
    [128, 104],
    [112, 126],
    [300, 100],
  ];
  const list = crowd.map((p, i) => ({ p, w: 46, r: 16, must: i === 2 }));
  const s = nameSides(list);
  assert.equal(s[3], "b");
  assert.ok(s[2]);
  const rects = s.flatMap((x, i) => (x ? [nameRect(crowd[i], 46, 16, x)] : []));
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) {
      const w = Math.min(rects[i].x + rects[i].w, rects[j].x + rects[j].w) - Math.max(rects[i].x, rects[j].x);
      const h = Math.min(rects[i].y + rects[i].h, rects[j].y + rects[j].h) - Math.max(rects[i].y, rects[j].y);
      assert.ok(w <= 0 || h <= 0 || w * h < 46 * 13 * 0.5);
    }
  near(fromPx(toPx([321, 654], 1.7, 33), 1.7, 33), [321, 654], 1e-9);
});

test("tokens on one spot are fanned out, the ones with room don't move", () => {
  const out = spread([[50, 50], [50, 50], [52, 50], [400, 50]], [14, 14, 14, 14]);
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(dist(out[i], out[j]) > 27.5);
  assert.deepEqual(out[3], [400, 50]);
});

test("a player dropped just outside a wall ends on the floor, one dropped far away stays there", () => {
  let all = 0;
  let off = 0;
  for (const k of ALL_MAPS) {
    const m = open(k);
    const n = m.grid.n;
    for (const loop of m.floor)
      for (const [x, y] of loop)
        for (const [dx, dy] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) {
          const q = toFloor(m, [x + dx, y + dy]);
          all++;
          if (!within(q, m.floor) && !m.grid.ok[Math.floor((q[1] / 1000) * n) * n + Math.floor((q[0] / 1000) * n)]) off++;
        }
    assert.deepEqual(toFloor(m, [-300, -300]), [-300, -300]);
  }
  // a few corners belong to ledges too thin to stand on, with no floor within 3 m
  assert.ok(off / all < 0.005, `${off} of ${all}`);
});

test("a line is open, or says what cuts it", () => {
  const b = blockersAt(page([]), haven, 0);
  assert.equal(lineTo(box("A Site"), box("C Site"), b), "walls");
  const [x, y] = box("C Site");
  const to: P = [x + 40, y];
  assert.equal(lineTo([x, y], to, { walls: [] }), "open");
  assert.equal(lineTo([x, y], to, { walls: [], smokes: [{ c: [x + 20, y], r: 8 }] }), "smoke");
  assert.equal(lineTo([x, y], to, { walls: [], extra: [[x + 20, y - 20, x + 20, y + 20]] }), "wall");
});

test("how much two smokes overlap", () => {
  assert.equal(overlap({ c: [0, 0], r: 10 }, { c: [30, 0], r: 10 }), 0);
  assert.equal(overlap({ c: [0, 0], r: 10 }, { c: [2, 0], r: 20 }), 1);
  // two equal circles one radius apart: 39.1% of either
  assert.ok(Math.abs(overlap({ c: [0, 0], r: 10 }, { c: [10, 0], r: 10 }) - 0.391) < 0.001);
});

test("trades, crossfires and runs are measured from where everyone stands", () => {
  const c = spot("C Site");
  const a = man(1, "def", c);
  const b = man(2, "def", [c[0] + 500, c[1]]);
  const g = page([a, b, man(3, "def", spot("A Site"))]);
  const t = tradesAt(g, haven, 0, "def");
  assert.equal(t[0].by?.o.id, 2);
  assert.ok(Math.abs(t[0].metres - 5) < 0.01 && t[0].line);
  const [x, y] = box("C Site");
  const men = menAt(page([man(1, "def", haven.tf.boxToWorld([x + 30, y])), man(2, "def", haven.tf.boxToWorld([x, y + 30]))]), haven, 0);
  assert.ok(Math.abs(crossfireOn([x, y], men, { walls: [] })[0].deg - 90) < 0.01);
  const runs = runsTo(menAt(g, haven, 0, "def"), box("C Site"), haven);
  assert.deepEqual(runs.map((r) => r.man.o.id), [1, 2, 3]);
  assert.ok(runs[2].metres > dist(box("A Site"), box("C Site")) / haven.unit && Math.abs(runs[2].seconds - runs[2].metres / PACE.run) < 1e-9);
});

test("a smoke only claims lines that are open without it", () => {
  let any = 0;
  for (const c of haven.file.callouts) {
    for (const cut of cutsOf(use(9, "Dark Cover", haven.tf.boxToWorld([c.u * 1000, c.v * 1000]), 0), haven, 50)) {
      any++;
      assert.equal(lineTo(box(cut.from), box(cut.to), { walls: haven.walls }), "open");
    }
  }
  assert.ok(any > 5);
  assert.deepEqual(cutsOf(use(9, "Paranoia", spot("C Site"), 0), haven), []);
});

test("the plan check finds what can't work, and keeps quiet about a plan that does", () => {
  const c = spot("C Site");
  const plan = newPlan("haven", "x", { us: "atk" });
  const omen = man(1, "atk", c, { agent: "omen" });
  const good = page([omen, use(2, "Dark Cover", [c[0] + 1500, c[1]], 25)], { plant: { t: 30, x: c[0], y: c[1], by: 1 } });
  assert.deepEqual(flagsOf(plan, good, haven, named).map((f) => f.text), []);
  const far = page([man(1, "atk", spot("A Site"), { agent: "omen" })], { plant: { t: 30, x: c[0], y: c[1], by: 1 } });
  assert.match(flagsOf(plan, far, haven, named)[0].text, /still \d+ m from the spike/);
  const dead = page([{ ...omen, out: 20 }, use(2, "Dark Cover", c, 40)], { plant: { t: 30, x: c[0], y: c[1], by: 1 } });
  const texts = flagsOf(plan, dead, haven, named).map((f) => f.text);
  assert.ok(texts.some((x) => /dead before the plant/.test(x)) && texts.some((x) => /is dead by then/.test(x)));
  const twice = page([omen, use(2, "Dark Cover", c, 10), use(3, "Dark Cover", [c[0] + 100, c[1]], 12)]);
  assert.match(flagsOf(plan, twice, haven, named)[0].text, /Two smokes cover the same spot/);
});

test("a callout stops being unwatched once someone looks at it", () => {
  const target = box("C Site");
  const empty = unwatched(page([]), haven, 0, "atk", target, 103);
  assert.ok(empty.length > 0);
  const [x, y] = haven.tf.boxToWorld(empty[0].p);
  assert.ok(!unwatched(page([man(1, "atk", [x, y])]), haven, 0, "atk", target, 103).some((s) => s.name === empty[0].name));
});

test("comparing: clocks line up on the plant, numbers count what is there", () => {
  const c = spot("C Site");
  const a = page([man(1, "atk", c), man(2, "def", c, { out: 33, outBy: 1 }), use(3, "Dark Cover", c, 24), use(4, "Paranoia", c, 28)], { plant: { t: 30, x: c[0], y: c[1], by: 1 } });
  const b = page([], { plant: { t: 41, x: c[0], y: c[1] } });
  assert.equal(shiftTo(a, b, "plant"), 11);
  assert.equal(shiftTo(a, b, "clock"), 0);
  assert.equal(shiftTo(a, page([]), "plant"), 0);
  const n = numbersOf(a, haven);
  assert.deepEqual([n.down, n.before, n.smoke, n.atkNear, n.defNear, n.first?.t, n.first?.by?.id], [34, 2, 10, 1, 1, 33, 1]);
  assert.equal(numbersOf(b, haven).smoke, null);
  assert.equal(numbersOf(page([]), haven).atkNear, null);
  assert.deepEqual(eventsAfter(a, 28).map((e) => [e.t, e.what]), [[28, "use"], [33, "out"]]);
  const later = moveFrom(a, 25, 6);
  assert.deepEqual([later.plant!.t, later.objs.find((o) => o.id === 3)!, (later.objs.find((o) => o.id === 4) as AbilityObj).t].map((x) => (typeof x === "number" ? x : (x as AbilityObj).t)), [36, 24, 34]);
});

test("recorded movement becomes runs that stay within the tolerance at every half second", () => {
  const u = haven.unit;
  // stands, runs along a bend, stops, sets off again at another speed
  const pts: P[] = [];
  for (let i = 0; i < 6; i++) pts.push([300, 300]);
  for (let i = 1; i <= 10; i++) pts.push([300 + i * 2.7 * u, 300]);
  for (let i = 1; i <= 8; i++) pts.push([300 + 27 * u, 300 + i * 2.4 * u]);
  for (let i = 0; i < 6; i++) pts.push(pts[pts.length - 1]);
  for (let i = 1; i <= 8; i++) pts.push([300 + 27 * u - i * 1.2 * u, 300 + 19.2 * u]);
  // shuffles along slowly, never more than a small step at a time
  for (let i = 0; i < 40; i++) pts.push([pts[pts.length - 1][0] - 0.2 * u, pts[pts.length - 1][1]]);
  const s = pts.map((p, i) => ({ t: i / 2, p, est: false }));
  const runs = runsFrom(s, u);
  assert.ok(runs.length >= 3 && runs.length < 14, `${runs.length} runs`);
  const [x, y] = haven.tf.boxToWorld(pts[0]);
  const a = man(1, "atk", [x, y], { moves: runs.map((r) => ({ t: r.t, to: r.pts.slice(1).map((p) => haven.tf.boxToWorld(p)), pace: "run", dur: r.dur, free: true })) });
  for (const q of s) assert.ok(dist(poseAt(a, haven, q.t).p, q.p) / u <= TOLERANCE_M + 1e-6, `${q.t}`);
});

test("a run ends on the exact second the plant starts, not on the next half second", () => {
  const u = haven.unit;
  const s = [0, 0.5, 1, 1.5, 1.7, 2, 2.5, 3].map((t) => ({ t, p: [300 + Math.min(t, 1.7) * 5 * u, 300] as P, est: false }));
  const runs = runsFrom(s, u);
  assert.deepEqual(runs.map((r) => [r.t, Math.round((r.t + r.dur) * 10) / 10]), [[0, 1.7]]);
});

test("the planter is on the spike for the four seconds before it is down", () => {
  const r = { id: "x", dur: 12, by: 1, pt: 14, puv: [0.12, 0.1], S: [[0, 0.5, 0.5], [2, 0.1, 0.1, 9, 0.11, 0.1, 12, 0.119, 0.1, 16, 0.2, 0.1]], K: [[3, 7, 0], [5, 6, 1], [20, 6, 1]] } as unknown as Round;
  const out = withPlant(r);
  assert.deepEqual(out.S[1], [2, 0.1, 0.1, 9, 0.11, 0.1, 10, 0.12, 0.1, 14, 0.12, 0.1, 16, 0.2, 0.1]);
  assert.equal(out.S[0], r.S[0]);
  // they were brought back: someone who plants is alive
  assert.deepEqual(out.K.map((k) => k[0]), [3, 20]);
  assert.equal(out.dur, 14);
  assert.notEqual(out.id, r.id);
  const none = { ...r, pt: null } as Round;
  assert.equal(withPlant(none), none);
});

test("a recorded round can become our plan, or keep only the opponent", () => {
  const c = spot("C Site");
  const p: Plan = { ...newPlan("haven"), us: "def", guest: "Third team", rosters: { atk: [{ agent: "a1", name: "P1" }], def: [{ agent: "a2", name: "P2" }] }, pages: [page([man(1, "atk", c, { out: 40, outBy: 2, basis: "recorded" }), man(2, "def", c, { basis: "recorded" }), use(3, "Dark Cover", c, 5, { team: "def" })])] };
  const ours = takeOver(p, [{ agent: "a2", name: "Ours" }]);
  assert.equal(ours.guest, undefined);
  const o = ours.pages[0].objs.find((x) => x.id === 2) as AgentObj;
  assert.deepEqual([o.name, o.basis], ["Ours", "placed"]);
  // the opponent's side stays marked as recorded
  assert.equal((ours.pages[0].objs.find((x) => x.id === 1) as AgentObj).basis, "recorded");
  const them = onlyThem(p, [{ agent: "a9", name: "Ours" }]);
  assert.deepEqual(them.pages[0].objs.map((x) => x.id), [1]);
  assert.equal((them.pages[0].objs[0] as AgentObj).out, undefined);
});

test("every figure of every ability has a value, and guesses are never called sure", () => {
  for (const a of ABILITIES) {
    for (const f of factsOf(a)) {
      assert.ok(f.value && !/NaN|undefined/.test(f.value), `${a.name}: ${f.what} ${f.value}`);
      if (f.f) assert.equal(isSure(f.f), !["estimated", "community", "derived", "unverified"].includes(f.f.s));
    }
    assert.doesNotThrow(() => sizeSource(a));
  }
});

test("the browser's storage: old boards come over once, blank plans aren't kept, broken data doesn't stop the board", () => {
  const kept = new Map<string, string>();
  let room = Infinity;
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > room) throw new Error("full");
      kept.set(k, v);
    },
    removeItem: (k: string) => void kept.delete(k),
  };
  const old = { v: 2, items: [{ id: 5, kind: "agent", team: "atk", agent: "omen", x: 100, y: 200, yaw: 30 }], strokes: [], rosters: { atk: ["omen"], def: [] }, us: "atk" };
  kept.set("scout.board.haven", JSON.stringify(old));
  const s = loadShelf("haven", haven.tf);
  assert.equal(s.plans.length, 1);
  assert.deepEqual([(s.plans[0].pages[0].objs[0] as AgentObj).x, s.plans[0].us], [100, "atk"]);
  assert.ok(saveShelf("haven", { ...s, plans: [...s.plans, newPlan("haven")] }));
  assert.equal(loadShelf("haven", haven.tf).plans.length, 1);
  assert.equal(kept.get("scout.board.haven"), JSON.stringify(old), "the old board stays where it was");
  // a drawing from Ask AI is taken once
  kept.set(incomingKey("haven"), JSON.stringify({ name: "C hit", board: old }));
  assert.equal(takeIncoming("haven", haven.tf)?.name, "C hit");
  assert.equal(takeIncoming("haven", haven.tf), null);
  // no room: old versions go first
  const big: Plan = { ...s.plans[0], versions: Array.from({ length: 20 }, (_, n) => ({ n: n + 1, at: 0, note: "x".repeat(200), pages: s.plans[0].pages, rosters: s.plans[0].rosters, us: "atk" as const })) };
  room = JSON.stringify({ ...s, plans: [{ ...big, versions: big.versions.slice(-5) }] }).length + 10;
  assert.ok(saveShelf("haven", { ...s, plans: [big] }));
  assert.equal(loadShelf("haven", haven.tf).plans[0].versions.length, 5);
  room = 10;
  assert.equal(saveShelf("haven", s), false);
  for (const junk of ["{", "null", '{"v":3,"plans":[1,{"v":3},null]}', '{"v":3,"plans":"x"}']) {
    kept.set(plansKey("haven"), junk);
    assert.ok(loadShelf("haven", haven.tf).plans.length >= 1);
  }
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

test("the PDF's index points at its objects", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  const out = Buffer.from(pdfOf([{ jpeg, w: 1600, h: 900 }, { jpeg, w: 900, h: 1600 }], "Plan é (1)")).toString("latin1");
  const start = Number(out.match(/startxref\n(\d+)/)![1]);
  assert.ok(out.slice(start).startsWith("xref\n0 10"));
  const rows = [...out.slice(start).matchAll(/^(\d{10}) 00000 n/gm)];
  assert.equal(rows.length, 9);
  rows.forEach((r, i) => assert.ok(out.slice(Number(r[1])).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  assert.match(out, /\/Count 2/);
});

test("the video file has its parts in place, and a jump point for every key frame", () => {
  const data = Uint8Array.from([1, 2, 3]);
  const f = webmOf([0, 50, 100, 150].map((t, i) => ({ data, t, key: i % 2 === 0 })), 1280, 720, "V_VP9", 200);
  assert.deepEqual([...f.slice(0, 4)], [0x1a, 0x45, 0xdf, 0xa3]);
  const hex = Buffer.from(f).toString("hex");
  assert.equal(hex.match(/1f43b675/g)!.length, 2);
  // the segment's own size is the rest of the file
  const seg = hex.indexOf("18538067") / 2;
  let n = 0;
  for (let i = 1; i < 8; i++) n = n * 256 + f[seg + 4 + i];
  assert.equal(seg + 12 + n, f.length);
  const at = (from: number) => hex.indexOf("1f43b675", from) / 2 - (seg + 12);
  const cue = hex.indexOf("1c53bb6b") / 2;
  assert.ok(at(0) > 0 && cue > at(0));
});
