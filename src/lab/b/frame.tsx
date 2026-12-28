"use client";

/** The briefing: one question a page, its answer beside it, one large picture, and a row of chapters to move through. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { Fit, Icon, ReplayMap, RoundClock, RoundRows, RoundsFilter, useReplay, useRoundText } from "../kit";
import { inOrder, type Group } from "../facts";

export interface Chapter {
  key: string;
  /** what the chapter is about, in one or two words */
  name: string;
  /** its answer, short enough to sit in the row of chapters */
  short: string;
  view: ReactNode;
}

const Show = createContext<(g: Group) => void>(() => {});
/** Opens the rounds behind a number, on top of the chapter. */
export const useShow = () => useContext(Show);

export function Briefing({ chapters, start }: { chapters: Chapter[]; start?: string | null }) {
  const [key, setKey] = useState(start ?? chapters[0].key);
  const [group, setGroup] = useState<Group | null>(null);
  const at = Math.max(
    0,
    chapters.findIndex((c) => c.key === key),
  );
  const move = useCallback((d: number) => setKey(chapters[Math.max(0, Math.min(chapters.length - 1, at + d))].key), [chapters, at]);
  const close = useCallback(() => setGroup(null), []);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      // sliders use the arrow keys themselves
      if (group || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [move, group]);
  return (
    <Show.Provider value={setGroup}>
      <div className="b-brief">
        <section className="b-slide" key={chapters[at].key} aria-label={chapters[at].name}>
          {chapters[at].view}
        </section>
        <nav className="b-chapters" aria-label="Chapters">
          <button className="b-step-to" onClick={() => move(-1)} disabled={at === 0} aria-label="Previous question">
            <Icon name="left" size={1.25} />
          </button>
          {chapters.map((c, i) => (
            <button key={c.key} className="b-chapter" aria-current={i === at ? "step" : undefined} onClick={() => setKey(c.key)}>
              <b>{c.name}</b>
              <span>{c.short}</span>
            </button>
          ))}
          <button className="b-step-to" onClick={() => move(1)} disabled={at === chapters.length - 1} aria-label="Next question">
            <Icon name="right" size={1.25} />
          </button>
        </nav>
        {group && <Drawer key={group.title} g={group} close={close} />}
      </div>
    </Show.Provider>
  );
}

/** One chapter: the question, its answer in the same size, the picture, and one line about what is picked in it. */
export function Slide({
  question,
  answer,
  tools,
  children,
  note,
  link,
  rounds,
}: {
  question: string;
  answer: string;
  tools?: ReactNode;
  children: ReactNode;
  note?: ReactNode;
  /** a related finding on another page */
  link?: ReactNode;
  rounds?: Group | null;
}) {
  return (
    <>
      <header>
        <h1>
          <span>{question}</span>
          {answer}
        </h1>
        <div className="b-head-side">
          <RoundsFilter />
          {tools}
        </div>
      </header>
      <div className="b-picture">{children}</div>
      <footer>
        <p>{note}</p>
        {link}
        {rounds && rounds.rs.length > 0 && <ShowRounds g={rounds} />}
      </footer>
    </>
  );
}

export function ShowRounds({ g, children }: { g: Group; children?: ReactNode }) {
  const show = useShow();
  return (
    <button className="more" onClick={() => show(g)}>
      <Icon name="rounds" />
      {children ?? (g.rs.length === 1 ? "Watch this round" : `Show these ${g.rs.length} rounds`)}
    </button>
  );
}

export function LinkTo({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button className="more" onClick={onClick}>
      {children}
      <Icon name="right" size={0.875} />
    </button>
  );
}

// ---------------------------------------------------------------- the rounds behind it
function Drawer({ g, close }: { g: Group; close: () => void }) {
  const sorted = useMemo(() => inOrder(g), [g]);
  const [r, setR] = useState<Round>(sorted[0]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // the keyboard stays in the drawer, and goes back to where it was when the drawer closes
    const before = document.activeElement as HTMLElement | null;
    const press = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab" || !ref.current) return;
      const all = [...ref.current.querySelectorAll<HTMLElement>("button:not(:disabled), input")];
      const [first, last] = [all[0], all[all.length - 1]];
      const inside = all.includes(document.activeElement as HTMLElement);
      const to = e.shiftKey ? (document.activeElement === first || !inside ? last : null) : document.activeElement === last || !inside ? first : null;
      if (!to) return;
      e.preventDefault();
      to.focus();
    };
    window.addEventListener("keydown", press);
    ref.current?.focus();
    return () => {
      window.removeEventListener("keydown", press);
      before?.focus();
    };
  }, [close]);
  const hits = g.rs.filter(g.hit).length;
  return (
    <div className="b-drawer-back" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="b-drawer" role="dialog" aria-label={g.title} tabIndex={-1} ref={ref}>
        <header>
          <div>
            <h2>{g.title}</h2>
            <p className="soft">{hits === g.rs.length ? plural(g.rs.length, "round") : `Pink: ${g.means}, ${hits} of ${g.rs.length}`}</p>
          </div>
          <button className="b-close" onClick={close} aria-label="Close the rounds">
            <Icon name="close" size={1.25} />
          </button>
        </header>
        <div className="b-drawer-list scroll">
          <RoundRows g={g} first={12} selected={r.id} onPick={setR} />
        </div>
        <Watch key={r.id} r={r} from={Math.max(0, g.at(r) - 4)} />
      </div>
    </div>
  );
}

function Watch({ r, from }: { r: Round; from: number }) {
  const p = useReplay(r, Math.min(from, r.dur));
  const x = useRoundText()(r);
  return (
    <div className="b-watch">
      <h3>
        {x.match}, round {x.round}. <span>{`${x.end}. ${x.won}`}</span>
      </h3>
      <Fit>{(w, h) => <ReplayMap r={r} t={p.t} w={w} h={h} size={1} />}</Fit>
      <RoundClock r={r} p={p} />
    </div>
  );
}

/** Stands in for a page when the choice of rounds leaves none. */
export function NoRounds({ name, question }: { name: string; question: string }) {
  const view = (
    <Slide question={question} answer="No rounds are left to count.">
      <p className="lab-wait">Pick other rounds at the top right.</p>
    </Slide>
  );
  return <Briefing chapters={[{ key: "none", name, short: "No rounds", view }]} />;
}
