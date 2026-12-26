import { createEngine, EVERY_ROUND } from "../../playcall/engine.ts";
import { matchData } from "../../playcall/server/load.ts";
import { createOperator } from "../engine.ts";
import { LEVEL_NAME, type Contrast } from "../evidence.ts";
import { operatorData } from "./load.ts";

const of = (k: number, n: number) => `${k} of ${n}`;
const against = (c: Contrast) => ({ with: of(c.a.k, c.a.n), without: of(c.b.k, c.b.n), evidence: LEVEL_NAME[c.level] });

/** What the Operator section says about one side of one map, as plain counts for the assistant. The same engine as the pages. */
export async function operatorDigest(them: string, us: string, map: string, side: 0 | 1) {
  const O = createOperator(createEngine(await matchData(`${them}|${us}|${map}`)), await operatorData(them));
  const B = O.brief(side, EVERY_ROUND);
  const opens = O.P.areas(B.op.flatMap((o) => (o.lead ? (O.P.opening(o, o.lead) ?? []) : [])));
  const { tells, tried } = B.tells;
  return {
    rounds: B.all.length,
    withOperator: B.op.length,
    notKnown: B.unknown,
    carriedBy: O.H.players(B.op).slice(0, 4).map(([name, n]) => `${name} ${n}`),
    opensAt: opens.slice(0, 6).map((a) => `${O.H.place(a.callout)} ${a.n}`),
    findings: O.F.pick(B.findings).map((f) => ({ finding: f.text, count: of(f.k, f.n), against: f.against, evidence: LEVEL_NAME[f.level] })),
    tells: tells.slice(0, 8).map((t) => ({
      cue: t.cue.label,
      means: t.target.label,
      ...against(t.c),
      whoCanSeeIt: { live: "players in the round", sometimes: "players, some of the time", record: "only the recording" }[t.sight],
    })),
    cuesTried: tried,
    setups: B.setups.setups.slice(0, 4).map((s) => ({ name: s.name, count: of(s.rounds.length, s.of), marks: s.marks, theyWon: of(s.won.length, s.rounds.length), evidence: LEVEL_NAME[s.level] })),
    counters: B.counters.slice(0, 4).map((c) => ({
      aim: c.aim,
      against: c.threat,
      why: c.why,
      answers: c.answers.map((a) => ({ do: a.text, basis: { seen: "observed working", habit: "inferred from their habits", general: "general principle" }[a.basis], ...(a.proof ? against(a.proof.c) : {}) })),
    })),
    buys: O.E.patterns(O.E.entries({ map, side }), "has")
      .filter((p) => p.c.level !== "thin")
      .slice(0, 4)
      .map((p) => ({ when: p.label, ...against(p.c) })),
    note: "Positions are recorded about once a second at best. Missed shots, held angles and where utility lands are not in the data.",
  };
}
