import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, gap, interval, pct, span } from "../src/lib/playcall/math.ts";
import { createModel } from "../src/lib/playcall/model.ts";
import { onSite } from "../src/lib/siteSpots.ts";
import { matchOf, type Planted } from "./operatorFixture.ts";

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
