"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { EVERY_ROUND } from "@/lib/playcall/engine";
import { day, span } from "@/lib/playcall/math";
import { useFilm } from "./Film";
import { StageProvider, Walk, type Evidence } from "./kit";
import { OURS, PAGE_NAME, pageOf, THEIRS, type PageKey } from "./names";
import { Proof } from "./Proof";
import { cx, useKeys } from "./ui/base";

/** What stays around every page: its neighbors, the side, which rounds count, and the sheet with the rounds behind a number. */
export function Frame({ children }: { children: ReactNode }) {
  const { M, T, U, place, back, from, side, setSide, all, att, def, filter, set } = useFilm();
  const [open, setOpen] = useState(false);
  const [proof, setProof] = useState<Evidence | null>(null);
  const [quietAt, setQuietAt] = useState<PageKey | null>(null);
  const quiet = quietAt === place.page;
  const show = useCallback((e: Evidence) => setProof(e), []);
  const setQuiet = useCallback((on: boolean) => setQuietAt(on ? place.page : null), [place.page]);
  const value = useMemo(() => ({ show, quiet, setQuiet }), [show, quiet, setQuiet]);
  const close = useCallback(() => (setOpen(false), setProof(null)), []);
  const up = open || proof;
  const ref = useKeys((k) => {
    if (k === "Escape" && up) return (close(), true);
  });
  const at = `${place.page}${JSON.stringify(place.params)}`;
  const [seen, keep] = useState(at);
  // the sheet of rounds someone left through opens again when they come back
  const [left, setLeft] = useState<{ at: string; e: Evidence } | null>(null);
  const [returning, setReturning] = useState(false);
  if (seen !== at) {
    keep(at);
    if (proof) setLeft({ at: seen, e: proof });
    if (up) close();
    if (returning) {
      setReturning(false);
      if (left?.at === at) setProof(left.e);
    }
  }
  const ours = OURS.includes(place.page);
  const link = (p: PageKey) => (
    <Link key={p} href={pageOf(p).href} aria-current={place.page === p ? "page" : undefined} data-tip={place.page === p ? undefined : `${PAGE_NAME[p]}|${pageOf(p).question}`}>
      {PAGE_NAME[p]}
    </Link>
  );
  const filtered = JSON.stringify(filter) !== JSON.stringify(EVERY_ROUND);
  const counted = place.page === "MB" ? all : side === "att" ? att : def;
  // when the counted rounds were played, so that a past season never reads as this week
  const played = useMemo(() => span([...new Set(counted.map((r) => r.g))].map((g) => M.them.games[g].date)), [counted, M]);
  return (
    <StageProvider value={value}>
      <div ref={ref} className={cx("a-root", quiet && "a-quiet", from && !quiet && "a-came")}>
        <header className="a-top no-print" inert={quiet}>
          <nav aria-label={ours ? "Our answer" : `About ${T}`}>
            <span className={cx("a-team", ours ? "a-us" : "a-them")}>{ours ? U : T}</span>
            {(ours ? OURS : THEIRS).flatMap((p) => (p === "MB" ? [<Link key="board" href="/coach" data-tip="Board|Draw it, move it, play it">Board</Link>, link(p)] : [link(p)]))}
          </nav>
          <div className="a-right">
            {place.page !== "MB" && place.page !== "MV" && <Walk label="Side" className="a-side" value={side} onPick={setSide} items={[{ key: "att", name: ours ? "We defend" : "They attack" }, { key: "def", name: ours ? "We attack" : "They defend" }]} />}
            <button className={cx("a-count", filtered && "a-on")} data-tip="Which rounds count|Matches, their buy, the Operator, the opponent" aria-expanded={open} onClick={() => setOpen(!open)}>
              {place.page === "MV" ? "More filters" : `${counted.length} rounds${played && `, ${played}`}${filtered ? ", filtered" : ""}`}
            </button>
          </div>
        </header>
        {from && !quiet && (
          <button className="a-back no-print" onClick={() => (setReturning(true), back())}>
            <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden><path d="M7 1L3 5l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
            Back to {PAGE_NAME[from]}
          </button>
        )}
        {set.missing && !quiet && <p className="a-lacks no-print">Agent pictures, guns and credits have not been made yet. Run <code>npm run loadouts</code> once and reload.</p>}
        <main className="a-stage" inert={!!up}>{children}</main>
        {open && <WhichRounds close={close} total={all.length} />}
        {proof && <Proof e={proof} close={close} />}
      </div>
    </StageProvider>
  );
}

function WhichRounds({ close, total }: { close: () => void; total: number }) {
  const { M, filter, setFilter, T } = useFilm();
  const since = M.them.since;
  const group = <K extends string>(name: string, value: K, items: [K, string][], on: (k: K) => void) => (
    <div className="a-choice" role="group" aria-label={name}>
      <span>{name}</span>
      <div>{items.map(([k, text]) => <button key={k} aria-pressed={k === value} onClick={() => on(k)}>{text}</button>)}</div>
    </div>
  );
  return (
    <section className="a-over a-small" aria-label="Which rounds count">
      <button className="a-x" onClick={close}>Close</button>
      <h2>{total} rounds count now</h2>
      {since && group("When", filter.era, [["all", "The whole season"], ["now", since.label], ["old", since.before]], (era) => setFilter({ era }))}
      {group("Their buy", filter.buy, [["all", "Any"], ["full", "Full buy"], ["half", "Half buy or less"], ["pistol", "Pistol"]], (buy) => setFilter({ buy }))}
      {group("Operator", filter.op, [["all", "With or without"], ["with", "With one"], ["without", "Without"]], (op) => setFilter({ op }))}
      {group("Against", filter.opp, [["all", "Everyone"], ...M.them.games.map((g, i): [string, string] => [String(i), `${g.opp}, ${day(g.date)}`])], (opp) => setFilter({ opp }))}
      <p className="a-soft">Season numbers and money on every map keep counting all matches of {T}, and say so.</p>
      {[filter.era, filter.buy, filter.op, filter.opp].some((x) => x !== "all") && <button className="a-link" onClick={() => setFilter(EVERY_ROUND)}>Count every round again</button>}
    </section>
  );
}
