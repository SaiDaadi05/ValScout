"use client";

import { useMemo, type ReactNode } from "react";
import type { Round } from "@/lib/playcall/model";
import { noRead, type Read, type ReadData } from "@/lib/playcall/reads";
import { noDot } from "@/lib/playcall/math";
import { Field, Moves, type Box } from "./field";
import { usePlaycall, useRounds } from "./PlaycallContext";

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

export const quote = (say: string) => `“${noDot(say)}”`;
