import { test } from "node:test";
import assert from "node:assert/strict";
import { isSwipe, wheelReader, wheelZoom, type WheelLike } from "../src/lib/wheel.ts";
import { onRoute } from "../src/lib/mapRoutes.ts";

const ev = (o: Partial<WheelLike>): WheelLike => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: false, timeStamp: 0, ...o });

test("a two-finger swipe slides; a mouse wheel and a pinch zoom", () => {
  assert.equal(isSwipe(ev({ deltaY: 12, wheelDeltaY: -36 })), true);
  assert.equal(isSwipe(ev({ deltaX: 5, wheelDeltaY: 0 })), true);
  assert.equal(isSwipe(ev({ deltaY: 100, wheelDeltaY: -120 })), false);
  assert.equal(isSwipe(ev({ deltaY: 3, deltaMode: 1, wheelDeltaY: -9 })), false);
  assert.equal(isSwipe(ev({ deltaY: 4, wheelDeltaY: -12, ctrlKey: true })), false);
});

test("a gesture keeps its meaning until it pauses", () => {
  const read = wheelReader();
  assert.equal(read(ev({ deltaY: 100, wheelDeltaY: -120, timeStamp: 0 })), "zoom");
  assert.equal(read(ev({ deltaY: 4, wheelDeltaY: -12, timeStamp: 50 })), "zoom");
  assert.equal(read(ev({ deltaY: 4, wheelDeltaY: -12, timeStamp: 500 })), "slide");
  assert.ok(wheelZoom(ev({ deltaY: -100 })) > 1 && wheelZoom(ev({ deltaY: 5, ctrlKey: true })) < 1);
});

test("Bind's teleporter route lines are not floor, the lanes they cross are", () => {
  for (const [u, v] of [[0.05, 0.6], [0.2, 0.813], [0.56, 0.813], [0.95, 0.7], [0.505, 0.44]]) assert.equal(onRoute("bind", u, v), true);
  for (const [u, v] of [[0.47, 0.813], [0.65, 0.813], [0.42, 0.45], [0.55, 0.95]]) assert.equal(onRoute("bind", u, v), false);
  assert.equal(onRoute("ascent", 0.05, 0.6), false);
});
