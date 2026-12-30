"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { useMatch } from "./MatchContext";
import { deeper, pageFor, SECTIONS } from "./nav";
import { FilterPanel } from "./FilterPanel";
import { CoachPanel } from "./CoachPanel";
import { BottomBar } from "./playcall/BottomBar";
import { Evidence } from "./playcall/Evidence";
import { Chevron, Seg, Tip } from "./playcall/kit";
import { MatchPicker } from "./playcall/MatchPicker";
import { desk } from "./board/desk";
import { useStore } from "./board/store";
import { useFrame } from "./playcall/PlaycallContext";
import { TreeReading } from "./playcall/pages/operator/tree/TreeBars";
import { Narrow, useZoomedIn } from "./playcall/Narrow";
import { Present } from "./playcall/Present";
import { ScaledBar, Stage, useFrameScale } from "./playcall/Stage";
import { ACCENT } from "@/lib/format";
import { shortTeam } from "@/lib/playcall/names";
import { DATA_VERSION } from "@/lib/types";

type Page = ReturnType<typeof pageFor>;

const FilmStage = dynamic(() => import("./film/FilmStage").then((m) => m.FilmStage));

/** Top bar: the matchup, the sections, the pages of the open one, their side, Present and Ask AI. */
function TopBar({ page }: { page: Page }) {
  const { us, them, coachOpen, setCoachOpen } = useMatch();
  const { side, setSide, engine, present } = useFrame();
  const board = page.href === "/coach";
  const name = engine?.M.them.name ?? (them ? shortTeam(them.team.name) : "They");
  const at = page.parent ?? page.href;
  // a long name would push the pages out of the bar
  const who = name.length > 9 ? "They" : name;
  // the page links of a section and long team names take the room of the full section names
  const teams = [us, them].reduce((n, t) => n + (t ? shortTeam(t.team.name).length : 0), 0);
  const tabs = !deeper(page.section).length;
  const full = !tabs && teams <= 18;
  return (
    <>
      <Link href="/overview" className="logo" aria-label="ValC9Scout home">
        <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden>
          <path d="M3 20L12 3l9 17h-5l-4-8-4 8z" fill="none" stroke={ACCENT} strokeWidth="2.2" strokeLinejoin="round" />
        </svg>
        ValC9Scout
      </Link>
      <MatchPicker page={page} />
      <nav aria-label="Pages">
        <div className="steps-nav">
          {SECTIONS.map((s) => {
            const on = s.key === page.section.key;
            return (
              <Fragment key={s.key}>
                <Link href={s.pages[0].href} className={on ? "step on" : "step"} data-tip={s.about && !on ? `${s.label}|${s.about}` : undefined}>
                  {full ? s.label : (s.short ?? s.label)}
                </Link>
                {on && deeper(s).length > 0 && <MorePages key={page.href} page={page} />}
              </Fragment>
            );
          })}
        </div>
        {tabs && page.screen !== "film" && (
          <div className="pages-nav">
            {page.section.pages
              .filter((p) => !p.parent)
              .map((p) => (
                <Link key={p.href} href={p.href} className={p.href === at ? "page-link on" : "page-link"} aria-current={p.href === at ? "page" : undefined}>
                  {p.title}
                </Link>
              ))}
          </div>
        )}
      </nav>
      {page.sides && page.screen !== "film" && (
        <Seg
          label="Side"
          value={side}
          on={setSide}
          options={[
            ["att", `${who} attack`],
            ["def", `${who} defend`],
          ]}
        />
      )}
      {page.href === "/operator/map" && <TreeReading />}
      {(engine || board) && (
        <button className="act" onClick={() => (board ? desk.ui.patch({ over: "present" }) : present(true))}>
          Present
        </button>
      )}
      <button className="ask" aria-pressed={coachOpen} onClick={() => setCoachOpen(!coachOpen)}>
        Ask AI
      </button>
    </>
  );
}

