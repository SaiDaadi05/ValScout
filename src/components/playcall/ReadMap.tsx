"use client";

import { useMemo, type ReactNode } from "react";
import type { Round } from "@/lib/playcall/model";
import { noRead, type Read, type ReadData } from "@/lib/playcall/reads";
import type { Judgement } from "@/lib/playcall/cues";
import { day, noDot } from "@/lib/playcall/math";
import type { MapLeague } from "@/lib/playcall/types";
import { Field, Moves, type Box } from "./field";
import { ByMatch, evidenceOf, Range } from "./kit";
import { usePlaycall, useRounds } from "./PlaycallContext";
import { OPP, GRAY } from "./colors";

const FIVE = [0, 1, 2, 3, 4];
/** Their five: the attackers when they attack, otherwise their defenders. */
export const five = () => FIVE;

/** Twenty seconds on from a cue, or until the plant or the end. */
export const later =
  (at: (r: Round) => number, s = 20) =>
  (r: Round) =>
    Math.min(at(r) + s, r.pt && r.pt > at(r) ? r.pt : r.dur, r.dur);

/** The data of a read under the filters of the page. */
export function useReadData() {
  const { att, def } = useRounds();
  return (x: Read) => x.data(att, def);
}

/** The picture used for a read everywhere: where they stand when you see it, and where they go next. */
export function ReadMap({
  x,
  d,
  w,
  h,
  box,
  sigma = 2.4,
  children,
}: {
  x: Pick<Read, "side">;
  d: ReadData;
  w: number;
  h: number;
  box?: Box;
  sigma?: number;
  children?: ReactNode;
}) {
  const { H, frames } = usePlaycall();
  const who = x.side === "def" ? five : undefined;
  const heat = useMemo(() => ({ points: H.points(d.rs, d.at, { who }), sigma }), [H, d, sigma, who]);
  const moving = d.hits.length >= 4 && !noRead(d) ? d.hits : d.rs;
  const to = useMemo(() => later(d.at), [d]);
  return (
    <Field w={w} h={h} box={box ?? frames.near} heat={heat}>
      <Moves rs={moving} from={d.at} to={to} who={who} cap={3} min={0.3} />
      {children}
    </Field>
  );
}

/** The checks behind a read, the same list on every page. */
export function useChecks() {
  const { M } = usePlaycall();
  const since = M.them.since;
  return (
    x: Pick<Read, "side" | "id" | "z">,
    d: ReadData,
    league?: MapLeague | null,
  ): { label: string; k: number; n: number; base: number | null; color?: string }[] => {
    const j = d.judge;
    const att = x.side === "att";
    const cue = att ? league?.cues[x.id] : undefined;
    return [
      { label: "All rounds", k: j.k, n: j.n, base: j.base },
      ...(since ? [{ label: since.label, k: j.now[0], n: j.now[1], base: j.baseNow }] : []),
      ...(att && d.full ? [{ label: "Full buys", k: d.full[0], n: d.full[1], base: j.base }] : []),
      ...(d.firm ? [{ label: "Recorded spots", k: d.firm[0], n: d.firm[1], base: j.base }] : []),
      ...(cue && league
        ? [{ label: `Other ${league.teams} teams`, k: cue.by[x.z] ?? 0, n: cue.n, base: (league.all.by[x.z] ?? 0) / Math.max(1, league.all.n), color: GRAY }]
        : []),
      ...(!att && d.rest ? [{ label: "Otherwise", k: d.rest[0], n: d.rest[1], base: null, color: GRAY }] : []),
    ];
  };
}

export function Checks({
  x,
  d,
  league,
  width = 190,
  matchHeight = 30,
}: {
  x: Read;
  d: ReadData;
  league?: MapLeague | null;
  width?: number;
  matchHeight?: number;
}) {
  const { M, open } = usePlaycall();
  const checks = useChecks();
  const j = d.judge;
  return (
    <>
      {checks(x, d, league).map((c, i) => (
        <div key={c.label} className="check">
          <span>{c.label}</span>
          {c.n ? (
            <Range k={c.k} n={c.n} base={c.base} width={width} next={!i && x.side === "att" ? j.next : null} color={c.color ?? OPP} />
          ) : (
            <i className="faint">none</i>
          )}
          <b>
            {c.k}/{c.n}
          </b>
        </div>
      ))}
      <div className="check">
        <span>Match by match</span>
        <ByMatch
          judge={j}
          width={width}
          height={matchHeight}
          on={(g) =>
            open({ ...evidenceOf(x, d), rs: d.rs.filter((r) => r.g === g), title: `${x.name}, against ${M.them.games[g].opp}, ${day(M.them.games[g].date)}` })
          }
        />
        <b>{matchesOf(j, M.them.games.length)}</b>
      </div>
    </>
  );
}
/** In how many matches the cue came up at all. */
const matchesOf = (j: Judgement, all: number) => `${j.games.size}/${all}`;

export const quote = (say: string) => `“${noDot(say)}”`;
