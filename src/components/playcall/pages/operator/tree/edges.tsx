import type { EdgeProps } from "@xyflow/react";
import { memo } from "react";
import type { TreeRound } from "@/lib/operator/tree/types";
import { geoOf, spotAt } from "./live";
import { markOf } from "./nodes";
import { useStore } from "./store";

const f = (x: number) => x.toFixed(1);
/** A soft arm between two nodes, from rim to rim. */
const arm = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, bend: number) => {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [ux, uy] = [(x1 - x0) / d, (y1 - y0) / d];
  const [ax, ay] = [x0 + ux * r0, y0 + uy * r0];
  const [bx, by] = [x1 - ux * r1, y1 - uy * r1];
  const l = Math.max(0, d - r0 - r1);
  const [nx, ny] = [-uy * l * bend, ux * l * bend];
  return `M${f(ax)} ${f(ay)}C${f(ax + ux * l * 0.4 + nx)} ${f(ay + uy * l * 0.4 + ny)} ${f(ax + ux * l * 0.6 + nx)} ${f(ay + uy * l * 0.6 + ny)} ${f(bx)} ${f(by)}`;
};
export const Stem = memo(function Stem({ source, target, sourceX, sourceY, targetX, targetY, style, data }: EdgeProps) {
  const mark = useStore((s) => markOf(s, target));
  return <path className={`stem ${mark} ${(data?.tone as string) ?? ""}`} d={arm(sourceX, sourceY, geoOf(source)?.r ?? 0, targetX, targetY, geoOf(target)?.r ?? 0, (data?.bend as number) ?? 0)} style={style} />;
});

/** The nerve from the team to a map: one thread a round, tied together on the way. */
export const Nerve = memo(function Nerve({ source, target, sourceX, sourceY, targetX, targetY, style, data }: EdgeProps) {
  const over = useStore((s) => s.hover === target);
  const mark = useStore((s) => markOf(s, target));
  const [r0, r1] = [geoOf(source)?.r ?? 0, geoOf(target)?.r ?? 0];
  const n = Math.min(44, data!.n as number);
  const d = Math.hypot(targetX - sourceX, targetY - sourceY) || 1;
  const [ux, uy] = [(targetX - sourceX) / d, (targetY - sourceY) / d];
  const [w0, w1] = [Math.min(r0 * 0.55, 4 + n * 0.6), Math.min(r1 * 0.72, 5 + n * 0.95)];
  let p = "";
  for (let i = 0; i < n; i++) {
    const o = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    const pt = (along: number, side: number) => `${f(sourceX + ux * along - uy * side)} ${f(sourceY + uy * along + ux * side)}`;
    const a = Math.sqrt(Math.max(0, r0 * r0 - (o * w0) ** 2));
    const b = d - Math.sqrt(Math.max(0, r1 * r1 - (o * w1) ** 2));
    const l = b - a;
    p += `M${pt(a, o * w0)}C${pt(a + l * 0.45, o * w0 * 0.12)} ${pt(a + l * 0.5, o * w1 * 0.1)} ${pt(b, o * w1)}`;
  }
  return <path className={`nerve ${over ? "over" : ""} ${mark}`} d={p} style={style} />;
});

/**
 * Threads from the map to a node beside it: each starts at the spot where the Operator opened that round, runs to the
 * rim of the map, and is tied to the others there.
 */
export const Threads = memo(function Threads({ source, target, targetX, targetY, style, data }: EdgeProps) {
  const { map, rounds, ids, dots, quiet } = data as { map: string; rounds: TreeRound[]; ids: string[]; dots: boolean; quiet?: boolean };
  const hot = useStore((s) => s.hot);
  const over = useStore((s) => s.hover !== null && (s.hover === target || s.hover.startsWith(`${target}/`)));
  const other = useStore((s) => s.hover !== null && s.hover !== target && s.hover.split("/").length === target.split("/").length && !s.hover.startsWith(`${target}/`));
  const m = geoOf(source);
  const t = geoOf(target);
  if (!m || !t) return null;
  const d = Math.hypot(targetX - m.x, targetY - m.y) || 1;
  const [ux, uy] = [(targetX - m.x) / d, (targetY - m.y) / d];
  const [hx, hy] = [m.x + ux * m.r * 0.97, m.y + uy * m.r * 0.97];
  const px = Math.max(1, m.r / 230);
  const one = (r: TreeRound) => {
    const [x, y] = spotAt(map, m, r.open!.u, r.open!.v);
    return { x, y, d: `M${f(x)} ${f(y)}C${f(x + (hx - x) * 0.62 - ux * m.r * 0.06)} ${f(y + (hy - y) * 0.62 - uy * m.r * 0.06)} ${f(hx - ux * m.r * 0.1)} ${f(hy - uy * m.r * 0.1)} ${f(hx + (targetX - hx) * 0.35)} ${f(hy + (targetY - hy) * 0.35)}L${f(targetX - ux * t.r)} ${f(targetY - uy * t.r)}` };
  };
  const list = rounds.map((r, i) => ({ r, id: ids[i], ...(r.open ? one(r) : { x: 0, y: 0, d: "" }) })).filter((x) => x.d);
  const spots = (l: typeof list, q: number) => l.map((b) => `M${f(b.x - q)} ${f(b.y)}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0`).join("");
  const lit = hot ? list.filter((x) => hot.right.has(x.id)) : list;
  const against = hot ? list.filter((x) => hot.wrong.has(x.id)) : [];
  const s = 3.4 * px;
  return (
    <g className={`threads ${over ? "over" : ""} ${other || quiet ? "quiet" : ""}`} style={style}>
      {hot && (
        <g className="rest">
          <path className="lines" d={list.map((x) => x.d).join("")} />
          {dots && <path className="won" d={spots(list, s)} />}
        </g>
      )}
      {against.length > 0 && (
        <g opacity={0.34}>
          <path className="lines" d={against.map((x) => x.d).join("")} />
          {dots && <path className="won" d={spots(against.filter((x) => x.r.won), s)} />}
          {dots && <path className="lost" d={spots(against.filter((x) => !x.r.won), s)} />}
        </g>
      )}
      <path className="lines" d={lit.map((x) => x.d).join("")} />
      {dots && <path className="won" d={spots(lit.filter((x) => x.r.won), s)} />}
      {dots && <path className="lost" d={spots(lit.filter((x) => !x.r.won), s)} />}
    </g>
  );
});
