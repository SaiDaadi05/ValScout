"use client";

import { useMemo, type ReactNode } from "react";
import { LEVEL_NAME, LEVEL_TEXT, type Level } from "@/lib/operator/evidence";
import type { OpRound } from "@/lib/operator/ownership";
import type { Group, Mark } from "@/lib/operator/positions";
import { clock, day, pct, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { abilityName, agentName } from "@/lib/playcall/names";
import type { CastRow } from "@/lib/playcall/model";
import { DEEP, INK, OPP, RAIL, STEEL } from "../../colors";
import { Dot, MapText, Util, useScale } from "../../field";
import { cx } from "../../kit";
import { useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";

/** How far a number can be trusted, the same mark everywhere: full, half, dashed, crossed out. */
export function LevelMark({ level, word = true, size = 11 }: { level: Level; word?: boolean; size?: number }) {
  return (
    <span className={cx("verd", level === "strong" && "held")} data-tip={`${LEVEL_NAME[level]}|${LEVEL_TEXT[level]}`}>
      <svg width={size} height={size} viewBox="0 0 12 12" aria-label={LEVEL_NAME[level]}>
        <circle
          cx="6"
          cy="6"
          r="4.7"
          fill={level === "strong" ? "var(--ink)" : "none"}
          stroke={level === "thin" ? "var(--ink3)" : "var(--ink)"}
          strokeWidth="1.6"
          strokeDasharray={level === "emerging" ? "2 1.7" : undefined}
        />
        {level === "moderate" && <path d="M6 1.3a4.7 4.7 0 0 1 0 9.4z" fill="var(--ink)" />}
        {level === "thin" && <path d="M3 9L9 3" stroke="var(--ink3)" strokeWidth="1.6" />}
      </svg>
      {word && LEVEL_NAME[level]}
    </span>
  );
}

/** "21/35", with the first number carrying the weight. */
export const Count = ({ k, n, className }: { k: number; n: number; className?: string }) => (
  <span className={cx("op-count", className)} data-tip={`${k} of ${n}|${pct(k, n)}%`}>
    {k}
    <i>/{n}</i>
  </span>
);

/** Two shares on one rail: the bar is the one that matters, the line is what it is compared with. */
export function Share({ k, n, base, width = 150, color = OPP, h = 6 }: { k: number; n: number; base?: number | null; width?: number | string; color?: string; h?: number }) {
  return (
    <span className="op-share" style={{ width, height: h }} data-tip={`${k} of ${n} (${pct(k, n)}%)${base != null ? `|The line is ${Math.round(base * 100)}%` : ""}`}>
      <i style={{ width: `${pct(k, n)}%`, background: color }} />
      {base != null && <u style={{ left: `${Math.round(base * 100)}%` }} />}
    </span>
  );
}

/** Opens the rounds behind a number in the drawer every page uses. */
export function useProof() {
  const { open } = usePlaycall();
  const { O } = useOperator();
  return (title: string, right: OpRound[], wrong: OpRound[] = [], more: { sub?: string; base?: number; t?: (o: OpRound) => number | null } = {}) => {
    const fits = new Set(right.map((o) => o.id));
    const all = [...right, ...wrong.filter((o) => !fits.has(o.id))].sort((a, b) => a.r.i - b.r.i);
    open({
      title,
      sub: more.sub,
      rs: all.map((o) => o.r),
      hit: (r: Round) => fits.has(r.id),
      base: more.base,
      t: (r: Round) => {
        const o = O.H.byId.get(r.id)!;
        return more.t ? more.t(o) : (O.P.opening(o, o.lead ?? o.start[0] ?? NONE)?.t ?? 15);
      },
      about: (r: Round) => {
        const o = O.H.byId.get(r.id)!;
        const c = o.lead && O.P.openingCallout(o, o.lead);
        return !o.row ? "Not known" : !o.lead ? "No Operator" : c != null && c >= 0 ? O.H.place(c) : "Spot not read";
      },
    });
  };
}
const NONE = { j: -1, from: 0, to: 0, how: "unknown", by: null, end: "left", seen: false, got: null, lost: null, late: false } as const;

export const roundLine = (o: OpRound) => `${o.r.T.games[o.r.g].opp}, ${day(o.r.T.games[o.r.g].date)}, round ${o.r.rn}`;

/** A crosshair: the sign for the Operator everywhere in the app. */
export const Scope = ({ size = 14, color = INK }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="1.6" aria-hidden>
    <circle cx="8" cy="8" r="5" />
    <path d="M8 .8v4M8 11.2v4M.8 8h4M11.2 8h4" />
  </svg>
);

// ---- what goes on the map

/** Spots of the Operator, one circle per place, as big as it is common. */
export function Spots({
  groups,
  on,
  selected,
  color = OPP,
  total,
  max,
  quiet,
}: {
  groups: Group[];
  on?: (g: Group) => void;
  selected?: Group | null;
  color?: string;
  total: number;
  max?: number;
  quiet?: boolean;
}) {
  const { O } = useOperator();
  const s = useScale();
  const top = max ?? Math.max(1, ...groups.map((g) => g.marks.length));
  return groups.map((g) => {
    const n = O.P.roundsIn(g.marks);
    const r = (11 + 15 * Math.sqrt(n / top)) / Math.max(0.55, s);
    const off = selected && selected !== g;
    return (
      <g
        key={`${g.callout}.${g.u}`}
        transform={`translate(${g.u * 1000} ${g.v * 1000})`}
        onClick={on && (() => on(g))}
        style={on && { cursor: "pointer" }}
        opacity={off ? 0.45 : 1}
        data-tip={`${O.H.place(g.callout)}|${n} of ${total} rounds (${pct(n, total)}%)`}
      >
        <circle r={r + 4 / s} fill={DEEP} opacity=".55" />
        <circle r={r} fill={quiet ? DEEP : color} stroke={selected === g ? "#fff" : quiet ? color : "#070C15"} strokeWidth={(selected === g ? 3 : 2) / s} />
        <text textAnchor="middle" dy=".35em" fontSize={r * 0.95} fontWeight="760" fill={quiet ? color : "#1A0308"} className="still">
          {n}
        </text>
      </g>
    );
  });
}

/** Names of the most used places, each on the side of its circle with the most room. */
export function SpotNames({ groups, max, most = 5 }: { groups: Group[]; max?: number; most?: number }) {
  const { O } = useOperator();
  const s = useScale();
  const top = max ?? Math.max(1, ...groups.map((g) => g.marks.length));
  const size = 12.5 / s;
  const radius = (g: Group) => (13 + 15 * Math.sqrt(O.P.roundsIn(g.marks) / top)) / Math.max(0.55, s);
  type Rect = [number, number, number, number];
  const over = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const taken: Rect[] = groups.map((g) => [g.u * 1000 - radius(g), g.v * 1000 - radius(g), g.u * 1000 + radius(g), g.v * 1000 + radius(g)]);
  const named = new Set<string>();
  return groups.slice(0, most).map((g) => {
    const name = O.H.place(g.callout);
    if (named.has(name)) return null;
    named.add(name);
    const [x, y, r, w] = [g.u * 1000, g.v * 1000, radius(g), name.length * size * 0.56];
    const spots: [number, number, "start" | "middle" | "end", Rect][] = [
      [x, y + r + size * 1.05, "middle", [x - w / 2, y + r, x + w / 2, y + r + size * 1.3]],
      [x, y - r - size * 0.45, "middle", [x - w / 2, y - r - size * 1.4, x + w / 2, y - r]],
      [x + r + size * 0.4, y + size * 0.35, "start", [x + r, y - size * 0.7, x + r + w + size * 0.4, y + size * 0.7]],
      [x - r - size * 0.4, y + size * 0.35, "end", [x - r - w - size * 0.4, y - size * 0.7, x - r, y + size * 0.7]],
    ];
    const cost = (q: Rect) => taken.reduce((sum, t) => sum + over(q, t), 0);
    const best = spots.reduce((a, b) => (cost(b[3]) < cost(a[3]) - 1 ? b : a));
    taken.push(best[3]);
    return (
      <MapText key={g.callout} u={best[0] / 1000} v={best[1] / 1000} anchor={best[2]} color={INK}>
        {name}
      </MapText>
    );
  });
}

/** One dot per round. Filled when it went their way. */
export function Marks({ marks, on, color = OPP, lines, small, selected }: { marks: Mark[]; on?: (m: Mark) => void; color?: string; lines?: boolean; small?: boolean; selected?: string | null }) {
  const { O } = useOperator();
  const s = useScale();
  const r = (small ? 4.6 : 6.4) / Math.max(0.55, s);
  return (
    <>
      {lines &&
        marks.map(
          (m, i) =>
            m.to && (
              <line
                key={`l${i}`}
                x1={m.u * 1000}
                y1={m.v * 1000}
                x2={m.to[0] * 1000}
                y2={m.to[1] * 1000}
                stroke={m.good ? "#fff" : STEEL}
                strokeWidth={1.6 / s}
                strokeDasharray={m.good ? undefined : `${5 / s} ${4 / s}`}
                opacity={selected && selected !== m.o.id ? 0.15 : 0.55}
              />
            ),
        )}
      {marks.map((m, i) => (
        <Dot
          key={i}
          p={m}
          r={r}
          color={color}
          hollow={!m.good}
          opacity={selected && selected !== m.o.id ? 0.25 : 1}
          onClick={on && (() => on(m))}
          tip={`${O.H.name(m.o, m.c)} at ${clock(m.t, m.o.r.pt)}|${roundLine(m.o)}. ${m.o.r.T.name} ${m.o.r.w ? "won" : "lost"}`}
        />
      ))}
    </>
  );
}

/** Throws at the spot of the thrower. Throws close together become one icon with a number. */
export function Throws({ casts, color = OPP, opacity = 1, reach = 5, on }: { casts: CastRow[]; color?: string; opacity?: number; reach?: number; on?: (list: CastRow[]) => void }) {
  const { M } = usePlaycall();
  const s = useScale();
  const piles = useMemo(() => {
    let left = casts;
    const out: { a: string; u: number; v: number; list: CastRow[]; n: number }[] = [];
    while (left.length) {
      const p = left[0];
      const list = left.filter((q) => q.a === p.a && M.meters(p, q) <= reach);
      out.push({ a: p.a, u: list.reduce((x, q) => x + q.u, 0) / list.length, v: list.reduce((x, q) => x + q.v, 0) / list.length, list, n: new Set(list.map((q) => q.r.id)).size });
      const taken = new Set(list);
      left = left.filter((q) => !taken.has(q));
    }
    return out.sort((a, b) => a.n - b.n);
  }, [casts, M, reach]);
  const most = Math.max(1, ...piles.map((p) => p.n));
  return piles.map((p, i) => {
    const r = (9.5 + 6 * Math.sqrt(p.n / most)) / Math.max(0.55, s);
    return (
      <g key={i} onClick={on && (() => on(p.list))} style={on && { cursor: "pointer" }}>
        <Util u={p.u} v={p.v} ability={p.a} r={r} color={color} opacity={opacity * (0.5 + 0.5 * (p.n / most))} tip={`${abilityName(p.a)}|${p.list[0].player}, thrown from here in ${plural(p.n, "round")}`} />
        {p.n > 1 && (
          <g transform={`translate(${p.u * 1000 + r} ${p.v * 1000 - r})`}>
            <circle r={7.4 / s} fill={INK} stroke={DEEP} strokeWidth={1.5 / s} />
            <text textAnchor="middle" dy=".36em" fontSize={9.6 / s} fontWeight="760" fill={DEEP} className="still">
              {p.n}
            </text>
          </g>
        )}
      </g>
    );
  });
}

/** Callouts of one part of the map, to light it up. */
export function useZoneFill() {
  const { M } = usePlaycall();
  return (z: string | null | undefined, color = OPP, opacity = 0.16) =>
    z ? Object.fromEntries(M.map.reg.flatMap((q, i) => (q === z ? [[i, { color, opacity }] as const] : []))) : undefined;
}

export const Rail = ({ w = 1 }: { w?: number }) => <div style={{ height: w, background: RAIL }} />;
export const who = (name: string, agent: string) => `${name}, ${agentName(agent)}`;

/** Says that there is not enough to go on, in the words of the page. */
export const Quiet = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="op-quiet">
    <b>{title}</b>
    {children && <p>{children}</p>}
  </div>
);
