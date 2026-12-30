/**
 * How far somebody has zoomed the browser in, so that what is scaled to the window does not undo it. Zoom shrinks the inside
 * of a window in both directions and leaves its outside alone. The pixel ratio cannot tell: it is 2 on many screens and 1.25
 * or 1.5 on others without any zoom.
 */
export interface WindowSize {
  outerWidth: number;
  outerHeight: number;
  innerWidth: number;
  innerHeight: number;
}

/** The steps of the zoom commands of browsers. */
const STEPS = [5, 4, 3, 2.5, 2, 1.75, 1.5, 1.25, 1.15, 1.1];
/** What the frame of a window takes at its sides, at most, in pixels without zoom. */
const FRAME = 18;
/** What tabs, address, bookmarks and a notice above the page take, at most. */
const BARS = 170;

/**
 * 1 without zoom, and for a window that is zoomed out. A panel of the browser beside the page, such as developer tools or
 * tabs at the side, also makes the inside narrower, but not lower. So a step of zoom has to explain the whole width and to
 * fit the height. When none does, a panel is open, and the height gives the least the zoom can be.
 * A browser that measures the outside in zoomed pixels too always gives 1.
 */
export function zoomOf({ outerWidth, outerHeight, innerWidth, innerHeight }: WindowSize): number {
  if (!(outerWidth > 0 && outerHeight > 0 && innerWidth > 0 && innerHeight > 0)) return 1;
  // the inside is measured in whole pixels, each of them z wide
  const step = STEPS.find((z) => {
    const beside = outerWidth - innerWidth * z;
    return beside >= -z && beside <= FRAME && outerHeight - innerHeight * z >= -z;
  });
  return step ?? Math.max(1, Math.min(outerWidth / innerWidth, (outerHeight - BARS) / innerHeight));
}

/** The zoom of this window. A page inside another one cannot tell: the outside it sees is that of the whole browser. */
export const browserZoom = () => (window.parent === window ? zoomOf(window) : 1);

const listeners = new Set<() => void>();
const changed = () => {
  // for the font size of the page, before anything asks how large it is
  document.documentElement.style.setProperty("--zoom", String(browserZoom()));
  listeners.forEach((f) => f());
};
/** Tells when the window has another size or zoom, for useSyncExternalStore. */
export function onWindow(f: () => void) {
  listeners.add(f);
  if (listeners.size === 1) {
    window.addEventListener("resize", changed);
    changed();
  }
  return () => {
    listeners.delete(f);
    if (!listeners.size) window.removeEventListener("resize", changed);
  };
}
