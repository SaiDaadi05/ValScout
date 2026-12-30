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
 * Firefox measures the outside in zoomed pixels too, so this always gives 1 there: see ratioZoom.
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

/** The steps of zoom in Firefox, whose pixel ratio is that of the screen times the zoom. */
const RATIO_STEPS = [1, 1.1, 1.2, 1.33, 1.5, 1.7, 2, 2.4, 3, 4, 5];
/** The scales of a screen without zoom, and the narrowest one somebody works on, in pixels of the page. */
const SCREENS = [3, 2.5, 2.25, 2, 1.75, 1.5, 1.25, 1];
const MAC_SCREENS = [2, 1];
const NARROWEST = 1200;
const stepOf = (z: number) => RATIO_STEPS.find((s) => Math.abs(z / s - 1) < 0.025);

/**
 * The zoom in Firefox, from the pixel ratio and the width of the screen in zoomed pixels. A ratio of 3 is zoom 1.5 on a
 * screen of 2, and one of 1.5 can be either, so `known` is the scale of this screen when it has been seen before. Without
 * it, the least zoom that leaves the screen a usual width counts. `base` is the scale it went by, null when it cannot tell.
 */
export function ratioZoom(ratio: number, screenWidth: number, mac: boolean, known?: number): { zoom: number; base: number | null } {
  if (!(ratio > 0 && screenWidth > 0)) return { zoom: 1, base: null };
  if (known) {
    const step = ratio < known ? 1 : stepOf(ratio / known);
    if (step) return { zoom: step, base: known };
  }
  const pixels = screenWidth * ratio;
  for (const base of mac ? MAC_SCREENS : SCREENS) {
    const step = pixels / base >= NARROWEST - 1 && ratio / base > 0.975 && stepOf(ratio / base);
    if (step) return { zoom: step, base };
  }
  return { zoom: 1, base: null };
}

const KEY = "scout.screens";
/** The screens seen so far: their width in real pixels and their scale. Kept, because Firefox opens a page zoomed in when it was left so. */
let screens: [pixels: number, base: number][] | null = null;
function firefoxZoom() {
  if (!screens)
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      screens = Array.isArray(kept) ? kept.filter((x) => Array.isArray(x) && x[0] > 0 && x[1] > 0) : [];
    } catch {
      screens = [];
    }
  const ratio = window.devicePixelRatio;
  const pixels = window.screen.width * ratio;
  const seen = screens.find(([p]) => Math.abs(p / pixels - 1) < 0.01);
  const { zoom, base } = ratioZoom(ratio, window.screen.width, /Mac/.test(navigator.platform), seen?.[1]);
  if (base && base !== seen?.[1]) {
    screens = [...screens.filter((x) => x !== seen), [Math.round(pixels), base]];
    try {
      localStorage.setItem(KEY, JSON.stringify(screens));
    } catch {
      // private window: known until the page is closed
    }
  }
  return zoom;
}

/** The zoom of this window. A page inside another one cannot tell: the outside it sees is that of the whole browser. */
export const browserZoom = () => (window.parent !== window ? 1 : "mozInnerScreenX" in window ? firefoxZoom() : zoomOf(window));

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
