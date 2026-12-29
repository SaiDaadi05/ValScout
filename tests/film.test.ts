import { test } from "node:test";
import assert from "node:assert/strict";
import { createEngine } from "../src/lib/playcall/engine.ts";
import { createPaths, FEW } from "../src/components/film/analysis/paths.ts";
import { addressOf, FILM_PAGES, OURS, pageAt, paramsOf, THEIRS } from "../src/components/film/names.ts";
import { dice, matchOf, type Planted } from "./operatorFixture.ts";

test("every dark page has one address and stands in one row of pages", () => {
  assert.equal(new Set(FILM_PAGES.map((p) => p.href)).size, FILM_PAGES.length);
  assert.deepEqual([...THEIRS, ...OURS].sort(), FILM_PAGES.map((p) => p.key).sort());
  assert.equal(pageAt("/coach"), undefined);
});

test("an address says what a page opens, and reads back the same", () => {
  const to = addressOf("MV", { round: "th12", t: "35", player: undefined, key: "" });
  assert.equal(to, "/round?r=th12&t=35");
  assert.deepEqual(paramsOf(new URLSearchParams(to.split("?")[1])), { round: "th12", t: "35" });
  assert.equal(addressOf("CS"), "/call-sheet");
});

test("paths of a topic never count a round twice, and only sure ones claim something", () => {
  const roll = dice(7);
  const { data } = matchOf(Array.from({ length: 66 }, (): Planted => ({ op: roll() < 0.6 ? (roll() < 0.5 ? "A" : "B") : null, won: roll() < 0.5, kill: roll() < 0.6 ? 10 + Math.round(roll() * 20) : undefined })));
  const E = createEngine(data);
  const paths = createPaths(E);
  const rounds = [E.M.them.r.filter((r) => r.s === 0), E.M.them.r.filter((r) => r.s === 1)] as const;
  const topics = (["att", "def"] as const).flatMap((side) => paths.topics(side, ...rounds));
  assert.ok(topics.length > 0);
  for (const t of topics) {
    assert.equal(new Set(t.paths.map((p) => p.key)).size, t.paths.length, t.key);
    for (const p of t.paths) {
      assert.ok(p.k <= p.n && p.n > 0, `${t.key} ${p.key}`);
      if (p.side === "def") assert.ok(!p.sure || p.n >= FEW, `${p.key} claims something on ${p.n} rounds`);
    }
    // split by one moment, so the piles must not overlap
    if (["starts", "fight", "plant", "setup"].includes(t.key) && t.side === "def") {
      const ids = t.paths.flatMap((p) => p.rs.map((r) => r.id));
      assert.equal(new Set(ids).size, ids.length, t.key);
    }
  }
});
