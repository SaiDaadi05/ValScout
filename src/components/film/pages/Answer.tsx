"use client";

import type { ReactNode } from "react";
import { lower } from "@/lib/playcall/math";
import type { Fact } from "../analysis/facts";
import { useFilm } from "../Film";
import { cap, Edit, useStage, WORD } from "../kit";
import { PAGE_NAME, type PageKey } from "../names";
import { useKeys, cx } from "../ui/base";
import { useChosen, usePrepared, useSay, useWork, type StepKey, type Work } from "../work";

const STOPS: { key: StepKey | "found"; name: string; page: PageKey | "board"; where: string }[] = [
  { key: "found", name: "What we found", page: "WR", where: PAGE_NAME.WR },
  { key: "counter", name: "Our counter", page: "CT", where: PAGE_NAME.CT },
  { key: "call", name: "The call", page: "CS", where: PAGE_NAME.CS },
  { key: "board", name: "On the Board", page: "board", where: "Board" },
  { key: "brief", name: "In the brief", page: "MB", where: PAGE_NAME.MB },
];
const dot = (s: string) => (!s || /[.!?]$/.test(s) ? s : `${s}.`);

/** Every finding we prepare for travels five stops until the team has it. The next step is always the bright one. */
export function Answer() {
  const { T, go, facts, toBoard } = useFilm();
  const { work } = useWork();
  const ready = work.filter((w) => !w.next).length;
  const n = work.length;
  const head = !n
    ? `Pick what we prepare for against ${T}.`
    : `${WORD[n] ?? n} ${n === 1 ? "thing" : "things"} to prepare for ${T}. ${ready === n ? (n === 1 ? "It is ready for the team." : "All of them are ready for the team.") : ready ? `${WORD[ready] ?? ready} ${ready === 1 ? "is" : "are"} ready for the team.` : "None is ready for the team yet."}`;
  const ref = useKeys(() => {});
  return (
    <div ref={ref} className="a-an">
      <h1>{head}</h1>
      {!n ? (
        <Start facts={facts.top(4)} />
      ) : (
        <>
          <div className="a-routes">
            {STOPS.map((s) => (
              <button key={s.key} onClick={() => (s.page === "board" ? toBoard({ name: `Against ${T}` }) : go(s.page))} data-tip={`Open ${s.where}`}>
                <h2>{s.name}</h2>
                <span>{s.where}</span>
              </button>
            ))}
          </div>
          <div className="a-threads">
            {work.map((w) => <Line key={w.f.id} w={w} />)}
            {n < 3 && <More facts={facts.top(12).filter((f) => !work.some((w) => w.f.id === f.id)).slice(0, 3)} />}
          </div>
          <footer>
            <button className="a-link" onClick={() => go("WR")}>Add another finding</button>
            <span className="a-soft">Red is counted in recorded rounds. Blue is our idea until we have played it.</span>
          </footer>
        </>
      )}
    </div>
  );
}

function Start({ facts }: { facts: Fact[] }) {
  const chosen = useChosen();
  const { go, T } = useFilm();
  return (
    <div className="a-choose">
      <p className="a-soft">These stand out most in the recorded rounds of {T}. Each one you pick goes from here to the counter, the call, the Board and the brief.</p>
      <ul>
        {facts.map((f) => (
          <li key={f.id}>
            <h2>{f.head}</h2>
            <p>{dot(f.line)}</p>
            <button className="a-take" onClick={() => chosen.toggle(f.id)}>Prepare for it</button>
          </li>
        ))}
      </ul>
      <button className="a-link" onClick={() => go("WR")}>Look at all of them in the War Room</button>
    </div>
  );
}

/** While there is little on the way, what else stands out. */
function More({ facts }: { facts: Fact[] }) {
  const chosen = useChosen();
  if (!facts.length) return null;
  return (
    <section className="a-morefacts">
      <h2>What else stands out</h2>
      <ul>
        {facts.map((f) => (
          <li key={f.id}>
            <h3>{f.head}</h3>
            <p className="a-soft">{dot(f.line)}</p>
            <button className="a-link" onClick={() => chosen.toggle(f.id)}>Prepare for it</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Line({ w }: { w: Work }) {
  const { f, path: p, done, next } = w;
  const { go, setSide, side, set } = useFilm();
  const { show } = useStage();
  const chosen = useChosen();
  const say = useSay()(p);
  const { mark } = useWork();
  const { board } = usePrepared();
  /** pages follow the side picked at the top, so it goes along */
  const open = (page: PageKey, params: Record<string, string | undefined>) => {
    if (p.side !== side) setSide(p.side);
    go(page, params);
  };
  const evidence = f.rs.length > 0 || !!f.eco?.length;
  const cell = (key: StepKey, text: ReactNode, wait: string, act: string, on: () => void, undo: () => void) => (
    <div key={key} className={cx("a-halt", done[key] && "a-behind", next === key && "a-bright")}>
      <i aria-hidden />
      {done[key] ? <div className="a-words">{text}</div> : next === key ? <div className="a-words a-asks">{text ?? <p>{wait}</p>}</div> : <p className="a-soft">{wait}</p>}
      {next === key && <button className="a-take" onClick={on}>{act}</button>}
      {done[key] && <button className="a-link a-takeback" onClick={undo}>{key === "counter" ? "Reopen" : key === "call" ? "Open it again" : key === "board" ? "Send it again" : "Take it out"}</button>}
    </div>
  );
  return (
    <section className="a-thread" aria-label={f.head}>
      <div className="a-halt a-first a-behind">
        <i aria-hidden />
        <h3>{f.head}</h3>
        <p>
          {evidence ? <button className="a-link" onClick={() => show({ title: f.head, line: dot(f.line), rs: f.rs.length ? f.rs : undefined, eco: f.eco, t: f.t })}>{f.k} of {f.n} rounds</button> : <span className="a-soft">{dot(f.line)}</span>}
          <button className="a-link a-takeback" onClick={() => chosen.toggle(f.id)}>Drop it</button>
        </p>
      </div>
      {cell("counter", <button className="a-deeper" onClick={() => open("CT", { fact: f.id, read: f.read })} data-tip="Work on it in Counters">{dot(cap(p.read ? say.act || say.say : p.say))}</button>, "", "This is our counter", () => mark("counter", f.id, true), () => mark("counter", f.id, false))}
      {cell(
        "call",
        <>
          <h3><Edit label="The call" value={say.say} on={(v) => say.edit({ say: v })} /></h3>
          {say.to && <p className="a-soft">{say.to} calls it{p.when ? `, ${lower(p.when)}` : ""}</p>}
        </>,
        "Agree on the words", "Approve the call", () => say.edit({ ok: true }), () => say.edit({ ok: false }),
      )}
      {cell("board", done.board ? <p>{p.side === "att" ? "Our five are placed." : "Their rounds are drawn."}</p> : null, p.side === "att" ? "Place our five" : "Draw our attack", "Put it on the Board", () => board(p), () => board(p))}
      {cell("brief", done.brief ? <button className="a-deeper" onClick={() => go("MB")}>One of the things to remember on {set.names.map}.</button> : null, "Show it to the team", "Put it in the brief", () => mark("brief", f.id, true), () => mark("brief", f.id, false))}
    </section>
  );
}
