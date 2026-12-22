/** What a wheel event asks of a map: the two boards share this, so a gesture means the same in 2D and 3D. */
export type WheelLike = Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "ctrlKey" | "metaKey" | "timeStamp"> & { wheelDeltaY?: number };

/**
 * Whether a wheel event is a two-finger swipe rather than a mouse wheel. Browsers don't say, but a
 * swipe reports pixels with the old wheelDelta at exactly -3 times them, or moves sideways too;
 * wheel notches come in lines or in steps of 120. A pinch arrives with ctrlKey set.
 */
export function isSwipe(e: WheelLike): boolean {
  if (e.ctrlKey || e.metaKey || e.deltaMode !== 0) return false;
  if (e.deltaX !== 0) return true;
  return e.wheelDeltaY !== undefined && Math.abs(e.wheelDeltaY + 3 * e.deltaY) <= 3;
}

/** Reads a stream of wheel events: a gesture keeps the meaning it started with until it pauses. */
export function wheelReader(): (e: WheelLike) => "slide" | "zoom" {
  let last = { t: -Infinity, swipe: false };
  return (e) => {
    if (e.ctrlKey || e.metaKey) return "zoom";
    const swipe = e.timeStamp - last.t < 200 ? last.swipe : isSwipe(e);
    last = { t: e.timeStamp, swipe };
    return swipe ? "slide" : "zoom";
  };
}

/** Zoom factor of a wheel notch or a pinch step. */
export function wheelZoom(e: WheelLike): number {
  const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1);
  // a pinch sends small steps, a wheel big ones
  return Math.exp(-(e.ctrlKey ? Math.max(-25, Math.min(25, d)) * 0.01 : Math.max(-200, Math.min(200, d)) * 0.002));
}
