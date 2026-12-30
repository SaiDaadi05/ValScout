import { test } from "node:test";
import assert from "node:assert/strict";
import { isClear, isCurrent } from "../src/lib/patterns.ts";
import { interval } from "../src/lib/playcall/math.ts";

test("the app and pipeline/patterns.py use the same 90% range", () => {
  // the same numbers as in tests/test_patterns.py
  for (const [k, n, lo, hi] of [[12, 15, 0.5912, 0.9171], [0, 10, 0, 0.213], [0, 0, 0, 1]]) {
    const got = interval(k, n);
    assert.ok(Math.abs(got[0] - lo) < 0.0005 && Math.abs(got[1] - hi) < 0.0005, `${k} of ${n}: ${got}`);
  }
});

test("a finding is clear only when its range leaves out the base", () => {
  assert.ok(isClear({ lo: 0.5, hi: 0.7, base: 0.4 }));
  assert.ok(isClear({ lo: 0.5, hi: 0.7, base: 0.8 }));
  for (const base of [0.5, 0.6, 0.7]) assert.ok(!isClear({ lo: 0.5, hi: 0.7, base }));
});

test("files from before the rule are not current", () => {
  assert.ok(!isCurrent({ version: 1 }));
  assert.ok(isCurrent({ version: 2 }));
});
