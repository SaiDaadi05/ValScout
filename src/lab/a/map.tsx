"use client";

/** What design A draws on its map: site letters, places, people and the ways they go. */
import { useId, useMemo } from "react";
import { Arrow, Spike, useScale, type FieldProps } from "@/components/playcall/field";
import { later } from "@/components/playcall/ReadMap";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { DEEP, INK, OPP } from "@/components/playcall/colors";
import { smooth } from "@/lib/playcall/heat";
import { along, clock, type Point } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { MapText, Person, cx, nameSpots, press, useRem } from "../kit";

export interface SiteText {
  /** under the letter */
  sub?: string;
  /** a second, quieter line */
  more?: string;
}
/** The site letters. Lit: the one the page is talking about. */
export function SiteMarks({ text = {}, lit, onPick }: { text?: Record<string, SiteText>; lit?: string | null; onPick?: (z: string) => void }) {
  const { M } = usePlaycall();
  const rem = useRem();
  const s = useScale();
  const big = (1.75 * rem) / s;
  const small = (0.875 * rem) / s;
  return M.map.sites.map((q) => {
    const on = lit === q.name;
    const x = text[q.name];
    return (
      <g
        key={q.name}
        transform={`translate(${q.u * 1000} ${q.v * 1000})`}
        className={cx("a-site", onPick && "can", on && "on")}
        {...press(onPick && (() => onPick(q.name)), `Site ${q.name}`)}
      >
        {onPick && <rect x={-big * 1.6} y={-big * 1.3} width={big * 3.2} height={big * 2.8} fill="transparent" pointerEvents="all" />}
        <text
          textAnchor="middle"
          dy=".2em"
          fontSize={big}
          fontWeight="800"
          fill={on ? OPP : "#fff"}
          stroke={DEEP}
          strokeWidth={big * (on ? 0.28 : 0.2)}
          paintOrder="stroke"
        >
          {q.name}
        </text>
        {x?.sub && (
          <text
            textAnchor="middle"
            y={big * 0.2 + small * 1.25}
            fontSize={small}
            fontWeight="650"
            fill={on ? "#FFC2CC" : "#C7D3E6"}
            stroke={DEEP}
            strokeWidth={small * 0.3}
            paintOrder="stroke"
          >
            {x.sub}
          </text>
        )}
        {x?.more && (
          <text
            textAnchor="middle"
            y={big * 0.2 + small * 2.5}
            fontSize={small * 0.95}
            fill="#A9B8CF"
            stroke={DEEP}
            strokeWidth={small * 0.3}
            paintOrder="stroke"
          >
            {x.more}
          </text>
        )}
      </g>
    );
  });
}

