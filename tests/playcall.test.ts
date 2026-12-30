import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, gap, interval, pct, span } from "../src/lib/playcall/math.ts";
import { createEngine } from "../src/lib/playcall/engine.ts";
import { createModel } from "../src/lib/playcall/model.ts";
import type { RawRound } from "../src/lib/playcall/types.ts";
import { onSite } from "../src/lib/siteSpots.ts";
import { dice, MAP, matchOf, type Planted } from "./operatorFixture.ts";

test("the clock counts down from 1:40 and shows the time since the plant after one", () => {
  assert.equal(clock(0), "1:40");
  assert.equal(clock(15), "1:25");
  assert.equal(clock(60, 48), "+12 s");
  assert.equal(clock(48, 48), "0:52");
});

test("the range of a share always holds the share and narrows with more rounds", () => {
  for (const [k, n] of [
    [0, 5],
    [3, 8],
    [21, 35],
    [35, 35],
  ]) {
    const [lo, hi] = interval(k, n);
    assert.ok(lo >= 0 && hi <= 1 && lo <= k / n && hi >= k / n, `${k}/${n}`);
  }
  const width = (k: number, n: number) => interval(k, n)[1] - interval(k, n)[0];
  assert.ok(width(60, 100) < width(6, 10));
  assert.deepEqual(interval(0, 0), [0, 1]);
});

test("a gap is clear only with enough rounds on both sides", () => {
  assert.equal(gap(36, 50, 16, 50).clear, true);
  assert.equal(gap(20, 50, 17, 50).clear, false);
  // a big gap on a handful of rounds is not a finding
  assert.equal(gap(5, 6, 0, 6).clear, false);
  assert.equal(gap(3, 3, 0, 0).clear, false);
});

test("a percentage of no rounds is not a number to show", () => {
  assert.equal(pct(1, 2), 50);
  assert.ok(!Number.isNaN(pct(0, 0)));
});

test("the months a sample comes from always carry the year", () => {
  assert.equal(span(["2025-08-02", "2025-01-18", "2025-06-01"]), "Jan to Aug 2025");
  assert.equal(span(["2026-02-03", "2025-11-20"]), "Nov 2025 to Feb 2026");
  assert.equal(span(["2025-06-01", "2025-06-20"]), "Jun 2025");
  assert.equal(span([]), "");
});

test("the lineup text names the year, within one season and across two", () => {
  // one lineup throughout, so the split leaves the last three matches on the new side
  const since = (...dates: string[]) => {
    const { data } = matchOf(Array.from({ length: 11 * dates.length }, (): Planted => ({ op: null })));
    data.them.games = data.them.games.map((g, i) => ({ ...g, date: dates[i] }));
    const s = createModel(data).them.since!;
    assert.equal(s.label, `S${s.text.slice(1)}`);
    return [s.text, s.before];
  };
  assert.deepEqual(since("2025-02-10", "2025-06-10", "2025-07-10", "2025-08-10"), ["since June 2025", "In February 2025"]);
  assert.deepEqual(since("2025-06-10", "2025-06-17", "2025-07-10", "2025-08-10"), ["since 17 Jun 2025", "In June 2025"]);
  assert.deepEqual(since("2025-02-10", "2025-04-10", "2025-06-10", "2025-07-10", "2025-08-10"), ["since June 2025", "February to April 2025"]);
  assert.deepEqual(since("2025-11-10", "2026-01-10", "2026-02-10", "2026-03-10", "2026-04-10"), ["since February 2026", "November 2025 to January 2026"]);
});

test("sites with a misplaced callout move to the middle of the site, other names stay", () => {
  const [site, main] = onSite("sunset", [
    { name: "B Site", u: 0.04, v: 0.56 },
    { name: "B Main", u: 0.2, v: 0.6 },
  ]);
  assert.ok(site.u > 0.1 && site.v < 0.5);
  assert.deepEqual(main, { name: "B Main", u: 0.2, v: 0.6 });
  assert.deepEqual(onSite("haven", [{ name: "C", u: 0.17, v: 0.41 }]), [{ name: "C", u: 0.17, v: 0.41 }]);
});

// ---- the general signs on made-up rounds

/** The made-up matches of the Operator tests, eleven rounds each, with every round changed to what a test needs. */
function signsOf(n: number, change: (i: number) => Partial<RawRound>, planted: (i: number) => Planted = () => ({ op: null })) {
  const { data } = matchOf(Array.from({ length: n }, (_, i) => planted(i)));
  data.them.r = data.them.r.map((r, i) => ({ ...r, ...change(i) }));
  const { R } = createEngine(data);
  return { tried: R.tried, signs: R.reads.map((r) => ({ id: r.id, z: r.z, d: r.data(R.ATT, R.DEF) })) };
}
/** Where ten players stand, recorded every second, with one change of place at 12 s. */
const stand = (first: string[], then = first) =>
  first.map((name, j) => Array.from({ length: 61 }, (_, t) => [t, ...MAP.cen[MAP.names.indexOf(t < 12 ? name : then[j])]]).flat());
