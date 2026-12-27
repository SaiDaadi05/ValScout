import { quadtree } from "d3";
import { useSyncExternalStore } from "react";
import { font } from "./assets";
import type { Director, Item, LabelSpec, Scene, Spot } from "./director";

let pen: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
function textWidth(s: string, size: number, weight: number) {
  const key = `${size}|${weight}|${s}`;
  let w = widths.get(key);
  if (w === undefined) {
    pen ??= document.createElement("canvas").getContext("2d")!;
    pen.font = font(weight, size);
    widths.set(key, (w = pen.measureText(s).width));
  }
  return w;
}
export const SIZE = { l: { t: 15, s: 12.5, w: 680 }, m: { t: 13, s: 12, w: 620 }, s: { t: 12, s: 11.5, w: 560 } } as const;
const boxOf = (l: LabelSpec, ui: number): [number, number] => {
  const z = SIZE[l.size ?? "m"];
  return [(Math.max(textWidth(l.title, z.t, z.w), l.sub ? textWidth(l.sub, z.s, 450) : 0) + 2) * ui, (z.t * 1.22 + (l.sub ? z.s * 1.3 : 0)) * ui];
};

/** Which side of its node every label sits on. A label without a free side stays away until there is room. */
let sides = new Map<string, Spot>();
const listeners = new Set<() => void>();
export const useSide = (id: string) =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    () => sides.get(id) ?? null,
  );

interface Box {
  x: number;
  y: number;
  hw: number;
  hh: number;
  id: string;
}
/**
 * Finds a free side for every label at the zoom the picture will rest at, the important ones first. Boxes that are taken
 * sit in a d3.quadtree, so each try only looks at its neighbours. A label keeps the side it had as long as that is free.
 */
export function placeLabels(scene: Scene, dir: Director, zoom: number, x: number, y: number) {
  const at = new Map<string, { x: number; y: number; r: number }>();
  const byId = new Map(scene.items.map((i) => [i.id, i]));
  const where = (i: Item): { x: number; y: number; r: number } => {
    let g = at.get(i.id);
    if (!g) {
      const b = i.base ? where(byId.get(i.base)!) : { x: 0, y: 0 };
      const [dx, dy] = i.polar ? [Math.cos(i.x) * i.y, Math.sin(i.x) * i.y] : [i.x, i.y];
      at.set(i.id, (g = { x: b.x + dx, y: b.y + dy, r: i.r }));
    }
    return g;
  };
  const taken = quadtree<Box>().x((b) => b.x).y((b) => b.y);
  let wide = 0;
  let tall = 0;
  const add = (b: Box) => {
    wide = Math.max(wide, b.hw);
    tall = Math.max(tall, b.hh);
    taken.add(b);
  };
  const labels: { i: Item; l: LabelSpec; x: number; y: number; r: number }[] = [];
  for (const i of scene.items) {
    const g = where(i);
    const [sx, sy, r] = [g.x * zoom + x, g.y * zoom + y, g.r * zoom];
    if (i.data.solid !== false && r > 1) {
      // a circle as a few boxes, so labels can come close to its shoulders
      add({ x: sx, y: sy, hw: r * 0.98, hh: r * 0.38, id: i.id });
      add({ x: sx, y: sy, hw: r * 0.72, hh: r * 0.72, id: i.id });
      add({ x: sx, y: sy, hw: r * 0.38, hh: r * 0.98, id: i.id });
      const o = r + (i.label?.out ?? 0) * zoom;
      if (o > r) add({ x: sx, y: sy, hw: o * 0.8, hh: o * 0.8, id: i.id });
    }
    if (i.label) labels.push({ i, l: i.label, x: sx, y: sy, r: r + (i.label.out ?? 0) * zoom });
  }
  // what lies on top of the picture in its corners: the legend, the way back, the zoom, the button in the middle.
  // Labels stay off them as long as there is another free side
  const { w, h, ui } = dir;
  const corners = [
    ...(w < 640
      ? [
          [0, h - 34, 120, h],
          [0, 0, w * 0.8, 38],
        ]
      : [
          [0, h - 66 * ui, 390 * ui, h],
          [0, 0, 300 * ui, 44 * ui],
          [w - 58 * ui, h - 124 * ui, w, h],
        ]),
    [w / 2 - 85 * ui, h - 64 * ui, w / 2 + 85 * ui, h],
  ];
  const covered = (b: Box) => corners.some(([x0, y0, x1, y1]) => b.x + b.hw > x0 && b.x - b.hw < x1 && b.y + b.hh > y0 && b.y - b.hh < y1);
  const hits = (b: Box, skip: string | null) => {
    let hit = false;
    taken.visit((q, x0, y0, x1, y1) => {
      if (hit) return true;
      if (!q.length) {
        let l: typeof q | undefined = q;
        do {
          const o = l.data;
          if (o.id !== skip && Math.abs(o.x - b.x) < o.hw + b.hw && Math.abs(o.y - b.y) < o.hh + b.hh) hit = true;
        } while (!hit && (l = l.next as typeof q | undefined));
      }
      return x0 > b.x + b.hw + wide || x1 < b.x - b.hw - wide || y0 > b.y + b.hh + tall || y1 < b.y - b.hh - tall;
    });
    return hit;
  };
  const out = new Map<string, Spot>();
  for (const { i, l, x: lx, y: ly, r } of labels.sort((a, b) => b.l.rank - a.l.rank)) {
    const [w, h] = boxOf(l, dir.ui);
    const gap = l.gap ?? 8;
    const old = sides.get(i.id);
    const tries = old && l.want.includes(old) ? [old, ...l.want.filter((s) => s !== old)] : l.want;
    let second: { s: Spot; b: Box } | null = null;
    for (const s of tries) {
      const bx = s === "right" ? lx + r + gap + w / 2 : s === "left" ? lx - r - gap - w / 2 : lx;
      const by = s === "below" ? ly + r + gap + h / 2 : s === "above" ? ly - r - gap - h / 2 : ly;
      const b: Box = { x: bx, y: by, hw: w / 2 + 3, hh: h / 2 + 1, id: `${i.id}#` };
      if (bx - b.hw < 2 || bx + b.hw > dir.w - 2 || by - b.hh < 2 || by + b.hh > dir.h - 2) continue;
      if (hits(b, s === "in" ? i.id : null)) continue;
      if (l.size === "s" && covered(b)) continue;
      if (covered(b)) {
        second ??= { s, b };
        continue;
      }
      second = { s, b };
      break;
    }
    if (second) {
      add(second.b);
      out.set(i.id, second.s);
    }
  }
  sides = out;
  listeners.forEach((f) => f());
}