type At = (r: Round) => number;
/** The callouts these rounds stand in at a moment. The brighter, the more of them. A place that holds next to nobody stays dark. */
export function useAreas(rs: Round[], at: At, names?: string[]): FieldProps["fill"] {
  const { H, M } = usePlaycall();
  return useMemo(() => {
    const n = new Map<number, number>();
    const spots = H.points(rs, at, { names });
    for (const p of spots) {
      const c = M.floor.calloutAt(p.u, p.v);
      if (c >= 0) n.set(c, (n.get(c) ?? 0) + 1);
    }
    const most = Math.max(...n.values());
    return Object.fromEntries([...n].filter(([, k]) => k / spots.length >= 0.06).map(([c, k]) => [c, { color: OPP, opacity: 0.1 + 0.42 * (k / most) }]));
  }, [H, M, rs, at, names]);
}
interface Going {
  rs: Round[];
  at: At;
  span?: number;
  cap?: number;
}
/** Room for a site letter and the line under it, in thousandths of the map. */
function useLetters() {
  const { M } = usePlaycall();
  const rem = useRem();
  const u = rem / useScale();
  return useMemo(() => M.map.sites.map((q) => ({ x: q.u * 1000, y: q.v * 1000 + 0.2 * u, w: 2.5 * u, h: 2.1 * u })), [M, u]);
}
/** The main ways these players go from a moment on. They start and end clear of the site letters. */
export function useWays({ rs, at, span = 20, cap = 3 }: Going) {
  const { V } = usePlaycall();
  const letters = useLetters();
  return useMemo(() => {
    const clear = (p: Point) => letters.every((q) => Math.abs(p[0] * 1000 - q.x) > q.w || Math.abs(p[1] * 1000 - q.y) > q.h);
    const cut = (line: Point[]) => {
      for (let i = 0; i < 14 && line.length > 1 && !clear(line[line.length - 1]); i++) line = trim(line, 0.012);
      return line;
    };
    return V.arrows(V.flow(rs, at, later(at, span)).steps, 0.32, cap)
      .map((x) => ({ ...x, line: cut(cut(x.line).reverse()).reverse() }))
      .filter((x) => x.line.length > 1 && clear(x.line[0]) && clear(x.line[x.line.length - 1]));
  }, [V, letters, rs, at, span, cap]);
}
export function Next(p: Going) {
  const rem = useRem();
  const s = useScale();
  const id = useId();
  const letters = useLetters();
  const ways = useWays(p);
  return (
    <>
      {/* a way that passes a site letter goes on behind it */}
      <mask id={id} maskUnits="userSpaceOnUse" x="-500" y="-500" width="2000" height="2000">
        <rect x="-500" y="-500" width="2000" height="2000" fill="#fff" />
        {letters.map((q) => (
          <circle key={q.x} cx={q.x} cy={q.y - (0.2 * rem) / s} r={(1.15 * rem) / s} fill="#000" />
        ))}
      </mask>
      <g mask={`url(#${id})`}>
        {ways.map((x, i) => (
          <Arrow
            key={i}
            d={smooth(x.line)}
            width={(0.18 + 0.18 * x.weight) * (rem / s)}
            color="#fff"
            tip={`About ${(x.net / Math.max(1, p.rs.length)).toFixed(1)} players a round go this way`}
          />
        ))}
      </g>
    </>
  );
}
/** The five where they usually stand at a moment. Faces that would cover each other, or a site letter, step aside. */
export function Team({ rs, at, selected, onPick }: { rs: Round[]; at: number | At; selected?: string | null; onPick?: (name: string) => void }) {
  const { V, M } = usePlaycall();
  const rem = useRem();
  const s = useScale();
  const letters = useLetters();
  const size = 1.25;
  const r = (size * 1.15 * rem) / s;
  const text = (0.875 * rem) / s;
  const { list, names } = useMemo(() => {
    const list = V.formation(rs, at, M.them.lineup, 0)
      .filter((f) => f.spots[0])
      .map((f) => ({ f, c: f.spots[0], x: f.spots[0].u * 1000, y: f.spots[0].v * 1000 }));
    const fixed = [...letters.map((q) => ({ ...q, w: q.w * 0.8, h: q.h * 0.85 }))];
    const part = (dx: number, dy: number, w: number, h: number): [number, number] => {
      const [ox, oy] = [w - Math.abs(dx), h - Math.abs(dy)];
      if (ox <= 0 || oy <= 0) return [0, 0];
      return ox < oy ? [Math.sign(dx || 1) * ox, 0] : [0, Math.sign(dy || 1) * oy];
    };
    for (let g = 0; g < 40; g++) {
      for (const a of list)
        for (const b of list) {
          if (a === b) continue;
          const [x, y] = part(b.x - a.x, b.y - a.y, r * 2.15, r * 2.1 + text * 1.1);
          a.x -= x / 4;
          a.y -= y / 4;
          b.x += x / 4;
          b.y += y / 4;
        }
      for (const a of list)
        for (const q of fixed) {
          const [x, y] = part(a.x - q.x, a.y - q.y, q.w + r, q.h + r);
          a.x += x;
          a.y += y;
        }
    }
    const boxes = fixed.map((q): [number, number, number, number] => [q.x - q.w, q.y - q.h, q.x + q.w, q.y + q.h]);
    const shown = list.map((q) => ({ name: q.f.name, x: q.x, y: q.y }));
    return { list, names: nameSpots(shown, r, text, boxes).filter((n) => !selected || n.name === selected) };
  }, [V, M, rs, at, letters, r, text, selected]);
  return (
    <>
      {list
        .filter((q) => !selected || q.f.name === selected)
        .map(({ f, c, x, y }) => (
          <g key={f.name} opacity={!selected && loose(c, f.n) ? 0.55 : 1}>
            <Person
              u={x / 1000}
              v={y / 1000}
              agent={M.agentNow(M.them, f.name)}
              name={f.name}
              size={size}
              selected={selected === f.name}
              onClick={onPick && (() => onPick(f.name))}
              tip={`${f.name}|${loose(c, f.n) ? "No usual spot. Most often here," : "Near this spot"} in ${c.n} of ${f.n} rounds${c.estimated > 0.5 ? ". Mostly estimated" : ""}`}
            />
          </g>
        ))}
      {names.map((n) => (
        <MapText key={n.name} u={n.x / 1000} v={n.y / 1000} anchor={n.anchor} size={0.875 * rem} color={INK}>
          {n.name}
        </MapText>
      ))}
    </>
  );
}
/** Under one round in five is no usual spot, and must not look like one. */
const loose = (c: { n: number }, n: number) => c.n / n < 0.2;
/** Where the spike goes down in these rounds. */
export const Plants = ({ rs }: { rs: Round[] }) =>
  rs.map((r) => r.puv && <Spike key={r.id} u={r.puv[0]} v={r.puv[1]} size={0.7} tip={`Spike down at ${r.site}|${clock(r.pt ?? 0)}`} />);
export { Spots } from "../kit";
/** Cuts a length off the end of a line. */
function trim(line: Point[], by: number): Point[] {
  const long = line.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - line[i][0], q[1] - line[i][1]), 0);
  if (long <= by * 2) return line;
  const end = along(line, 1 - by / long);
  let gone = 0;
  const out: Point[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    gone += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (gone >= long - by) break;
    out.push(line[i]);
  }
  // a last step too short to see would still turn the arrowhead
  while (out.length > 1 && Math.hypot(end[0] - out[out.length - 1][0], end[1] - out[out.length - 1][1]) < 0.02) out.pop();
  return [...out, end];
}
