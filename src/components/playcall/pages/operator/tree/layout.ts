import type { Frame, Item } from "./director";

export const TAU = 2 * Math.PI;
/** Between -π and π. */
export const wrap = (a: number) => a - TAU * Math.round(a / TAU);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/**
 * Keeps things around a circle from touching: everybody stays as close to the angle they want as the widths allow.
 * The same idea as d3.forceCollide, on the one dimension that is left on a circle, and run to rest before anything is drawn.
 */
export function spread(want: { a: number; half: number }[], closed: { a: number; half: number }[] = []) {
  const at = want.map((w) => w.a);
  const all = [...want.map((w, i) => ({ i, half: w.half })), ...closed.map((c) => ({ i: -1, half: c.half, a: c.a }))];
  const pos = (x: (typeof all)[number]) => (x.i < 0 ? (x as unknown as { a: number }).a : at[x.i]);
  for (let turn = 0; turn < 260; turn++) {
    let moved = 0;
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const [p, q] = [all[i], all[j]];
        if (p.i < 0 && q.i < 0) continue;
        let d = wrap(pos(q) - pos(p));
        if (d === 0) d = 1e-3 * (j - i);
        const over = p.half + q.half - Math.abs(d);
        if (over <= 0) continue;
        const s = Math.sign(d);
        const [wp, wq] = p.i < 0 ? [0, 1] : q.i < 0 ? [1, 0] : [0.5, 0.5];
        if (p.i >= 0) at[p.i] -= s * over * wp;
        if (q.i >= 0) at[q.i] += s * over * wq;
        moved += over;
      }
    if (moved < 1e-4) break;
    // a light pull home, weaker every time
    if (turn < 200) want.forEach((w, i) => (at[i] += wrap(w.a - at[i]) * 0.04 * (1 - turn / 200)));
  }
  return at.map(wrap);
}

/** Where the nodes are, in world units. */
function placed(items: Item[]) {
  const by = new Map(items.map((i) => [i.id, i]));
  const where = (i: Item): [number, number] => {
    const [bx, by_] = i.base ? where(by.get(i.base)!) : [0, 0];
    return i.polar ? [bx + Math.cos(i.x) * i.y, by_ + Math.sin(i.x) * i.y] : [bx + i.x, by_ + i.y];
  };
  return where;
}
export const spotOf = (items: Item[], id: string) => placed(items)(items.find((i) => i.id === id)!);

/** The box around some nodes, with room for what is written beside them. */
export function boxOf(items: Item[], ids: (id: string) => boolean, side = 0, tall = 0): Frame {
  const where = placed(items);
  const f: Frame = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const i of items) {
    if (!ids(i.id)) continue;
    const [x, y] = where(i);
    f.x0 = Math.min(f.x0, x - i.r - side);
    f.x1 = Math.max(f.x1, x + i.r + side);
    f.y0 = Math.min(f.y0, y - i.r - tall);
    f.y1 = Math.max(f.y1, y + i.r + tall);
  }
  return f;
}
/** Side of a node on which its label points away from the middle. */
export const outward = (a: number): ("right" | "left" | "above" | "below")[] => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const h = c >= 0 ? "right" : "left";
  const v = s >= 0 ? "below" : "above";
  return Math.abs(c) > 0.5 ? [h, v, v === "below" ? "above" : "below"] : [v, h, h === "right" ? "left" : "right"];
};
