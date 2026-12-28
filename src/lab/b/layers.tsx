"use client";

/** Map layers the chapters share. */
import { useMemo, type ReactNode } from "react";
import type { Round } from "@/lib/playcall/model";
import { polyline } from "@/lib/playcall/heat";
import type { Point } from "@/lib/playcall/math";
import { Dot, Moves, RoundMap, useScale, type Box, type FieldProps } from "@/components/playcall/field";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { FEW, inOrder, type Group } from "../facts";
import { Field, Fit, MapText, OPP, OUR, Sites, press, useRem, useRoundText } from "../kit";
import { useShow } from "./frame";

/** Site letters on every map of the briefing, in rem. */
export const LETTER = 1.125;
const US = () => [5, 6, 7, 8, 9];
export const asButton = press;

export type Second = number | ((r: Round) => number);
const second = (t: Second) => (typeof t === "function" ? t : () => t);
/** A bit later, but never past the plant or the end. */
export const plus =
  (t: Second, d: number) =>
  (r: Round): number => {
    const s = second(t)(r);
    return Math.min(s + d, r.pt !== null && r.pt > s ? r.pt : r.dur, r.dur);
  };

/**
 * Where a group of rounds stands at a moment and where most go next. From a handful of rounds a heat map would look
 * like a habit, so there every player of every round is drawn on their own.
 */
export function StandMap({
  rs,
  at,
  span = 15,
  cap = 3,
  names,
  who,
  us,
  w,
  h,
  box,
  color = OPP,
  sigma = 2.6,
  bands,
  fill,
  children,
}: {
  rs: Round[];
  at: Second;
  /** seconds of movement to draw, 0 for none */
  span?: number;
  /** how many lines at most */
  cap?: number;
  names?: string[];
  who?: (r: Round) => number[];
  /** draw our own five as well, in our color */
  us?: boolean;
  w: number;
  h: number;
  box?: Box;
  color?: string;
  sigma?: number;
  /** two flat steps with an edge, for maps too small for a soft heat */
  bands?: boolean;
  /** callouts to lift out of the map */
  fill?: FieldProps["fill"];
  children?: ReactNode;
}) {
  const { H, frames } = usePlaycall();
  const few = rs.length < FEW;
  const heat = useMemo(() => {
    if (few) return null;
    const them = { points: H.points(rs, at, { names, who }), sigma, color, bands };
    return us ? [them, { points: H.points(rs, at, { who: US }), sigma, color: OUR }] : them;
  }, [H, rs, at, names, who, us, sigma, color, bands, few]);
  const to = useMemo(() => plus(at, span), [at, span]);
  const picked = useMemo(() => who ?? (names ? (r: Round) => [0, 1, 2, 3, 4].filter((j) => names.includes(r.pn[j])) : undefined), [who, names]);
  return (
    <Field w={w} h={h} box={box ?? frames.near} heat={heat} fill={fill} siteSize={0}>
      {few ? <Tracks rs={rs} at={at} to={to} who={picked} color={color} /> : span > 0 && <Moves rs={rs} from={at} to={to} who={picked} cap={cap} min={0.36} />}
      {children}
      <Sites size={LETTER} />
    </Field>
  );
}

function Tracks({ rs, at, to, who, color }: { rs: Round[]; at: Second; to: (r: Round) => number; who?: (r: Round) => number[]; color: string }) {
  const { M } = usePlaycall();
  const s = useScale();
  const rem = useRem();
  const r0 = (0.4 * rem) / s;
  return rs.map((r) =>
    (who ? who(r) : [0, 1, 2, 3, 4]).map((j) => {
      const from = second(at)(r);
      const p = M.at(r, j, from);
      if (!p) return null;
      const line: Point[] = [];
      for (let t = from; t <= to(r); t += 0.5) {
        const q = M.at(r, j, t);
        if (q) line.push([q.u * 1000, q.v * 1000]);
      }
      return (
        <g key={`${r.id}-${j}`} data-tip={`${r.pn[j]}|${r.T.games[r.g].opp}, round ${r.rn}`}>
          {line.length > 1 && (
            <path d={polyline(line)} fill="none" stroke="#fff" strokeWidth={r0 * 0.32} strokeLinejoin="round" strokeLinecap="round" opacity=".45" />
          )}
          <Dot p={p} r={r0} color={color} />
        </g>
      );
    }),
  );
}

/** A ring around the place to look at, with its name. */
export function Mark({ u, v, name, below }: { u: number; v: number; name?: string | null; below?: boolean }) {
  const s = useScale();
  const rem = useRem();
  const r = (1.35 * rem) / s;
  return (
    <>
      <circle cx={u * 1000} cy={v * 1000} r={r} fill="none" stroke="#0a1220" strokeWidth={(0.42 * rem) / s} opacity=".7" />
      <circle cx={u * 1000} cy={v * 1000} r={r} fill="none" stroke="#fff" strokeWidth={(0.16 * rem) / s} />
      {name && (
        <MapText u={u} v={v + ((below ? 2.5 : -1.75) * rem) / s / 1000} size={rem} color="#fff">
          {name}
        </MapText>
      )}
    </>
  );
}

/** A handful of rounds, one map each: what happened, not what they tend to do. */
export function RoundStrip({ g }: { g: Group }) {
  const show = useShow();
  const text = useRoundText();
  const { frames } = usePlaycall();
  const rem = useRem();
  const shown = inOrder({ rs: g.rs, hit: () => false }).slice(0, 4);
  return (
    <div className="b-strip">
      {shown.map((r) => {
        const x = text(r);
        return (
          <button key={r.id} onClick={() => show({ ...g, rs: [r, ...g.rs.filter((q) => q !== r)], hit: (q) => q === r, means: "the one you picked" })}>
            <h2>
              Round {r.rn} <span>{x.match}</span>
            </h2>
            <Fit>
              {(w, h) => {
                // faces only: four maps of ten names each would cover themselves
                const s = Math.min(w / frames.full[2], h / frames.full[3]);
                return <RoundMap r={r} t={Math.min(g.at(r), r.dur - 0.5)} w={w} h={h} names={false} size={(0.85 * rem) / s} trails={6} siteSize={1.15} />;
              }}
            </Fit>
            <p>{`${x.end}. ${x.won}`}</p>
          </button>
        );
      })}
    </div>
  );
}
