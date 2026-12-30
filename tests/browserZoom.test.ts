import { test } from "node:test";
import assert from "node:assert/strict";
import { ratioZoom, zoomOf } from "../src/lib/browserZoom.ts";

/** A window at a zoom: bars above the page, a panel beside it, one below it and the frame, all in pixels without zoom. */
const at = (w: number, h: number, zoom: number, { bars = 90, side = 0, below = 0, frame = 0 } = {}) =>
  zoomOf({ outerWidth: w, outerHeight: h, innerWidth: Math.round((w - side - frame) / zoom), innerHeight: Math.round((h - bars - below) / zoom) });

test("zooming in is recognised at every step, whatever the window and its frame", () => {
  for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440]])
    for (const zoom of [1.1, 1.25, 1.5, 1.75, 2, 2.5, 3])
      for (const bars of [0, 90, 130]) for (const frame of [0, 16]) assert.equal(at(w, h, zoom, { bars, frame }), zoom, `${w}x${h} at ${zoom}, bars ${bars}, frame ${frame}`);
});

test("a window without zoom, or zoomed out, counts as 1", () => {
  for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440]])
    for (const zoom of [0.5, 0.8, 0.9, 1]) for (const bars of [0, 90, 160]) for (const frame of [0, 16]) assert.equal(at(w, h, zoom, { bars, frame }), 1);
  assert.equal(zoomOf({ outerWidth: 0, outerHeight: 0, innerWidth: 1280, innerHeight: 720 }), 1);
});

test("a panel of the browser is not taken for zoom", () => {
  for (const side of [220, 360, 480, 700]) assert.equal(at(1440, 900, 1, { side }), 1);
  for (const below of [200, 400]) assert.equal(at(1440, 900, 1, { below }), 1);
});

test("zoom next to an open panel still counts, and never for more than it is", () => {
  const zoom = at(1920, 1080, 1.5, { side: 480 });
  assert.ok(zoom > 1.3 && zoom <= 1.5, String(zoom));
});

test("Firefox: zoom is told from the scale of the screen", () => {
  // real values of Firefox 162 on screens of 1920 px, at a scale of 1 and of 2
  assert.equal(ratioZoom(1, 1920, false).zoom, 1);
  assert.equal(ratioZoom(1.0909, 1760, false).zoom, 1.1);
  assert.equal(ratioZoom(2, 960, false, 1).zoom, 2);
  assert.equal(ratioZoom(2, 1920, true).zoom, 1);
  assert.equal(ratioZoom(2.2222, 1728, true).zoom, 1.1);
  assert.equal(ratioZoom(3, 1280, true).zoom, 1.5);
  assert.equal(ratioZoom(4, 960, true).zoom, 2);
  // a Mac has no screen of 1.5
  assert.equal(ratioZoom(1.5, 1280, true).zoom, 1.5);
});

test("Firefox: a ratio that can be either is no zoom, until the screen is known", () => {
  assert.deepEqual(ratioZoom(1.5, 1280, false), { zoom: 1, base: 1.5 });
  assert.deepEqual(ratioZoom(1.5, 1280, false, 1), { zoom: 1.5, base: 1 });
  // zoomed out
  assert.deepEqual(ratioZoom(1.6, 2400, true, 2), { zoom: 1, base: 2 });
  assert.deepEqual(ratioZoom(1.6, 2400, true), { zoom: 1, base: null });
  // the screen got another scale: what was known no longer fits
  assert.deepEqual(ratioZoom(1.25, 1536, false, 1), { zoom: 1, base: 1.25 });
});
