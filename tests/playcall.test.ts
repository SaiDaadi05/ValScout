import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, gap, interval, pct } from "../src/lib/playcall/math.ts";
import { onSite } from "../src/lib/siteSpots.ts";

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

test("sites with a misplaced callout move to the middle of the site, other names stay", () => {
  const [site, main] = onSite("sunset", [
    { name: "B Site", u: 0.04, v: 0.56 },
    { name: "B Main", u: 0.2, v: 0.6 },
  ]);
  assert.ok(site.u > 0.1 && site.v < 0.5);
  assert.deepEqual(main, { name: "B Main", u: 0.2, v: 0.6 });
  assert.deepEqual(onSite("haven", [{ name: "C", u: 0.17, v: 0.41 }]), [{ name: "C", u: 0.17, v: 0.41 }]);
});