/** The pages behind the open section, one line each. */
function MorePages({ page }: { page: Page }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);
  const [first] = page.section.pages;
  return (
    <div className="more-pages" ref={ref}>
      <button aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}>
        More
        <Chevron />
      </button>
      {open && (
        <div>
          {[first, ...deeper(page.section)].map((p) => (
            <Link key={p.href} href={p.href} aria-current={p.href === page.href ? "page" : undefined} onClick={() => setOpen(false)}>
              <b>{p.title}</b>
              <span>{p.about}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const page = pageFor(usePathname());
  const { coachOpen, setCoachOpen } = useMatch();
  const { engine, evidence, close, presenting, present } = useFrame();
  const [filtersOn, setFiltersOn] = useState<string | null>(null);
  const filtersOpen = filtersOn === page.href;
  // somebody asked for the full page in a window too narrow for it
  const [asked, setAsked] = useState(false);
  // or zoomed in until it became too narrow: they want the page larger, not gone
  const zoomedIn = useZoomedIn();
  const anyway = asked || zoomedIn;
  const { slim, low } = useFrameScale();
  // the board can take the whole window
  const alone = useStore(desk.ui, (u) => u.full) && page.href === "/coach";
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target instanceof HTMLElement && (e.target.isContentEditable || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)))) return;
      if (evidence) close();
      setFiltersOn(null);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [evidence, close]);
  return (
    <div className={`app${anyway ? " anyway" : ""}${slim || low ? " cramped" : ""}`}>
      {!alone && (
        <ScaledBar height="header">
          {(style) => (
            <header className={page.screen === "film" ? "pc app-head on-film" : "pc app-head"} style={style}>
              <TopBar page={page} />
            </header>
          )}
        </ScaledBar>
      )}
      {page.href !== "/coach" && <StaleData page={page} />}
      <div className="app-main">
        <main className="app-page">
          {page.screen === "map" ? (
            <Stage whole={page.href === "/coach"} overlay={engine && evidence && <Evidence key={evidence.title} e={evidence} close={close} />}>{children}</Stage>
          ) : page.screen === "film" ? (
            <Suspense>
              <FilmStage>{children}</FilmStage>
            </Suspense>
          ) : page.screen === "whole" || page.screen === "rounds" ? (
            children
          ) : (
            <div className="app-scroll text-slate-800">{children}</div>
          )}
          {filtersOpen && page.screen === "scroll" && page.filters.length > 0 && (
            <section className="filter-pop" aria-label="Filters">
              <FilterPanel page={page} />
            </section>
          )}
        </main>
        {coachOpen && (
          <aside aria-label="Coach AI" className="app-ai">
            <CoachPanel page={page} onClose={() => setCoachOpen(false)} />
          </aside>
        )}
      </div>
      {page.screen !== "film" && (
        <ScaledBar height="footer">
          {(style) => (
            <footer className="pc app-foot" style={style}>
              <BottomBar page={page} filtersOpen={filtersOpen} setFiltersOpen={(o) => setFiltersOn(o ? page.href : null)} />
            </footer>
          )}
        </ScaledBar>
      )}
      {presenting && engine && page.href !== "/operator" && <Present close={() => present(false)} />}
      <Tip />
      <Narrow brief={page.href === "/brief"} showAnyway={() => setAsked(true)} />
    </div>
  );
}

/** Shown when data/generated was built by an older pipeline than this app expects. */
function StaleData({ page }: { page: Page }) {
  const { index } = useMatch();
  const { recorded } = useFrame();
  if (!index) return null;
  if ((index.dataVersion ?? 1) >= DATA_VERSION)
    return recorded || !["map", "rounds", "film"].includes(page.screen) ? null : (
      <div role="status" className="no-print mx-8 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8438rem] text-slate-500">
        <span>Many positions here are estimated. For the recorded ones, run this once:</span>
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[0.7812rem] text-slate-950">npm run positions</code>
      </div>
    );
  return (
    <div
      role="alert"
      className="no-print mx-6 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-sky-400/40 bg-sky-400/10 px-4 py-2.5 text-[0.8438rem] text-slate-800"
    >
      <b className="text-sky-300">Your data is out of date.</b>
      <span>Player movement, round replays and duel paths need a rebuild. Stop the app, run</span>
      <code className="rounded bg-canvas px-1.5 py-0.5 text-[0.7812rem] text-slate-950">npm run pipeline</code>
      <span>(about 10 minutes the first time), then start it again.</span>
    </div>
  );
}
