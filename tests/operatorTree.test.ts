import { test } from "node:test";
import assert from "node:assert/strict";
import { createEngine, EVERY_ROUND } from "../src/lib/playcall/engine.ts";
import { createOperator } from "../src/lib/operator/engine.ts";
import { headOf, partOf } from "../src/lib/operator/tree/build.ts";
import { buildTree, eligible, nearest, NO_FILTERS, roundId, type Node } from "../src/lib/operator/tree/nodes.ts";
import type { Team } from "../src/lib/operator/tree/types.ts";
import type { TeamProfile } from "../src/lib/types.ts";
import { matchOf, type Planted } from "./operatorFixture.ts";

const SHAPE = { floor: "", walls: "", rough: "", box: [0, 0, 1000, 1000] as [number, number, number, number] };

/** 44 defense rounds in four matches: 20 with an Operator at A, 8 at B, 12 without one, 4 the feed says nothing about. */
const ROUNDS: Planted[] = Array.from({ length: 44 }, (_, i): Planted => {
  const m = i % 11;
  if (m < 5) return { op: "A", kill: 20 + m, won: m !== 0, how: m === 4 ? "kept" : "bought", cast: { z: "A", t: 5 } };
  if (m < 7) return { op: "B", won: m === 5, how: "bought", cast: { z: "B", t: 5 } };
  return m === 10 ? { op: null, blank: true } : { op: null };
});
const build = (rounds: Planted[]) => {
  const { data, op } = matchOf(rounds);
  const O = createOperator(createEngine(data), op);
  const profile = { team: { name: "Test Team" }, games: op.games.map((g) => ({ gid: g.gid, score: 13, oscore: 7 })) } as unknown as TeamProfile;
  const team: Team = { ...headOf(op, profile), maps: [partOf(O, op, profile, SHAPE)] };
  return { O, team, ...buildTree(team, NO_FILTERS) };
};
const leaves = (n: Node): Node[] => (n.children.length ? n.children.flatMap(leaves) : [n]);

test("every Operator round is in the tree once, and every circle counts what is under it", () => {
  const { O, tree, byId } = build(ROUNDS);
  const known = O.brief(1, EVERY_ROUND).op.map((o) => o.id);
  assert.equal(known.length, 28);
  const ends = leaves(tree);
  assert.ok(ends.every((n) => n.kind === "round"));
  // the same rounds as the report counts, under the same name
  assert.deepEqual(ends.map((n) => n.round!.id).sort(), [...known].sort());
  for (const n of byId.values()) {
    // the attack side has no rounds here, and says so
    assert.equal(n.n, leaves(n).filter((x) => x.round).length);
    assert.equal(n.won, n.rounds.filter((r) => r.won).length);
  }
  assert.equal(tree.n, 28);
});

test("a round sits at the position it was opened from", () => {
  const { team, byId } = build(ROUNDS);
  const side = team.maps[0].sides[1];
  const at = (name: string) => byId.get(`t/test/1/${side.positions.find((p) => p.name === name)!.key}`)!;
  assert.equal(at("A Site").n, 20);
  assert.equal(at("B Site").n, 8);
  for (const r of at("A Site").rounds) assert.equal(r.open!.zone, "A");
  // and a finding that points at a round leads to that very round
  side.rounds.forEach((r, i) => assert.equal(byId.get(roundId(byId.get("t/test/1")!, i))!.round, r));
});

test("a round has what its replay needs", () => {
  const { team } = build(ROUNDS);
  for (const r of team.maps[0].sides[1].rounds) {
    assert.equal(r.P.length, 10);
    const [from, way] = r.P[r.j];
    assert.equal(from, 0);
    assert.ok(way.length / 2 >= r.dur);
    // the first record of the carrier is the spot it opens from, everybody in these rounds stands still
    assert.ok(Math.abs(way[0] - r.open!.u) <= 1 && Math.abs(way[1] - r.open!.v) <= 1);
    if (r.open!.zone === "A") {
      assert.equal(r.kills, 1);
      assert.equal(r.contact!.first, true);
      assert.equal(r.K[0][7], 1);
    }
  }
});

test("findings, tells and setups point at rounds that are there, as many as they say", () => {
  const { team } = build(ROUNDS);
  const { rounds, findings, setups, tells } = team.maps[0].sides[1];
  assert.ok(findings.length > 0);
  const real = (l: number[]) => l.every((i) => rounds[i]) && new Set(l).size === l.length;
  for (const f of [...findings, ...tells]) assert.ok(real(f.right) && real(f.wrong));
  for (const s of setups) {
    assert.ok(real(s.rounds));
    assert.equal(s.rounds.length, s.k);
  }
});

test("filters take rounds away at every level, and never more than there are", () => {
  const { team } = build(ROUNDS);
  const count = (f: Partial<typeof NO_FILTERS>) => buildTree(team, { ...NO_FILTERS, ...f }).tree;
  const [won, lost] = [count({ result: "won" }), count({ result: "lost" })];
  assert.equal(won.n, 20);
  assert.equal(lost.n, 8);
  assert.equal(lost.won, 0);
  assert.equal(count({ how: "carried" }).n, 4);
  assert.equal(count({ how: "new" }).n, 24);
  assert.equal(count({ player: "Ann" }).n, 28);
  assert.equal(count({ player: "Ben" }).n, 0);
});

test("a round without inventories is not counted as a round without an Operator", () => {
  const { team, tree } = build(ROUNDS);
  assert.equal(eligible(tree, team, NO_FILTERS), 40);
  assert.equal(eligible(tree, team, { ...NO_FILTERS, result: "won" }) + eligible(tree, team, { ...NO_FILTERS, result: "lost" }), 40);
});

test("when a filter takes the open circle away, the one above it opens", () => {
  const { team, byId } = build(ROUNDS);
  const b = [...byId.keys()].find((id) => byId.get(id)!.kind === "round" && byId.get(id)!.round!.won)!;
  const lost = buildTree(team, { ...NO_FILTERS, result: "lost" }).byId;
  assert.equal(nearest(lost, b), b.slice(0, b.lastIndexOf("/")));
  // a side stays open with nothing on it, so the place is not lost while a filter is tried
  assert.equal(nearest(buildTree(team, { ...NO_FILTERS, player: "Ben" }).byId, b), "t/test/1");
});

test("a team that never has an Operator gives an empty tree, not an error", () => {
  const { team, tree } = build(Array.from({ length: 11 }, () => ({ op: null })));
  assert.deepEqual(team.players, []);
  assert.equal(team.main, null);
  assert.equal(tree.n, 0);
});
