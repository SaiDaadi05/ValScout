/** Room for names and icons on a crowded map. Everything here is in screen pixels, whatever the zoom or turn. */
import type { P } from "./geo.ts";

export type Side = "b" | "t" | "l" | "r";
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const both = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const LINE = 13;
/** Where a name of this width sits on each side of a round token. */
export const nameRect = ([x, y]: P, w: number, r: number, s: Side): Rect =>
  s === "b" ? { x: x - w / 2, y: y + r + 4, w, h: LINE } : s === "t" ? { x: x - w / 2, y: y - r - 19, w, h: LINE } : s === "r" ? { x: x + r + 8, y: y - 6, w, h: LINE } : { x: x - r - 8 - w, y: y - 6, w, h: LINE };
/** Names stay under the token unless there is a reason not to. */
const HABIT: Record<Side, number> = { b: 0, r: 26, l: 26, t: 34 };
export const widthOf = (s: string) => s.length * 6.7;

export interface Named {
  p: P;
  w: number;
  r: number;
  /** shown even when it can't be read, like for a picked player */
  must?: boolean;
}
/** A side for every name, or none where it would only cover another one. */
export function nameSides(list: readonly Named[], also: readonly Rect[] = []): (Side | null)[] {
  const out: (Side | null)[] = list.map(() => null);
  const tokens = list.map((a): Rect => ({ x: a.p[0] - a.r, y: a.p[1] - a.r, w: 2 * a.r, h: 2 * a.r }));
  const taken: Rect[] = [];
  const next = list.map((_, i) => i).sort((a, b) => Number(!!list[b].must) - Number(!!list[a].must) || a - b);
  for (const i of next) {
    const a = list[i];
    let best: Side = "b";
    let cost = Infinity;
    let over = 0;
    for (const s of ["b", "r", "l", "t"] as const) {
      const q = nameRect(a.p, a.w, a.r, s);
      const names = taken.reduce((c, x) => c + both(q, x), 0);
      const rest = tokens.reduce((c, x, j) => (j === i ? c : c + both(q, x)), 0) + also.reduce((c, x) => c + both(q, x), 0);
      const c = names * 3 + rest + HABIT[s];
      if (c < cost) [best, cost, over] = [s, c, names * 2 + rest];
    }
    if (!a.must && over > a.w * LINE * 0.5) continue;
    out[i] = best;
    taken.push(nameRect(a.p, a.w, a.r, best));
  }
  return out;
}

/** Moves round things apart until none covers another. The ones with room stay exactly where they are. */
export function spread(pts: readonly P[], r: readonly number[], gap = 2): P[] {
  const out = pts.map((p): P => [p[0], p[1]]);
  for (let n = 0; n < 60; n++) {
    let moved = false;
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const need = r[i] + r[j] + gap;
        let dx = out[j][0] - out[i][0];
        let dy = out[j][1] - out[i][1];
        let d = Math.hypot(dx, dy);
        if (d >= need - 0.01) continue;
        if (d < 0.5) {
          // on the same spot: fan out, always the same way
          const a = (j * 2.4) % (2 * Math.PI);
          [dx, dy, d] = [Math.cos(a), Math.sin(a), 1];
        }
        const push = (need - Math.min(d, need)) / 2;
        out[i] = [out[i][0] - (dx / d) * push, out[i][1] - (dy / d) * push];
        out[j] = [out[j][0] + (dx / d) * push, out[j][1] + (dy / d) * push];
        moved = true;
      }
    if (!moved) break;
  }
  return out;
}

/** From the 1000 box to pixels around the box's corner, and back. */
export const toPx = ([x, y]: P, k: number, turn: number): P => {
  const a = (turn * Math.PI) / 180;
  return [(x * Math.cos(a) - y * Math.sin(a)) / k, (x * Math.sin(a) + y * Math.cos(a)) / k];
};
export const fromPx = ([x, y]: P, k: number, turn: number): P => {
  const a = (-turn * Math.PI) / 180;
  return [(x * Math.cos(a) - y * Math.sin(a)) * k, (x * Math.sin(a) + y * Math.cos(a)) * k];
};
