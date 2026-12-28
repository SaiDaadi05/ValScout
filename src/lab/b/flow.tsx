"use client";

import { useMemo, useState } from "react";
import { sum } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { cx, useRem } from "../kit";
import type { Finish, Start } from "../facts";
import { asButton } from "./layers";

export interface FlowPick {
  /** start, or null for every start */
  s: string | null;
  /** finish, or null for every finish */
  z: string | null;
}
interface Node {
  key: string;
  name: string;
  n: number;
  y: number;
  h: number;
  /** where its words go, moved when neighbors are too thin to hold them */
  label: number;
}

/** Labels keep at least one line between them, in order. */
function spread(nodes: Node[], line: number, bottom: number) {
  let last = -Infinity;
  for (const q of nodes) last = q.label = Math.max(q.label, last + line);
  let next = bottom + line / 2;
  for (const q of [...nodes].reverse()) next = q.label = Math.min(q.label, next - line);
}

/** Every round as part of a ribbon: from where it started, on the left, to where it finished, on the right. */
export function Flow({
  starts,
  finishes,
  top,
  w,
  h,
  pick,
  onPick,
}: {
  starts: Start[];
  finishes: Finish[];
  top: string;
  w: number;
  h: number;
  pick: FlowPick | null;
  onPick: (p: FlowPick | null) => void;
}) {
  const rem = useRem();
  const [over, setOver] = useState<FlowPick | null>(null);
  // wide enough for the longest name and its count
  const longest = Math.max(...starts.map((s) => s.name.length));
  const side = Math.min(Math.max(15, 5 + 0.62 * longest) * rem, w * 0.28);
  const [x0, x1] = [side, w - side];
  const bar = 0.625 * rem;
  const { left, right, ribbons } = useMemo(() => {
    const L = starts.filter((s) => s.rs.length);
    const R = finishes.filter((f) => f.rs.length);
    const all = sum(R.map((f) => f.rs.length)) || 1;
    const space = 1.375 * rem;
    const k = (h - space * (Math.max(L.length, R.length) - 1)) / all;
    const stack = (list: { key: string; name: string; rs: Round[] }[]) => {
      const used = all * k + space * (list.length - 1);
      let y = (h - used) / 2;
      return list.map((q): Node => {
        const size = q.rs.length * k;
        const node = { key: q.key, name: q.name, n: q.rs.length, y, h: size, label: y + size / 2 };
        y += size + space;
        return node;
      });
    };
    const left = stack(L);
    const right = stack(R.map((f) => ({ ...f, key: f.z })));
    spread(left, 1.9 * rem, h);
    spread(right, 1.9 * rem, h);
    const from = new Map(left.map((q) => [q.key, q.y]));
    const to = new Map(right.map((q) => [q.key, q.y]));
    const ribbons = L.flatMap((s) =>
      R.flatMap((f) => {
        const n = s.rs.filter((r) => (f.z === "no" ? !r.site : r.site === f.z)).length;
        if (!n) return [];
        const [a, b] = [from.get(s.key)!, to.get(f.z)!];
        from.set(s.key, a + n * k);
        to.set(f.z, b + n * k);
        return [{ s: s.key, z: f.z, from: s.name, to: f.name, n, a, b, h: n * k }];
      }),
    );
    return { left, right, ribbons };
  }, [starts, finishes, h, rem]);
  const lit = over ?? pick ?? { s: null, z: top };
  const isLit = (s: string | null, z: string | null) => (lit.s === null || s === lit.s) && (lit.z === null || z === lit.z);
  const same = (p: FlowPick) => pick?.s === p.s && pick?.z === p.z;
  const act = (p: FlowPick, label: string) => ({
    ...asButton(() => onPick(same(p) ? null : p), label),
    onPointerEnter: () => setOver(p),
    onPointerLeave: () => setOver(null),
  });
  const mid = (x0 + x1) / 2;
  const node = (q: Node, onLeft: boolean) => {
    const p: FlowPick = onLeft ? { s: q.key, z: null } : { s: null, z: q.key };
    const on = onLeft ? lit.s === q.key : lit.z === q.key;
    const x = onLeft ? x0 - bar : x1;
    return (
      <g key={q.key} className={cx("node", on && "on")} {...act(p, `${q.name}, ${q.n}`)}>
        <rect x={onLeft ? 0 : x1} y={Math.min(q.y, q.label - rem)} width={side} height={Math.max(q.h, 2 * rem)} fill="transparent" />
        <rect x={x} y={q.y} width={bar} height={Math.max(2, q.h)} className="stub" />
        <text x={onLeft ? x0 - bar - 0.875 * rem : x1 + bar + 0.875 * rem} y={q.label} dy=".34em" textAnchor={onLeft ? "end" : "start"}>
          {onLeft && <tspan className="n">{q.n}</tspan>}
          <tspan dx={onLeft ? 0.6 * rem : 0} className="name">
            {q.name}
          </tspan>
          {!onLeft && (
            <tspan dx={0.6 * rem} className="n">
              {q.n}
            </tspan>
          )}
        </text>
      </g>
    );
  };
  return (
    <svg className="b-flow" width={w} height={h}>
      {[...ribbons]
        .sort((a, b) => Number(isLit(a.s, a.z)) - Number(isLit(b.s, b.z)))
        .map((q) => {
          const on = isLit(q.s, q.z);
          const y = (q.a + q.b + q.h) / 2;
          return (
            <g key={`${q.s}${q.z}`} className={cx("ribbon", on && "on")} {...act({ s: q.s, z: q.z }, `${q.from} to ${q.to}, ${q.n}`)}>
              <path d={`M${x0} ${q.a}C${mid} ${q.a} ${mid} ${q.b} ${x1} ${q.b}v${q.h}C${mid} ${q.b + q.h} ${mid} ${q.a + q.h} ${x0} ${q.a + q.h}z`} />
              {on && q.h > 1.1 * rem && (
                <text x={mid} y={y} dy=".35em" textAnchor="middle">
                  {q.n}
                </text>
              )}
            </g>
          );
        })}
      {left.map((q) => node(q, true))}
      {right.map((q) => node(q, false))}
    </svg>
  );
}
