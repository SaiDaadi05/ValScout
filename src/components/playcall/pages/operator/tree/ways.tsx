import { memo } from "react";
import type { TreeRound } from "@/lib/operator/tree/types";
import { jumps, spot, track } from "./art";
import { BG, INK, OPP, OUR } from "./colors";
import { spotIn } from "./live";
import { glow, useStore } from "./store";

/** The way of the Operator in one round, solid where the feed has a record close by, dotted where it is worked out. */
function wayOf(map: string, r: TreeRound, from: number, to: number) {
  let solid = "";
  let guess = "";
  const end = Math.min(to, r.lost ?? Infinity, r.dur);
  const at = (t: number) => {
    const q = spot(r, r.j, t);
    return q ? spotIn(map, q[0], q[1]) : null;
  };
  const s = track(r)[r.j];
  const first = r.P[r.j][0];
  let prev = at(from);
  for (let t = from; t < end; t++) {
    const next = at(Math.min(t + 1, end));
    if (!prev || !next) break;
    if (t >= first && jumps(s, t - first)) {
      prev = next;
      continue;
    }
    const d = `M${prev[0].toFixed(2)} ${prev[1].toFixed(2)}L${next[0].toFixed(2)} ${next[1].toFixed(2)}`;
    if (r.gaps.some(([a, b]) => t >= a && t <= b)) guess += d;
    else solid += d;
    prev = next;
  }
  return { solid, guess };
}

/** From the opening spot on: where the Operator went, where it met somebody, and where it was lost. */
export const Ways = memo(function Ways({ map, rounds, R }: { map: string; rounds: TreeRound[]; R: number }) {
  const lit = useStore((s) => s.hot);
  const hover = useStore((s) => s.hover);
  const k = 100 / R;
  const tail = (id: string) => id.slice(id.lastIndexOf("/") + 1);
  const only = hover && hover.split("/").length === 5 ? +tail(hover) : null;
  const own = lit ? { key: lit.key, right: new Set([...lit.right].map(tail)), wrong: new Set([...lit.wrong].map(tail)) } : null;
  return (
    <g className="ways" pointerEvents="none">
      {rounds.map((r) => {
        if (!r.open) return null;
        const w = wayOf(map, r, Math.round(r.open.t), r.contact ? r.contact.t + 10 : r.open.t + 25);
        const o = only !== null ? (only === r.i ? 1 : 0.08) : own ? glow(own, String(r.i)) * 0.8 : 0.42;
        const [x, y] = spotIn(map, r.open.u, r.open.v);
        const c = r.contact ? spotIn(map, r.contact.u, r.contact.v) : null;
        const to = r.contact?.to ? spotIn(map, ...r.contact.to) : null;
        return (
          <g key={r.i} opacity={o} style={{ transition: "opacity .2s" }}>
            <path d={w.solid} fill="none" stroke={OPP} strokeWidth={(only === r.i ? 2.2 : 1.4) * k} strokeLinecap="round" />
            <path d={w.guess} fill="none" stroke={OPP} strokeWidth={(only === r.i ? 2.2 : 1.5) * k} strokeLinecap="round" strokeDasharray={`${0.6 * k} ${3.4 * k}`} />
            {only === r.i && c && to && <path d={`M${c[0]} ${c[1]}L${to[0]} ${to[1]}`} stroke={r.contact!.first ? INK : OUR} strokeWidth={1.4 * k} strokeDasharray={`${4 * k} ${3 * k}`} />}
            {only === r.i && c && <circle cx={c[0]} cy={c[1]} r={3.6 * k} fill={r.contact!.first ? "#fff" : OUR} stroke={BG} strokeWidth={1.4 * k} />}
            <circle cx={x} cy={y} r={3.8 * k} fill={r.won ? OPP : BG} stroke={OPP} strokeWidth={1.5 * k} />
          </g>
        );
      })}
    </g>
  );
});
