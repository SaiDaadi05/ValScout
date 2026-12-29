"use client";

import { useMemo, useState } from "react";
import { BASIS_NAME, BASIS_TEXT, type Answer, type Counter, type Observed } from "@/lib/operator/counterplay";
import { pct, plural } from "@/lib/playcall/math";
import { abilityName } from "@/lib/playcall/names";
import { useBring } from "../../../board/bring";
import { OUR } from "../../colors";
import { Field } from "../../field";
import { Ability, cx, Fit, Row, Seg } from "../../kit";
import { setOf, useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { useOpenings } from "./FindingMap";
import { Cues, LevelMark, Marks, PinButton, Quiet, SpotNames, Spots, useProof } from "./parts";
import { Pair } from "./Setups";

/** What they do with the Operator, and what to do about it. Every answer says what it rests on. */
export function CounterplayView() {
  const { B, pick, set } = useOperator();
  const { M } = usePlaycall();
  const list = B.counters;
  const cur = list.find((c) => c.key === pick.counter) ?? list[0];
  if (!cur)
    return (
      <Quiet title="Not enough Operator rounds to plan against">
        {plural(B.op.length, "round")} with one. Below six there is no habit to answer, only single rounds. They are in the library.
      </Quiet>
    );
  return (
    <div className="op-counter">
      <div className="op-threats">
        <h3>What {M.them.name} do</h3>
        {list.map((c) => (
          <button key={c.key} className={cx(c === cur && "on")} aria-pressed={c === cur} onClick={() => set({ counter: c.key })}>
            <b>{c.threat}</b>
            <em>{c.aim}</em>
            <LevelMark level={c.level} word={false} size={12} />
          </button>
        ))}
      </div>
      <One key={cur.key} c={cur} />
    </div>
  );
}

function One({ c }: { c: Counter }) {
  const { M, V, frames, side } = usePlaycall();
  const { O, show } = useOperator();
  const proof = useProof();
  const bring = useBring();
  const [look, setLook] = useState<"map" | "two">("map");
  const all = useMemo(() => [...c.beat, ...c.held], [c]);
  const marks = useOpenings(all);
  const groups = useMemo(() => O.P.groups(marks), [O, marks]);
  const tools = useMemo(() => O.C.tools(c.uses), [O, c]);
  const T = M.them.name;
  const worth = (l: typeof all) => [...l].sort((a, b) => (a.r.recent === b.r.recent ? b.g - a.g : a.r.recent ? -1 : 1))[0];
  const [beat, held] = [worth(c.beat), worth(c.held)];
  const toBoard = () => {
    // our five where their own rounds put them, theirs where they stand in these
    const ours = V.formation(M.us.r.filter((r) => r.s === (side === "def" ? 0 : 1)), 20, M.us.lineup);
    void bring.answer({
      name: `${c.aim}, ${T}`,
      rs: all.map((o) => o.r),
      at: (n) => ours.find((x) => x.name === n)?.spots[0],
      steps: [[0, `They: ${c.threat}`], ...c.answers.map((a, i): [number, string] => [i * 12, `${a.text}. ${BASIS_NAME[a.basis]}`]), ...(c.next ? [[40, `Next: ${c.next.text}`] as [number, string]] : [])],
    });
  };
  const line = (x: Observed) => (
    <button key={x.text} className="op-fact" onClick={() => proof(x.text, x.rounds, x.rounds.length < x.n ? all.filter((o) => !x.rounds.includes(o)).slice(0, x.n - x.rounds.length) : [])}>
      <b>
        {x.k}
        <i>/{x.n}</i>
      </b>
      <span>{x.text}</span>
    </button>
  );
  return (
    <>
      <div className="op-map">
        <Row justify="space-between">
          <Seg
            label="Show"
            value={look}
            on={setLook}
            options={[
              ["map", `All ${all.length} rounds`],
              ...(beat && held ? [["two", "Beaten and not"] as const] : []),
            ]}
          />
          <span className="small">
            {T} lost{" "}
            <button className="link" onClick={() => proof(`${c.threat}: they lost`, c.beat, c.held, { sub: "Fits: they lost the round" })}>
              {c.beat.length} of {all.length}
            </button>
          </span>
        </Row>
        {look === "map" ? (
          <>
            <Fit>
              {(w, h) => (
                <Field w={w} h={h} box={frames.full} heat={{ points: marks, sigma: 2.2, opacity: 0.6 }}>
                  {groups.length > 0 && groups[0].marks.length >= 3 ? (
                    <>
                      <Spots groups={groups} total={marks.length} />
                      <SpotNames groups={groups} />
                    </>
                  ) : (
                    <Marks marks={marks.map((m) => ({ ...m, good: !!m.o.r.w }))} />
                  )}
                </Field>
              )}
            </Fit>
            <p className="op-caption">Where the Operator opens in these rounds</p>
          </>
        ) : (
          <Pair good={beat!} bad={held!} names={[`${T} lost`, `${T} won`]} />
        )}
      </div>
      <div className="op-inspect op-plan">
        <h2>{c.aim}</h2>
        <section>
          <h3>How to recognize it</h3>
          {c.tell ? (
            <button className="op-fact" onClick={() => show("tells", { tell: c.tell!.key })}>
              <Cues icons={c.tell.cue.icons} size={24} />
              <span>
                {c.tell.cue.label}, {c.tell.c.a.k} of {c.tell.c.a.n}
              </span>
            </button>
          ) : c.setup ? (
            c.setup.marks.slice(0, 2).map((m) => (
              <p key={m} className="op-mark">
                {m}
              </p>
            ))
          ) : (
            c.recognise.slice(0, 1).map(line)
          )}
        </section>
        <section>
          <h3>What they do</h3>
          {c.observed.slice(0, 3).map(line)}
          {c.next && line({ ...c.next, text: `Then: ${c.next.text.replace(/^./, (x) => x.toLowerCase())}` })}
          {!/^They lost \d+ of these/.test(c.why) && <p className="small">{c.why}</p>}
        </section>
        <section>
          <h3>What to do</h3>
          <ol className="op-answers">
            {c.answers.map((a) => (
              <Line key={a.text} a={a} />
            ))}
          </ol>
        </section>
        {tools.length > 0 && (
          <section>
            <h3>{M.us.name} have for it</h3>
            <div className="op-icons">
              {tools.map((x) => (
                <span key={`${x.player}${x.ability}`} data-tip={`${abilityName(x.ability)}|${x.player}`}>
                  <Ability a={x.ability} size={28} tip="" color={OUR} />
                </span>
              ))}
            </div>
          </section>
        )}
        <Row gap={18}>
          <button className="act" onClick={toBoard} data-tip="Build it on the board|Our five from their own rounds, theirs from these, the answer as notes. The rounds stay as they are">
            Build it on the board
          </button>
          <PinButton k={`counter.${c.key}`} />
          <button className="link" onClick={() => show("rounds", { set: setOf(c.threat, c.beat, c.held), round: null })}>
            Library
          </button>
        </Row>
      </div>
    </>
  );
}

function Line({ a }: { a: Answer }) {
  const proof = useProof();
  const p = a.proof;
  return (
    <li>
      <b>{a.text}</b>
      <em tabIndex={p ? undefined : 0} data-tip={`${BASIS_NAME[a.basis]}|${BASIS_TEXT[a.basis]}`} className={a.basis}>
        {BASIS_NAME[a.basis]}
        {p && (
          <button className="link" onClick={() => proof(a.text, p.rounds.filter((o) => !o.r.w), p.rounds.filter((o) => o.r.w), { sub: "Fits: they lost the round", base: pct(p.c.b.k, p.c.b.n) })}>
            they lost {p.c.a.k} of {p.c.a.n}, without it {p.c.b.k} of {p.c.b.n}
          </button>
        )}
      </em>
    </li>
  );
}
