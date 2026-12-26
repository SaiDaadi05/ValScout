"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { OpRound } from "@/lib/operator/ownership";
import { USE_NAME, USE_ORDER, type Condition, type Moment, type Use, type UtilityRow } from "@/lib/operator/utility";
import { clock, count, pct, plural } from "@/lib/playcall/math";
import { abilityName, inZone } from "@/lib/playcall/names";
import { GRAY, INK3, OPP, RAIL } from "../../colors";
import { Field } from "../../field";
import { Ability, cx, Fit, Pick } from "../../kit";
import { setOf, useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { useOpenings } from "./FindingMap";
import { LevelMark, Marks, More, Quiet, spread, Throws, useProof } from "./parts";

const WHEN = [
  ["start", "up to 1:20", 0, 20],
  ["setup", "before the barriers drop", 0, 0],
  ["mid", "from 1:20 to 0:50", 20, 50],
  ["late", "after 0:50", 50, 140],
  ["all", "at any time", 0, 140],
] as const;
type When = (typeof WHEN)[number][0];
type By = "all" | string;

/** The conditions that have rounds here, in the words the sentence at the top uses. */
export function useConditions() {
  const { O, B } = useOperator();
  return useMemo(() => {
    const zones = count(B.op.flatMap((o) => O.P.zones(o) ?? []), (z) => z).filter(([, n]) => n >= 3);
    const players = O.H.players(B.op).filter(([, n]) => n >= 3);
    const list: [Condition, string][] = [
      ["op", "an Operator, anywhere"],
      ["none", "no Operator, full buys"],
      ...zones.map(([z]) => [`at:${z}`, `the Operator ${inZone(z)}`] as [Condition, string]),
      ...zones.map(([z]) => [`else:${z}`, `the Operator, but not ${inZone(z)}`] as [Condition, string]),
      ["one", "one Operator"],
      ["two", "two Operators"],
      ["new", "a new Operator"],
      ["carried", "a kept Operator"],
      ...(players.length > 1 ? players.map(([n]) => [`by:${n}`, `${n} on the Operator`] as [Condition, string]) : []),
    ];
    const n = (c: Condition) => O.U.group(B.rounds, c).length;
    const options = list.map(([c, text]) => [c, text, n(c)] as const).filter(([, , k]) => k >= 1);
    const main = zones[0]?.[0];
    const second = main && n(`else:${main}`) >= 4;
    return { options, first: (second ? `at:${main}` : "op") as Condition, against: (second ? `else:${main}` : "none") as Condition, zones };
  }, [O, B]);
}

/** Their utility in two kinds of rounds: which ability, thrown by whom, when and where, and how much more often. */
export function Compare({ parts }: { parts: ReactNode }) {
  const { M, frames } = usePlaycall();
  const { O, B, pick, set, show } = useOperator();
  const proof = useProof();
  const { options, first, against } = useConditions();
  const [chosen, setChosen] = useState<{ a: Condition; b: Condition } | null>(null);
  const [when, setWhen] = useState<When>("start");
  const [use, setUse] = useState<Use | "all">("all");
  const [by, setBy] = useState<By>("all");
  const [zone, setZone] = useState("all");
  const [narrow, setNarrow] = useState(false);
  const [tail, setTail] = useState(false);
  const known = (c: Condition | undefined) => c && options.some(([k]) => k === c);
  const a = known(chosen?.a) ? chosen!.a : first;
  const b = known(chosen?.b) ? chosen!.b : against;
  const [, , from, to] = WHEN.find((w) => w[0] === when)!;
  const { A, B: rest, fair, both } = useMemo(() => O.U.pair(B.rounds, a, b), [O, B, a, b]);
  const rows = useMemo(
    () => O.U.compare(A, rest, from, to, (q) => (by === "all" || q.player === by) && (zone === "all" || M.floor.zoneAt(q.u, q.v) === zone)),
    [O, M, A, rest, from, to, by, zone],
  );
  const list = useMemo(
    () =>
      rows
        .filter((r) => (use === "all" || r.use === use) && Math.max(r.c.a.rate, r.c.b.rate) >= 0.12)
        .sort((x, y) => (x.c.level === "thin" ? 1 : 0) - (y.c.level === "thin" ? 1 : 0) || Math.abs(y.c.d) - Math.abs(x.c.d)),
    [rows, use],
  );
  const kinds = USE_ORDER.filter((u) => rows.some((r) => r.use === u));
  const cur = list.find((r) => r.a === pick.ability) ?? null;
  const name = (c: Condition) => options.find(([k]) => k === c)?.[1] ?? "";
  const short = (c: Condition) => name(c).replace(/^(the|an|a) /, "").replace(/^./, (x) => x.toUpperCase());
  const openings = [useOpenings(A), useOpenings(rest)];
  const top = list.filter((r) => r.c.level !== "thin");
  const lines = tail || (cur && !top.includes(cur)) ? list : top;
  const shown = cur ? [cur] : top.slice(0, 6);
  const chains = useMemo(() => O.U.chains(A, { to: Math.max(20, to) }).slice(0, 2), [O, A, to]);
  return (
    <div className="op-compare">
      <div className="op-top">
        {parts}
        <div className="op-asks">
          <span>With</span>
          <Pick value={a} on={(k) => setChosen({ a: k, b })} options={options.filter(([k]) => k !== b)} />
          <span>against</span>
          <Pick value={b} on={(k) => setChosen({ a, b: k })} options={options.filter(([k]) => k !== a)} />
          <span>thrown</span>
          <Pick value={when} on={setWhen} options={WHEN.map(([k, text]) => [k, text] as const)} />
          <span className="op-asks-more">
            {narrow || use !== "all" || by !== "all" || zone !== "all" ? (
              <>
                <Pick value={use} on={setUse} options={[["all", "Every kind"], ...kinds.map((u) => [u, USE_NAME[u]] as const)]} />
                <Pick value={by} on={setBy} options={[["all", "Everyone"], ...M.them.roster.filter((n) => B.rounds.some((o) => o.r.pn.indexOf(n) < 5 && o.r.pn.includes(n))).map((n) => [n, n] as const)]} />
                <Pick value={zone} on={setZone} options={[["all", "From anywhere"], ...M.zones.map((z) => [z, inZone(z).replace(/^./, (x) => x.toUpperCase())] as const)]} />
              </>
            ) : (
              <button className="link" onClick={() => setNarrow(true)}>
                Narrow it down
              </button>
            )}
          </span>
        </div>
      </div>
      {A.length < 4 || rest.length < 4 ? (
        <Quiet title="Not enough rounds to compare">
          {plural(A.length, "round")} against {rest.length}. Four on each side is the least that says anything.
        </Quiet>
      ) : (
        <>
          <div className="op-abilities">
            <div className="op-abilities-head">
              <span>Ability</span>
              <span style={{ color: OPP }}>{A.length} rounds with</span>
              <span>{rest.length} without</span>
              <span>Gap</span>
              <span />
            </div>
            <div className="op-abilities-list">
              {lines.map((r) => (
                <Line key={r.key} r={r} on={cur === r} set={() => set({ ability: cur === r ? null : r.a })} />
              ))}
              {!list.length && <Quiet title="Nothing thrown here">Widen the time or the kind of utility.</Quiet>}
              {list.length > 0 && !top.length && !tail && <p className="small op-none">No ability is thrown clearly more in one of the two.</p>}
              <More n={list.length - top.length} open={tail} set={setTail} text="more without a clear difference" />
            </div>
            {cur ? (
              <Detail
                r={cur}
                proof={() => {
                  const hit = new Set(cur.castsA.map((q) => q.r.id));
                  proof(`${abilityName(cur.a)}${cur.z ? ` from ${inZone(cur.z)}` : ""}, ${name(a)}`, A.filter((o) => hit.has(o.id)), A.filter((o) => !hit.has(o.id) && O.U.has(o, cur.agent)), {
                    base: Math.round(cur.c.b.rate * 100),
                    t: (o) => Math.max(0, cur.castsA.find((q) => q.r.id === o.id)?.t ?? 15),
                  });
                }}
                library={() => {
                  const hit = new Set(cur.castsA.map((q) => q.r.id));
                  show("rounds", { set: setOf(`${abilityName(cur.a)} with ${name(a)}`, A.filter((o) => hit.has(o.id)), A.filter((o) => !hit.has(o.id))), round: null });
                }}
              />
            ) : chains.length ? (
              <div className="op-chains">
                {chains.map((c) => (
                  <button key={`${c.a}${c.b}`} onClick={() => proof(`${abilityName(c.a)}, then ${abilityName(c.b)}`, c.rounds)}>
                    <Ability a={c.a} size={22} />
                    <Ability a={c.b} size={22} />
                    <span>
                      {abilityName(c.a)}, then {abilityName(c.b)} {c.gap < 1.5 ? "right after" : `${Math.round(c.gap)} s later`}
                    </span>
                    <b>
                      {c.rounds.length}
                      <i>/{c.of}</i>
                    </b>
                  </button>
                ))}
              </div>
            ) : (
              <p className="small">{fair ? "Only full buys on both sides, so that money does not pose as a habit." : both ? `${plural(both, "round")} fit both sides and are left out.` : "An ability only counts in rounds where its agent plays."}</p>
            )}
          </div>
          <div className="op-map">
            <div className="op-pair">
              {([[A, a, "castsA", OPP], [rest, b, "castsB", GRAY]] as const).map(([os, c, k, color], i) => (
                <div key={k}>
                  <h3>
                    {short(c)}, {plural(os.length, "round")}
                  </h3>
                  <Fit>
                    {(w, h) => (
                      <Field w={w} h={h} box={frames.full}>
                        <g opacity=".5">
                          <Marks marks={openings[i].map((m) => ({ ...m, good: true }))} small color={OPP} />
                        </g>
                        <Throws casts={shown.flatMap((r) => r[k])} color={color} on={(q) => set({ ability: q[0].a })} />
                      </Field>
                    )}
                  </Fit>
                </div>
              ))}
            </div>
            <Timeline lanes={[["With", A], ["Without", rest]]} to={Math.max(25, Math.min(60, to))} on={cur?.a ?? null} set={(x) => set({ ability: x })} />
          </div>
        </>
      )}
    </div>
  );
}

function Line({ r, on, set }: { r: UtilityRow; on: boolean; set: () => void }) {
  const gap = Math.round(r.c.d * 100);
  const thin = r.c.level === "thin";
  return (
    <button className={cx("op-ability", on && "on", thin && "thin")} onClick={set} aria-pressed={on}>
      <Ability a={r.a} size={30} tip="" />
      <span>
        <b>{abilityName(r.a)}</b>
        <em>
          {r.who[0]?.[0]}
          {r.z && `, from ${inZone(r.z)}`}
        </em>
      </span>
      <span className="op-two">
        <i style={{ width: `${pct(r.c.a.k, r.c.a.n)}%`, background: OPP }} />
        <i style={{ width: `${pct(r.c.b.k, r.c.b.n)}%`, background: GRAY }} />
      </span>
      <span className="mono op-both">
        {r.c.a.k}/{r.c.a.n}
        <em>
          {r.c.b.k}/{r.c.b.n}
        </em>
      </span>
      <b className="op-gap" data-tip={`${pct(r.c.a.k, r.c.a.n)}% against ${pct(r.c.b.k, r.c.b.n)}%|Between ${Math.round(r.c.lo * 100)} and ${Math.round(r.c.hi * 100)} points, 9 times in 10`}>
        {gap > 0 ? "+" : gap < 0 ? "−" : ""}
        {Math.abs(gap)}
      </b>
      <LevelMark level={r.c.level} word={false} size={13} />
    </button>
  );
}

function Detail({ r, proof, library }: { r: UtilityRow; proof: () => void; library: () => void }) {
  const { O } = useOperator();
  const at = (w: (number | null)[]) => (w[1] === null ? "never" : w[1] <= 0 ? "before the barriers drop" : `around ${clock(w[1])}${w[0] !== null && w[2] !== null && w[2] - w[0] >= 2 ? ` (${clock(w[0])} to ${clock(w[2])})` : ""}`);
  const rel = count(
    [...new Map(r.castsA.map((q) => [q.r.id, q])).values()].map((q) => O.U.relation(O.H.byId.get(q.r.id)!, q)),
    (x) => x,
  );
  const n = (k: string) => rel.find(([x]) => x === k)?.[1] ?? 0;
  const rounds = new Set(r.castsA.map((q) => q.r.id)).size;
  return (
    <div className="op-detail">
      <p>
        {r.whenA[1] !== null && `First thrown ${at(r.whenA)}`}
        {r.whenA[1] !== null && r.whenB[1] !== null && at(r.whenA) !== at(r.whenB) && `, in the other rounds ${at(r.whenB)}`}.{" "}
        {rounds > 0 &&
          (n("own") > rounds / 2
            ? "The Operator player throws it."
            : n("support")
              ? `Close to the Operator and right before its fight in ${n("support")} of ${rounds}, which looks like direct support.`
              : n("near")
                ? `Close to the Operator in ${n("near")} of ${rounds}, but nothing ties it to the fight.`
                : "Never near the Operator, so it goes together with it but does not support it directly.")}
      </p>
      <div className="op-words">
        <LevelMark level={r.c.level} />
        <button className="link" onClick={proof}>
          See the rounds
        </button>
        <button className="link" onClick={library}>
          Library
        </button>
      </div>
    </div>
  );
}

const WORD: Record<Exclude<Moment["kind"], "cast">, string> = { spot: "In position", contact: "First contact", leave: "Moves off" };

/** What usually happens and when, one lane per group of rounds on the same clock. */
export function Timeline({ lanes, to, on, set }: { lanes: [string, OpRound[]][]; to: number; on?: string | null; set?: (a: string | null) => void }) {
  const { O } = useOperator();
  const data = useMemo(() => lanes.map(([name, os]) => ({ name, of: os.length, list: O.U.timeline(os, { to, max: 6 }).filter((m) => m.t <= to) })), [O, lanes, to]);
  return (
    <div className="op-time">
      <Fit>
        {(w) => {
          const [name, left, right] = [70, 176, 20];
          const x = (t: number) => left + (Math.max(0, t) / to) * (w - left - right);
          return (
            <>
              <svg width={w} height={data.length * ROW + 18}>
                {data.map((l, i) => (
                  <g key={l.name}>
                    <line x1={name} x2={left - 10} y1={i * ROW + 26} y2={i * ROW + 26} stroke={RAIL} strokeWidth="2" />
                    <line x1={left} x2={w - right} y1={i * ROW + 26} y2={i * ROW + 26} stroke={RAIL} strokeWidth="2" />
                    <text x="0" y={i * ROW + 30} fontSize="13" fill={i ? "#A9B8CF" : OPP} fontWeight="640">
                      {l.name}
                    </text>
                  </g>
                ))}
                <text x={(name + left - 10) / 2} y={data.length * ROW + 13} fontSize="11.5" fill={INK3} textAnchor="middle">
                  before
                </text>
                {Array.from({ length: Math.floor(to / 5) + 1 }, (_, k) => k * 5).map((t) => (
                  <text key={t} x={x(t)} y={data.length * ROW + 13} fontSize="11.5" fill={INK3} textAnchor="middle" fontFamily="var(--font-mono)">
                    {clock(t)}
                  </text>
                ))}
              </svg>
              {data.map((l, i) => {
                const casts = l.list.filter((m) => m.kind === "cast");
                const at = spread(
                  casts.map((m) => m.t),
                  x,
                  { size: 24, strip: [name, left - 12] },
                );
                const about = (m: Moment) => `${m.n} of ${m.of} rounds. ${m.t <= 0 ? "Before the barriers drop" : `${clock(m.t)}, usually ${clock(m.early)} to ${clock(m.late)}`}`;
                return (
                  <div key={l.name}>
                    {l.list
                      .filter((m): m is Moment & { kind: "spot" | "contact" | "leave" } => m.kind !== "cast")
                      .map((m) => (
                        <span key={m.kind} className={cx("op-moment mark", m.kind, x(m.t) > w - 110 && "end")} style={{ left: x(m.t), top: i * ROW + 26 }} data-tip={`${WORD[m.kind]}|${about(m)}`}>
                          <i />
                          <em>{WORD[m.kind]}</em>
                        </span>
                      ))}
                    {casts.map((m, k) => (
                      <button
                        key={m.a}
                        className={cx("op-moment", on === m.a && "on")}
                        style={{ left: at[k].x, top: i * ROW + 26 + (at[k].row ? 12.5 : -12.5), opacity: 0.4 + 0.6 * (m.n / m.of) }}
                        onClick={() => set?.(on === m.a ? null : m.a!)}
                        data-tip={`${abilityName(m.a!)}, ${m.who}|${about(m)}`}
                      >
                        <Ability a={m.a!} size={23} tip="" color={i ? GRAY : OPP} />
                      </button>
                    ))}
                  </div>
                );
              })}
            </>
          );
        }}
      </Fit>
    </div>
  );
}
const ROW = 54;
