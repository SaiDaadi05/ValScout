import { test } from "node:test";
import assert from "node:assert/strict";
import { zoomOf } from "../src/lib/browserZoom.ts";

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
