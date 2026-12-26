"use client";

import { useMemo } from "react";
import type { Finding } from "@/lib/operator/findings";
import type { OpRound } from "@/lib/operator/ownership";
import type { Group } from "@/lib/operator/positions";
import { smooth } from "@/lib/playcall/heat";
import { clock, plural } from "@/lib/playcall/math";
import { abilityName, inZone } from "@/lib/playcall/names";
import { OPP } from "../../colors";
import { Arrow, Dot, Field, MapText, useScale, type Box } from "../../field";
import { useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Marks, SpotNames, Spots, Throws, useZoneFill } from "./parts";

/** Where the carriers of these rounds open, one mark a round. */
export function useOpenings(os: OpRound[]) {
  const { O } = useOperator();
  return useMemo(() => os.flatMap((o) => (o.lead ? (O.P.opening(o, o.lead) ?? []) : [])), [O, os]);
}

/** What the map says about a finding, in a line below it. */
export function captionOf(f: Finding | null, n: number, clocked: string): string {
  if (!f) return `Where the Operator opens, ${plural(n, "round")}. The spot it stays at longest between 1:35 and 1:20`;
  const s = f.show;
  if (s.k === "tell") return s.tell.cue.casts ? `The throws, and where the Operator was in the same rounds. Filled: ${s.tell.target.short}` : `Where the Operator was in these rounds. Filled: ${s.tell.target.short}`;
  if (s.k === "casts") return `${abilityName(s.row.a)} up to 1:20 with the Operator ${inZone(s.z)}, and where the Operator opened`;
  if (s.k === "move") return "From the first contact to 10 seconds later. Dashed where the feed has gaps";
  if (s.k === "setup") return "The Operator in every round of this set-up, filled when they won, and what is thrown near it";
  if (s.k === "counter") return "Where the Operator opened in these rounds. Filled: they won";
  if (s.k === "money") return `Where the Operator opens, ${plural(n, "round")}${clocked}`;
  return `Where the Operator opens, ${plural(n, "round")}`;
}

/** The map of the Overview and the player brief: the opening spots, or what one finding is about. */
export function FindingMap({
  f,
  os,
  w,
  h,
  box,
  onSpot,
  selected,
  small,
}: {
  f: Finding | null;
  os: OpRound[];
  w: number;
  h: number;
  box?: Box;
  onSpot?: (g: Group) => void;
  selected?: Group | null;
  /** a thumbnail: only where the Operator opened */
  small?: boolean;
}) {
  const { O } = useOperator();
  const { M, frames } = usePlaycall();
  const fill = useZoneFill();
  const s = f?.show;
  const rounds = useMemo(() => {
    if (!f || !s || s.k === "open" || s.k === "money" || !f.right.length) return os;
    // a set-up or a threat is drawn from the rounds that have it
    return s.k === "setup" || s.k === "counter" ? f.right : [...f.right, ...f.wrong];
  }, [f, s, os]);
  const marks = useOpenings(rounds);
  const groups = useMemo(() => O.P.groups(marks), [O, marks]);
  const heat = useMemo(() => ({ points: marks, sigma: 2.4, opacity: 0.85 }), [marks]);
  const plain = !s || s.k === "open" || s.k === "money" || s.k === "none";
  const lit = s?.k === "tell" ? fill(s.tell.target.z) : s?.k === "casts" ? fill(s.z) : undefined;
  const right = useMemo(() => new Set(f?.right.map((o) => o.id)), [f]);
  const casts = useMemo(() => {
    if (s?.k === "casts") return s.row.castsA;
    if (s?.k === "setup") return s.setup.rounds.flatMap((o) => O.W.throws(o, 25).filter((x) => x.relation === "support" || x.relation === "near").map((x) => x.q));
    if (s?.k === "tell") return [...f!.right, ...f!.wrong].flatMap((o) => s.tell.cue.casts?.(o) ?? []);
    return [];
  }, [s, f, O]);
  if (small) return <Field w={w} h={h} box={frames.near} heat={{ points: marks, sigma: 2.8 }} fill={lit} />;
  return (
    <Field w={w} h={h} box={box ?? frames.full} heat={plain ? heat : null} fill={lit}>
      {plain && <Spots groups={groups} total={marks.length} on={onSpot} selected={selected} />}
      {plain && <SpotNames groups={groups} />}
      {!plain && s?.k !== "move" && <Marks marks={marks.map((m) => ({ ...m, good: s?.k === "counter" || s?.k === "setup" ? !!m.o.r.w : right.has(m.o.id) || s?.k === "casts" }))} />}
      <Throws casts={casts} />
      {s?.k === "tell" && !casts.length && <CuePlace z={s.tell.cue.z} text={s.tell.cue.watch} />}
      {s?.k === "move" && <Ways f={f!} />}
      {s?.k === "tell" && s.tell.target.z && <MapText u={M.zoneCenter(s.tell.target.z)[0]} v={M.zoneCenter(s.tell.target.z)[1] - 0.075} size={15} color="#fff">{`${f!.k} of ${f!.n}`}</MapText>}
    </Field>
  );
}

function CuePlace({ z, text }: { z: string | null; text: string }) {
  const { M } = usePlaycall();
  if (!z) return null;
  const [u, v] = M.zoneCenter(z);
  return (
    <MapText u={u} v={v + 0.08} size={13} color="#EAF0F9">
      {text}
    </MapText>
  );
}

function Ways({ f }: { f: Finding }) {
  const { O } = useOperator();
  const s = useScale();
  if (f.show.k !== "move") return null;
  const x = f.show.outcome;
  const line = O.V.drawn(x);
  return (
    <>
      {x.list.map((q, i) =>
        q.way.map((w, k) => (
          <path
            key={`${i}.${k}`}
            d={`M${w.line.map((p) => `${(p[0] * 1000).toFixed(1)} ${(p[1] * 1000).toFixed(1)}`).join("L")}`}
            fill="none"
            stroke={OPP}
            strokeWidth={2.4 / s}
            opacity=".5"
            strokeDasharray={w.filled ? `${3 / s} ${5 / s}` : undefined}
          />
        )),
      )}
      {x.list.map((q, i) => (
        <Dot key={i} p={q.from} r={5 / s} tip={`First contact at ${clock(q.t, q.o.r.pt)}`} />
      ))}
      {line && <Arrow d={smooth(line)} width={6 / s} color="#fff" />}
    </>
  );
}
