"use client";

import { useMemo, useState } from "react";
import { MOVE_NAME, TRIGGERS, type Outcome, type Reaction, type Trigger } from "@/lib/operator/movement";
import type { OpRound } from "@/lib/operator/ownership";
import { smooth } from "@/lib/playcall/heat";
import { clock, count, median, pct, plural } from "@/lib/playcall/math";
import { inZone } from "@/lib/playcall/names";
import { DEEP, INK, OPP, STEEL } from "../../colors";
import { Arrow, Dot, Field, MapText, useScale } from "../../field";
import { cx, Fit, Row, Seg } from "../../kit";
import { setOf, useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Count, Quiet, roundLine, Share, useProof } from "./parts";

const SPANS = [
  [5, "5 s"],
  [10, "10 s"],
  [20, "20 s"],
  [30, "30 s"],
] as const;

/** Where the Operator goes after something happens to it. */
export function RotationsView() {
  const { O, B, show } = useOperator();
  const { M, frames } = usePlaycall();
  const proof = useProof();
  const [trigger, setTrigger] = useState<Trigger>("contact");
  const [span, setSpan] = useState(10);
  const [from, setFrom] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const counts = useMemo(() => new Map(TRIGGERS.map((t) => [t.key, O.V.reactions(B.op, t.key, { span: 10 }).length])), [O, B]);
  const all = useMemo(() => O.V.reactions(B.op, trigger, { span }), [O, B, trigger, span]);
  const zones = useMemo(() => count(all, (x) => M.map.reg[x.fromCallout]), [M, all]);
  // one map of ways only makes sense from one part of the map, so the most common one is picked
  const z = from === "all" ? "all" : from && zones.some(([k]) => k === from) ? from : (zones[0]?.[0] ?? "all");
  const list = useMemo(() => (z === "all" ? all : all.filter((x) => M.map.reg[x.fromCallout] === z)), [M, all, z]);
  const outcomes = useMemo(() => O.V.outcomes(list), [O, list]);
  const cur = outcomes.find((x) => x.key === chosen) ?? null;
  const about = TRIGGERS.find((t) => t.key === trigger)!;
  const roundsOf = (x: Outcome) => x.list.map((q) => q.o);
  const when = new Map(list.map((q) => [q.o.id, q.t]));
  const open = (x: Outcome) => proof(`${x.label}, ${span} s after ${about.label.toLowerCase()}`, roundsOf(x), list.map((q) => q.o).filter((o) => !x.list.some((q) => q.o === o)), { t: (o) => when.get(o.id) ?? null });
  const shown = cur ? cur.list : list;
  // an arrow for a way is a claim about a habit, so it takes three rounds. Otherwise the rounds speak for themselves
  const usual = outcomes.filter((x) => x.list.length >= 3);
  const arrows = z !== "all" && !cur && usual.some((x) => O.V.drawn(x));
  const filled = shown.flatMap((q) => q.way);
  const guess = filled.reduce((s, w) => s + (w.filled ? w.line.length : 0), 0) / Math.max(1, filled.reduce((s, w) => s + w.line.length, 0));
  return (
    <div className="op-rotations">
      <div className="op-side">
        <div className="op-list" role="radiogroup" aria-label="After what">
          <h3>After</h3>
          {TRIGGERS.filter((t) => (counts.get(t.key) ?? 0) > 0 || t.key === trigger).map((t) => (
            <button
              key={t.key}
              role="radio"
              aria-checked={trigger === t.key}
              className={cx(trigger === t.key && "on")}
              data-tip={`${t.label}|${t.about}`}
              onClick={() => {
                setTrigger(t.key);
                setChosen(null);
              }}
            >
              {t.label}
              <em>{counts.get(t.key)}</em>
            </button>
          ))}
        </div>
        <div>
          <h3>From</h3>
          <div className="op-words">
            {[...zones, ["all", all.length] as [string, number]].map(([k, n]) => (
              <button
                key={k}
                className={cx("toggle", z === k && "on")}
                aria-pressed={z === k}
                data-tip={plural(n, "round")}
                onClick={() => {
                  setFrom(k);
                  setChosen(null);
                }}
              >
                {k === "all" ? "Anywhere" : k}
              </button>
            ))}
          </div>
        </div>
        <div>
          <h3>Where it is after</h3>
          <Seg label="Seconds" value={span} on={setSpan} options={SPANS} />
        </div>
      </div>
      {list.length < 3 ? (
        <Quiet title="Too few rounds to say">
          {plural(list.length, "round")} with a close record of the Operator {about.label.toLowerCase() === "nothing, just time" ? "at 1:20" : "at that moment"}. Pick another moment on the left.
        </Quiet>
      ) : (
        <>
          <div className="op-map">
            <Fit>
              {(w, h) => (
                <Field w={w} h={h} box={frames.full}>
                  <Ways list={shown} faint={arrows} on={(q) => proof(roundLine(q.o), [q.o], [], { t: () => q.t })} />
                  {z !== "all" && <Branches outcomes={usual} arrows={arrows} n={list.length} cur={cur} pick={(k) => setChosen(chosen === k ? null : k)} />}
                </Field>
              )}
            </Fit>
            <p className="op-caption">
              {z === "all"
                ? "One line per round. Pick a part of the map on the left to see the usual ways from there."
                : cur
                  ? "Every round of this branch. Rings: where it was, dots: where it ended up."
                  : arrows
                    ? "White: the usual ways, as wide as they are common, along the walk of a real round."
                    : "One line per round. No way was taken three times or more, so none is called usual."}
              {guess > 0.15 && ` Dashed where the feed has no close record, ${Math.round(guess * 100)}% of the way.`}
            </p>
          </div>
          <div className="op-inspect">
            <div>
              <h2>
                {trigger === "clock" ? "From 1:20 on" : about.label}
                {z !== "all" && ` ${inZone(z)}`}
              </h2>
              <p className="small">
                {plural(list.length, "round")} with a close record, {span} seconds later
              </p>
            </div>
            <div className="op-branches">
              {outcomes.map((x) => (
                <button key={x.key} className={cx("op-branch", x === cur && "on")} aria-pressed={x === cur} onClick={() => setChosen(chosen === x.key ? null : x.key)}>
                  <Count k={x.list.length} n={list.length} />
                  <span>
                    <b>{x.label}</b>
                    <em>{timing(x)}</em>
                  </span>
                  <Share k={x.list.length} n={list.length} width={92} />
                </button>
              ))}
            </div>
            {cur ? (
              <>
                <div className="op-round-list">
                  {[...cur.list].reverse().map((q) => (
                    <button key={q.o.id} onClick={() => proof(roundLine(q.o), [q.o], [], { t: () => q.t })}>
                      <span>{roundLine(q.o)}</span>
                      <em>{clock(q.t, q.o.r.pt)}</em>
                      <em>{q.o.r.w ? "won" : "lost"}</em>
                    </button>
                  ))}
                </div>
                <Row gap={18}>
                  <button className="act" onClick={() => open(cur)}>
                    Open {plural(cur.list.length, "round")}
                  </button>
                  <button className="link" onClick={() => show("rounds", { set: setOf(`${cur.label} after ${about.label.toLowerCase()}`, roundsOf(cur), without(list, cur)), round: null })}>
                    Library
                  </button>
                </Row>
              </>
            ) : (
              <Sum list={list} trigger={trigger} span={span} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
const without = (list: Reaction[], x: Outcome): OpRound[] => list.filter((q) => !x.list.includes(q)).map((q) => q.o);

function timing(x: Outcome) {
  if (x.move === "dies" || x.move === "stays" || x.time[1] === null) return `they won ${x.list.filter((q) => q.o.r.w).length} of ${x.list.length}`;
  const [a, m, b] = x.time;
  return `off after ${Math.max(0.5, m).toFixed(m < 3 ? 1 : 0)} s${a !== null && b !== null && b - a >= 2 ? `, usually ${Math.round(a)} to ${Math.round(b)}` : ""}`;
}

/** What the list of branches does not say on its own. */
function Sum({ list, trigger, span }: { list: Reaction[]; trigger: Trigger; span: number }) {
  const { M } = usePlaycall();
  const proof = useProof();
  const moved = list.filter((q) => q.move === "back" || q.move === "rotates");
  const took = moved.filter((q) => q.replaced);
  const again = list.filter((q) => q.again);
  const alive = list.filter((q) => q.move !== "dies");
  const rows: [string, Reaction[], Reaction[], string][] = [
    ["Moves off", moved, alive, `of ${alive.length} it survives`],
    ["Spot taken over", took, moved, `of ${moved.length} moves, by a teammate`],
    ["Hits again", again, list, `of ${list.length}, from the same spot`],
  ];
  const t = median(list.map((q) => q.t));
  return (
    <>
      <dl className="op-rows">
        {trigger !== "clock" && t !== null && (
          <div>
            <dt>Usually at</dt>
            <dd>{clock(t)}</dd>
          </div>
        )}
        {rows
          .filter(([, , of]) => of.length >= 3)
          .map(([label, k, of, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <button
                  className="link wrap"
                  onClick={() =>
                    proof(
                      `${label}, within ${span} s`,
                      k.map((q) => q.o),
                      of.filter((q) => !k.includes(q)).map((q) => q.o),
                      { t: (o) => list.find((q) => q.o === o)?.t ?? null },
                    )
                  }
                >
                  {k.length} {text}
                </button>
              </dd>
            </div>
          ))}
      </dl>
      <p className="small">
        Missed shots, flashes and damage from utility nobody owns are not in the feed, so {M.them.name} can also react to things that are not on this list.
      </p>
    </>
  );
}

/** The way of every round, solid where recorded and dashed where it is filled in along the floor. */
function Ways({ list, faint, on }: { list: Reaction[]; faint: boolean; on: (q: Reaction) => void }) {
  const s = useScale();
  return (
    <>
      {list.flatMap((q, i) =>
        q.way.map((w, k) => (
          <path
            key={`${i}.${k}`}
            d={`M${w.line.map((p) => `${(p[0] * 1000).toFixed(1)} ${(p[1] * 1000).toFixed(1)}`).join("L")}`}
            fill="none"
            stroke={faint ? STEEL : OPP}
            strokeWidth={(faint ? 1.6 : 2.6) / s}
            opacity={faint ? 0.65 : 0.75}
            strokeDasharray={w.filled ? `${3 / s} ${5 / s}` : undefined}
          />
        )),
      )}
      {!faint &&
        list.map((q, i) => (
          <g key={i}>
            <Dot p={q.from} r={5 / s} hollow onClick={() => on(q)} tip={`${clock(q.t, q.o.r.pt)}|${roundLine(q.o)}`} />
            {q.to && q.move !== "stays" && <Dot p={q.to} r={5 / s} onClick={() => on(q)} tip={`${q.move === "dies" ? "Dies here" : MOVE_NAME[q.move]}|${roundLine(q.o)}`} />}
          </g>
        ))}
    </>
  );
}

/** The usual ways as arrows on top. Staying and dying are marks at the start, since they go nowhere. */
function Branches({ outcomes, arrows, n, cur, pick }: { outcomes: Outcome[]; arrows: boolean; n: number; cur: Outcome | null; pick: (key: string) => void }) {
  const { O } = useOperator();
  const s = useScale();
  if (cur) return null;
  return (
    <>
      {(arrows ? outcomes : [])
        .slice(0, 6)
        .map((x) => {
          const line = O.V.drawn(x);
          if (!line) return null;
          const share = x.list.length / n;
          const end = line[line.length - 1];
          return (
            <g key={x.key} onClick={() => pick(x.key)} style={{ cursor: "pointer" }} data-tip={`${x.label}|${x.list.length} of ${n} (${Math.round(share * 100)}%)`}>
              <Arrow d={smooth(line)} width={(3 + 13 * share) / s} color={x.move === "dies" ? OPP : "#fff"} dash={x.filled > 0.5 ? `${8 / s} ${9 / s}` : undefined} />
              <MapText u={end[0]} v={end[1] - 16 / s / 1000} size={14} color={INK}>
                {`${Math.round(share * 100)}%`}
              </MapText>
            </g>
          );
        })}
      {(["stays", "dies"] as const).map((move) => {
        const l = outcomes.filter((x) => (move === "stays" ? x.move === "stays" || x.move === "repeeks" : x.move === "dies")).flatMap((x) => x.list);
        if (l.length < 2) return null;
        const at = { u: median(l.map((q) => q.from.u))!, v: median(l.map((q) => q.from.v))! };
        const near = l.reduce((a, b) => (Math.hypot(a.from.u - at.u, a.from.v - at.v) <= Math.hypot(b.from.u - at.u, b.from.v - at.v) ? a : b)).from;
        const r = (12 + 10 * Math.sqrt(l.length / n)) / s;
        const key = outcomes.find((x) => (move === "stays" ? x.move === "stays" || x.move === "repeeks" : x.move === "dies"))!.key;
        return (
          <g key={move} transform={`translate(${near.u * 1000 + (move === "dies" ? r * 1.7 : 0)} ${near.v * 1000})`} onClick={() => pick(key)} style={{ cursor: "pointer" }} data-tip={`${move === "stays" ? "Stays or comes back" : "Dies"}|${l.length} of ${n}`}>
            <circle r={r} fill={move === "stays" ? "#fff" : DEEP} stroke={move === "stays" ? DEEP : OPP} strokeWidth={2.4 / s} />
            <text textAnchor="middle" dy=".35em" fontSize={Math.max(r * 0.78, 11.2 / s)} fontWeight="760" fill={move === "stays" ? DEEP : OPP} className="still">
              {pct(l.length, n)}%
            </text>
          </g>
        );
      })}
    </>
  );
}
