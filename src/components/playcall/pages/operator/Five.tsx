"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { Shape } from "@/lib/operator/structure";
import type { Condition } from "@/lib/operator/utility";
import { clock, pct, plural } from "@/lib/playcall/math";
import { inZone } from "@/lib/playcall/names";
import { GRAY } from "../../colors";
import { Field, Formation, usualSpots } from "../../field";
import { cx, Fit, Slider } from "../../kit";
import { useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { useConditions } from "./Compare";
import { useOpenings } from "./FindingMap";
import { Count, LevelMark, Quiet, Spots, useProof } from "./parts";

/** Where the whole team stands, one map per part of the map the Operator opens on, all at the same scale. */
export function FivePart() {
  const { O, B } = useOperator();
  const proof = useProof();
  const { zones } = useConditions();
  const [t, setT] = useState(15);
  const at = useDeferredValue(t);
  const groups = useMemo(() => {
    const list = zones.map(([z]) => ({ key: `at:${z}` as Condition, z: z as string | null, title: `Operator ${inZone(z)}`, os: O.U.group(B.rounds, `at:${z}`) }));
    const none = O.U.group(B.rounds, "none").filter((o) => o.r.b === 3);
    return [...list, ...(none.length >= 3 ? [{ key: "none" as Condition, z: null, title: "No Operator, full buys", os: none }] : [])];
  }, [O, B, zones]);
  const [chosen, setChosen] = useState<Condition | null>(null);
  const cur = groups.find((g) => g.key === chosen) ?? groups[0];
  const rest = useMemo(() => {
    if (!cur) return [];
    const ids = new Set(cur.os.map((o) => o.id));
    // against the same team with its Operator elsewhere, or with one at all
    return groups.filter((g) => g !== cur && (cur.z === null || g.z !== null)).flatMap((g) => g.os.filter((o) => !ids.has(o.id)));
  }, [cur, groups]);
  const unique = useMemo(() => [...new Map(rest.map((o) => [o.id, o])).values()], [rest]);
  const shapes = useMemo(() => (cur ? O.S.compare(cur.os, unique, at).filter((s) => s.c.level !== "thin") : []), [O, cur, unique, at]);
  const support = useMemo(() => (cur?.z ? O.S.support(cur.os, at) : null), [O, cur, at]);
  if (!cur) return <Quiet title="No Operator spot can be read here">The feed has no close record of where it opened.</Quiet>;
  const see = (s: Shape) => {
    const [z, kind] = s.key.split(".");
    const f = (n: number) => (kind === "none" ? n === 0 : kind === "one" ? n <= 1 : kind === "two" ? n >= 2 : n >= 3);
    const read = cur.os.filter((o) => O.S.readable(o, at));
    const hit = read.filter((o) => f(O.S.around(o, at, z)));
    proof(`${s.text} at ${clock(at)}, ${cur.title.replace(/^./, (x) => x.toLowerCase())}`, hit, read.filter((o) => !hit.includes(o)), { base: pct(s.c.b.k, s.c.b.n), t: () => at });
  };
  return (
    <div className="op-five">
      <div className={cx("op-multiples", groups.length > 4 ? "six" : groups.length > 2 ? "four" : "two")}>
        {groups.map((g) => (
          <Card key={g.key} title={g.title} os={g.os} z={g.z} t={at} on={g === cur} pick={() => setChosen(g.key)} />
        ))}
      </div>
      <div className="op-inspect">
        <div>
          <h2>{cur.title}</h2>
          <p className="small">
            {plural(cur.os.length, "round")}, against {unique.length} {cur.z === null ? "with one" : "with it elsewhere"}
          </p>
        </div>
        <div className="op-clock-row">
          <Slider value={t} on={setT} max={60} step={2.5} />
          <span className="mono">{clock(t)}</span>
        </div>
        <div className="op-shapes">
          {shapes.slice(0, 5).map((s) => (
            <button key={s.key} onClick={() => see(s)}>
              <Count k={s.c.a.k} n={s.c.a.n} />
              <span>
                <b>{s.text}</b>
                <em>
                  otherwise {s.c.b.k} of {s.c.b.n}
                </em>
              </span>
              <LevelMark level={s.c.level} word={false} size={13} />
            </button>
          ))}
          {!shapes.length && <p className="small">Nothing about where the others stand at {clock(at)} differs enough from the other rounds.</p>}
        </div>
        {support && support.of >= 5 && (
          <dl className="op-rows">
            <div>
              <dt>Closest</dt>
              <dd>
                {support.who.slice(0, 2).map(([n, k]) => `${n} ${k}`).join(", ") || "nobody"} of {support.of}
              </dd>
            </div>
            <div>
              <dt>Can trade</dt>
              <dd>
                a teammate within 12 m in {support.trade.length} of {support.of}
              </dd>
            </div>
            <div>
              <dt>Alone</dt>
              <dd>
                nobody within 20 m in {support.alone.length} of {support.of}
              </dd>
            </div>
          </dl>
        )}
        <p className="small">Only rounds in which all five have a record close to that second.</p>
      </div>
    </div>
  );
}

/** A teammate is drawn where they stand in at least this share of the rounds. */
const LEAST = 0.25;

function Card({ title, os, z, t, on, pick }: { title: string; os: ReturnType<typeof useOperator>["B"]["op"]; z: string | null; t: number; on: boolean; pick: () => void }) {
  const { M, V, frames, side } = usePlaycall();
  const { O } = useOperator();
  const marks = useOpenings(os);
  const here = useMemo(() => marks.filter((m) => !z || O.H.zone(m) === z), [O, marks, z]);
  const groups = useMemo(() => O.P.groups(here), [O, here]);
  const rs = useMemo(() => os.map((o) => o.r), [os]);
  const main = O.H.players(os)[0]?.[0];
  const names = useMemo(() => M.them.roster.filter((n) => n !== main || !z), [M, main, z]);
  const heat = useMemo(
    () => ({
      points: os.flatMap((o) =>
        [0, 1, 2, 3, 4].flatMap((j) => {
          const p = z && o.start.some((c) => c.j === j) ? null : M.at(o.r, j, t);
          return p && p.q <= 1 ? [p] : [];
        }),
      ),
      sigma: 2.2,
      color: GRAY,
      opacity: 0.55,
    }),
    [M, os, t, z],
  );
  // the portraits sit inside a button, so only the pointer reaches their tips. The keyboard gets the same counts from the card
  const told = useMemo(() => {
    const list = usualSpots(V, rs, t, names, { min: LEAST, second: false });
    if (!list.length) return undefined;
    return [`Usual spots at ${clock(t)}`, "Rounds within 9 m of the spot", ...list.map(({ f, c }) => `${f.name}: ${c.n} of ${f.n}${c.estimated > 0.5 ? ", mostly estimated" : ""}`)].join("|");
  }, [V, rs, t, names]);
  return (
    <div className={cx("op-card", on && "on")} onClick={pick} role="button" tabIndex={0} aria-pressed={on} data-focus-tip={told} onKeyDown={(e) => e.key === "Enter" && pick()}>
      <h3>
        {title} <em>{os.length}</em>
      </h3>
      <Fit>
        {(w, h) => (
          <Field w={w} h={h} box={side === "def" ? frames.back : frames.close} heat={heat}>
            <Formation rs={rs} t={t} names={names} r={22} color={GRAY} second={false} min={LEAST} labels={false} />
            {z && <Spots groups={groups.slice(0, 2)} total={os.length} />}
          </Field>
        )}
      </Fit>
    </div>
  );
}
