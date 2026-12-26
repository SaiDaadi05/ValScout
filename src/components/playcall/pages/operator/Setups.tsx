"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { OpRound } from "@/lib/operator/ownership";
import type { Setup } from "@/lib/operator/setups";
import { day, pct, plural } from "@/lib/playcall/math";
import { useBring } from "../../../board2d/bring";
import { GRAY } from "../../colors";
import { Field, Formation } from "../../field";
import { cx, Fit, Row, Seg, Slider } from "../../kit";
import { setOf, useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Timeline } from "./Compare";
import { useOpenings } from "./FindingMap";
import { LevelMark, Marks, PinButton, Quiet, roundLine, Share, Throws, useProof } from "./parts";
import { Beats, Controls, ReplayMap, Track, useReplay, useReplayKeys } from "./Replay";

type Mode = "all" | "one" | "two";

/** Ways of playing the Operator that keep coming back, found in the rounds and named after what they are. */
export function SetupsPart() {
  const { B, O, pick, set } = useOperator();
  const proof = useProof();
  const { setups, loose, read } = B.setups;
  const cur = setups.find((s) => s.key === pick.setup) ?? setups[0];
  if (!cur)
    return (
      <Quiet title="No set-up comes back often enough">
        {plural(read, "Operator round")} could be read. A set-up needs at least four rounds from two matches that look alike.
      </Quiet>
    );
  return (
    <div className="op-setups">
      <div className="op-setup-list">
        {setups.map((s) => (
          <button key={s.key} className={cx(s === cur && "on")} aria-pressed={s === cur} onClick={() => set({ setup: s.key })}>
            <b>{s.name}</b>
            <span>
              <Share k={s.rounds.length} n={read} width="100%" />
              <em>
                {s.rounds.length} of {read}
              </em>
              <LevelMark level={s.level} word={false} size={12} />
            </span>
          </button>
        ))}
        {loose.length > 0 && (
          <button className="op-loose" onClick={() => proof("Rounds that fit no set-up", loose)}>
            {plural(loose.length, "round")} fit none of these
          </button>
        )}
      </div>
      <One key={cur.key} s={cur} O={O} />
    </div>
  );
}

