/**
 * The window onto the map: which box point sits in the middle, how many pixels a box unit is, and
 * how far the map is turned. Everything on the board goes through this one transform, so agents,
 * utility and drawings can't drift apart from the map at any zoom, turn or screen size.
 */
import type { P } from "./geo.ts";

export interface View {
  /** size of the window in CSS pixels */
  w: number;
  h: number;
  /** box point in the middle */
  x: number;
  y: number;
  /** pixels per box unit */
  z: number;
  /** degrees clockwise */
  turn: number;
  /** the whole map is shown, and stays whole when the window or the turn changes */
  whole: boolean;
}
/** Room kept free around a map shown whole, in pixels. */
export interface Inset {
  l: number;
  r: number;
  t: number;
  b: number;
}

const spin = (deg: number): [number, number] => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
export function toScreen(v: View, p: P): P {
  const [c, s] = spin(v.turn);
  const dx = (p[0] - v.x) * v.z;
  const dy = (p[1] - v.y) * v.z;
  return [v.w / 2 + dx * c - dy * s, v.h / 2 + dx * s + dy * c];
}
export function toBox(v: View, q: P): P {
  const [c, s] = spin(v.turn);
  const dx = (q[0] - v.w / 2) / v.z;
  const dy = (q[1] - v.h / 2) / v.z;
  return [v.x + dx * c + dy * s, v.y - dx * s + dy * c];
}
/** SVG transform for the map layer. */
export function matrix(v: View): string {
  const [c, s] = spin(v.turn);
  const [e, f] = toScreen(v, [0, 0]);
  return `matrix(${v.z * c} ${v.z * s} ${-v.z * s} ${v.z * c} ${e} ${f})`;
}

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 14;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** The whole map as large as it goes in the free part of the window, at the current turn. */
export function fit(v: View, corners: readonly P[], pad: Inset): View {
  const [c, s] = spin(v.turn);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [x, y] of corners) {
    const a = x * c - y * s;
    const b = x * s + y * c;
    x0 = Math.min(x0, a);
    x1 = Math.max(x1, a);
    y0 = Math.min(y0, b);
    y1 = Math.max(y1, b);
  }
  const w = Math.max(50, v.w - pad.l - pad.r);
  const h = Math.max(50, v.h - pad.t - pad.b);
  const z = clamp(Math.min(w / (x1 - x0), h / (y1 - y0)), 0.05, MAX_ZOOM);
  // the turned point that belongs in the middle of the window
  const mx = (x0 + x1) / 2 - ((pad.l - pad.r) / 2) / z;
  const my = (y0 + y1) / 2 - ((pad.t - pad.b) / 2) / z;
  return { ...v, z, x: mx * c + my * s, y: -mx * s + my * c, whole: true };
}
/** Keeps some of the map in the window: its bounds may not leave the middle. */
export function hold(v: View, b: readonly [number, number, number, number]): View {
  return { ...v, x: clamp(v.x, b[0], b[2]), y: clamp(v.y, b[1], b[3]) };
}
/** Zoom about a spot in the window, which stays where it is. */
export function zoomAt(v: View, f: number, at: P, min: number): View {
  const z = clamp(v.z * f, min, MAX_ZOOM);
  const p = toBox(v, at);
  const n = { ...v, z, whole: false };
  const q = toBox(n, at);
  return { ...n, x: n.x + p[0] - q[0], y: n.y + p[1] - q[1] };
}
export function slide(v: View, dx: number, dy: number): View {
  const p = toBox(v, [v.w / 2 - dx, v.h / 2 - dy]);
  return { ...v, x: p[0], y: p[1], whole: false };
}
/** Turn about the middle of the window. */
export const turnTo = (v: View, deg: number): View => ({ ...v, turn: ((deg % 360) + 360) % 360 });
/** A view between two, the short way round, for a smooth move. */
export function between(a: View, b: View, k: number): View {
  const d = ((b.turn - a.turn + 540) % 360) - 180;
  return { ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z * (b.z / a.z) ** k, turn: k >= 1 ? b.turn : (((a.turn + d * k) % 360) + 360) % 360 };
}