/** An attack round: two around each site, and the fifth in Mid or as the third one at A. */
const attack = (three: boolean, site: "A" | "B"): Partial<RawRound> => ({
  s: 0,
  site,
  pt: 45,
  S: stand(["A Main", "A Main", "B Main", "B Main", three ? "A Main" : "Mid Bottom", "A Site", "A Site", "B Site", "B Site", "Mid Top"]),
});

test("a planted site habit comes out as a sign with its exact counts", () => {
  // six matches, three at A in every third round: 20 of those 22 rounds end at A, and 4 of the 44 others
  const wrong = [9, 42];
  const other = [1, 16, 31, 46];
  const { signs } = signsOf(66, (i) => attack(i % 3 === 0, (i % 3 === 0 && !wrong.includes(i)) || other.includes(i) ? "A" : "B"));
  const sign = signs.find((s) => s.id === "nearA");
  assert.ok(sign, "three around A is found");
  assert.equal(sign.z, "A");
  const { judge, hits, miss, mix, rs } = sign.d;
  assert.deepEqual([judge.k, judge.n, hits.length, miss.length], [20, 22, 20, 2]);
  assert.deepEqual(mix.by, { A: 20, B: 2 });
  assert.equal(judge.base, 24 / 66);
  assert.equal(judge.games.size, 6);
  assert.equal(judge.verdict, "held");
  assert.ok(rs.every((r) => r.i % 3 === 0));
  assert.deepEqual(miss.map((r) => r.i), wrong);
});

test("rounds without a habit give a limited number of false signs", (t) => {
  const seeds = 40;
  const spots = MAP.names.filter((n) => !n.endsWith("Spawn"));
  const got = { tried: 0, shown: 0, held: 0, lean: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const roll = dice(seed * 7919);
    const any = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)];
    const ten = () => Array.from({ length: 10 }, () => any(spots));
    // nine matches, attack and defense in turn: places, smokes, first kills, plants and wins all come from separate rolls
    const { tried, signs } = signsOf(
      99,
      (i) => {
        const site = any(["A", "B", "A", "B", null]);
        const [u, v] = MAP.cen[MAP.names.indexOf(any(spots))];
        const own = roll() < 0.5;
        return { s: i % 2 ? 1 : 0, site, pt: site ? 45 : null, w: roll() < 0.5 ? 1 : 0, S: stand(ten(), ten()), K: [[30, own ? 0 : 5, own ? 5 : 0, 0, u, v, u, v]] };
      },
      () => ({ op: null, ...(roll() < 0.6 && { cast: { z: any(["A", "B"] as const), t: 8 } }) }),
    );
    got.tried += tried;
    got.shown += signs.length;
    got.held += signs.filter((s) => s.d.judge.verdict === "held").length;
    got.lean += signs.filter((s) => s.d.judge.verdict === "lean").length;
  }
  t.diagnostic(`${seeds} teams without a habit: ${JSON.stringify(got)}`);
  assert.ok(got.tried > seeds * 50, `${got.tried} tried`);
  // The limits stand just above what the rule gives today, 2 held and 95 in all, so it cannot get looser unseen. They are
  // no goal: more than two false signs a team is a lot. Lower them once the rule allows for the many signs it tries.
  assert.ok(got.held <= 4, `${got.held} held by luck`);
  assert.ok(got.held + got.lean <= 100, `${got.held + got.lean} signs by luck`);
});

test("a sign seen in one match only is never called held", () => {
  // a perfect habit that only the last of six matches has, and a sample of a single match
  const season = signsOf(66, (i) => attack(i >= 55, i >= 55 || i % 5 === 0 ? "A" : "B")).signs;
  const alone = signsOf(11, (i) => attack(i < 8, i < 8 ? "A" : "B")).signs;
  for (const [signs, n] of [[season, 11], [alone, 8]] as const) {
    const sign = signs.find((s) => s.id === "nearA");
    assert.ok(sign, "three around A is found");
    assert.deepEqual([sign.d.judge.k, sign.d.judge.n, sign.d.judge.games.size], [n, n, 1]);
    for (const s of signs.filter((x) => x.d.judge.games.size === 1)) assert.notEqual(s.d.judge.verdict, "held", s.id);
  }
});