function One({ s, O }: { s: Setup; O: ReturnType<typeof useOperator>["O"] }) {
  const { M } = usePlaycall();
  const { show } = useOperator();
  const proof = useProof();
  const [mode, setMode] = useState<Mode>("all");
  const pair = useMemo(() => O.X.pairOf(s), [O, s]);
  // the most typical round first, then the rest from new to old
  const examples = useMemo(() => [s.typical, ...[...s.rounds].reverse().filter((o) => o !== s.typical)], [s]);
  const [ix, setIx] = useState(0);
  const o = examples[ix % examples.length];
  const n = s.rounds.length;
  const held = s.rounds.filter((x) => x.lead);
  const go = (list: OpRound[], text: string) => proof(`${s.name}: ${text}`, list, s.rounds.filter((x) => !list.includes(x)));
  const part = (list: OpRound[], text: string, of = held.length) => (
    <button className="op-part" onClick={() => go(list, text.toLowerCase())}>
      <dt>{text}</dt>
      <Share k={list.length} n={of} width="100%" />
      <b>
        {list.length}
        <i>/{of}</i>
      </b>
    </button>
  );
  const kills = held.filter((x) => O.H.shotsOf(x, x.lead!).some((q) => q.killed));
  const sentences: [string, ReactNode][] = [
    ["Played by", s.players.slice(0, 2).map(([p, k]) => `${p} ${k}`).join(", ")],
    ...(s.fallback ? [["After contact", `${s.fallback.label.replace(/^./, (x) => x.toLowerCase())} in ${s.fallback.list.length}`] as [string, string]] : []),
    ...(s.weakness
      ? [
          [
            "Weak when",
            <button key="weak" className="link wrap" onClick={() => proof(`${s.name}, when ${s.weakness!.text}`, s.weakness!.rounds.filter((x) => !x.r.w), s.weakness!.rounds.filter((x) => x.r.w), { sub: "Fits: they lost the round", base: pct(s.weakness!.c.b.k, s.weakness!.c.b.n) })}>
              {s.weakness.text}: they lost {s.weakness.c.a.k} of {s.weakness.c.a.n}, otherwise {s.weakness.c.b.k} of {s.weakness.c.b.n}
            </button>,
          ] as [string, ReactNode],
        ]
      : []),
  ];
  return (
    <>
      <div className="op-map">
        <Row justify="space-between">
          <Seg
            label="Show"
            value={mode}
            on={setMode}
            options={[
              ["all", `All ${n} rounds`],
              ["one", "Round by round"],
              ...(pair.good && pair.bad ? [["two", "Won and lost"] as const] : []),
            ]}
          />
          {mode === "one" && (
            <Row gap={8}>
              <button className="icon-btn" onClick={() => setIx((ix + examples.length - 1) % examples.length)} aria-label="Previous example">
                ‹
              </button>
              <span className="small">
                {ix ? `${ix + 1} of ${n}` : `Most typical of ${n}`}: {roundLine(o)}, {o.r.w ? "won" : "lost"}
              </span>
              <button className="icon-btn" onClick={() => setIx((ix + 1) % examples.length)} aria-label="Next example">
                ›
              </button>
            </Row>
          )}
        </Row>
        {mode === "all" && <Every s={s} />}
        {mode === "one" && <Example key={o.id} o={o} />}
        {mode === "two" && <Pair good={pair.good!} bad={pair.bad!} />}
      </div>
      <div className="op-inspect">
        <div>
          <h2>{s.name}</h2>
          <ul className="op-marks">
            {s.marks.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
        <dl className="op-parts">
          {part(s.opener, "In the first fight")}
          {part(s.firstKill, "Gets the first kill")}
          {part(kills, "Kills with it")}
          {part(s.survived, "Operator survives")}
          {part(s.won, "They win the round", n)}
        </dl>
        <dl className="op-rows">
          {sentences.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <LevelMark level={s.level} />
        <Row gap={18}>
          <button className="act" onClick={() => proof(s.name, s.won, s.lost, { sub: `Fits: ${M.them.name} won the round` })}>
            Open {plural(n, "round")}
          </button>
          <PinButton k={`setup.${s.name}`} />
          <button className="link" onClick={() => show("rounds", { set: setOf(s.name, s.rounds), round: null })}>
            Library
          </button>
          <BoardLink o={mode === "one" ? o : s.typical} t={15} />
        </Row>
      </div>
    </>
  );
}

export function BoardLink({ o, t, text = "On the board" }: { o: OpRound; t: number; text?: string }) {
  const bring = useBring();
  return (
    <button className="link" onClick={() => void bring.round(o.r, t)} data-tip={`Put it on the board|${roundLine(o)}, as a plan you can change. The round itself stays as it is`}>
      {text}
    </button>
  );
}

/** The set-up over all its rounds: where the five usually are, where the Operator opens and what is thrown around it. */
function Every({ s }: { s: Setup }) {
  const { M, frames } = usePlaycall();
  const { O } = useOperator();
  const marks = useOpenings(s.rounds);
  const rs = useMemo(() => s.rounds.map((o) => o.r), [s]);
  // only what comes back in a third of the rounds belongs to the set-up
  const casts = useMemo(() => {
    const all = s.rounds.map((o) => O.W.throws(o, 25).filter((x) => x.relation === "support" || x.relation === "near").map((x) => x.q));
    return all.flat().filter((q) => all.filter((l) => l.some((x) => x.a === q.a)).length * 3 >= all.length);
  }, [O, s]);
  const main = s.players[0]?.[0];
  const names = M.them.roster.filter((x) => x !== main);
  return (
    <>
      <Fit>
        {(w, h) => (
          <Field w={w} h={h} box={frames.full} heat={{ points: marks, sigma: 1.8, opacity: 0.8 }}>
            <Throws casts={casts} />
            <Formation rs={rs} t={15} names={names} r={17} color={GRAY} second={false} min={0.3} />
            <Marks marks={marks.map((m) => ({ ...m, good: !!m.o.r.w }))} />
          </Field>
        )}
      </Fit>
      <Timeline lanes={[["Usual", s.rounds]]} to={45} />
      <p className="op-caption">Dots: the Operator, filled when they won. Portraits: teammates at 1:25. Icons: the utility that comes back around it</p>
    </>
  );
}

function Example({ o }: { o: OpRound }) {
  const { O } = useOperator();
  const c = useReplay(o, 8);
  const step = useReplayKeys(c, O.W.beats(o));
  return (
    <>
      <ReplayMap o={o} clock={c} focus />
      <Controls clock={c} o={o} step={step}>
        <BoardLink o={o} t={c.p.t} text="This moment on the board" />
      </Controls>
      <Track o={o} clock={c} />
    </>
  );
}

/** Two rounds of one set-up on the same clock: one that went well, one that went wrong. */
export function Pair({ good, bad, names = ["They won", "They lost"] }: { good: OpRound; bad: OpRound; names?: [string, string] }) {
  const { O } = useOperator();
  const c = useReplay(good.r.dur > bad.r.dur ? good : bad, 8);
  const step = useReplayKeys(
    c,
    [good, bad].flatMap((o) => O.W.beats(o)).sort((a, b) => a.t - b.t),
  );
  return (
    <>
      <div className="op-pair">
        {[good, bad].map((o, i) => (
          <div key={o.id}>
            <h3>
              {names[i]}, {o.r.T.games[o.r.g].opp} {day(o.r.T.games[o.r.g].date)} R{o.r.rn}
            </h3>
            <ReplayMap o={o} clock={c} names={false} focus />
            <Beats o={o} clock={c} />
          </div>
        ))}
      </div>
      <Controls clock={c} o={good} step={step}>
        <Slider value={c.p.t} on={c.jump} max={c.max} />
      </Controls>
    </>
  );
}
