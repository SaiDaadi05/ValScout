"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useMatch } from "./MatchContext";
import { pageFor, SECTIONS } from "./nav";
import { FilterPanel } from "./FilterPanel";
import { CoachPanel } from "./CoachPanel";
import { Icon } from "./ui";
import { ACCENT, THEM_COLOR, US_COLOR } from "@/lib/format";
import { DATA_VERSION, type TeamMeta } from "@/lib/types";

function TeamSelect({ value, onChange, teams, label, color }: { value: string; onChange: (v: string) => void; teams: TeamMeta[]; label: string; color: string }) {
  const vct = teams.filter((t) => t.circuit === "vct");
  const gc = teams.filter((t) => t.circuit === "gc");
  const cur = teams.find((t) => t.id === value);
  return (
    <label className="group relative flex min-w-0 cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition-colors hover:bg-slate-100" title={cur ? `${label}: ${cur.name}, ${cur.maps} maps scouted` : label}>
      <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full text-[11px] font-extrabold" style={{ background: `${color}26`, color, boxShadow: `inset 0 0 0 1px ${color}66` }}>
        {(cur?.name ?? "?").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color }}>
          {label}
        </span>
        <span className="max-w-[9.5rem] truncate text-[14px] font-bold text-slate-950">{cur?.name ?? "Pick a team"}</span>
      </span>
      <span className="text-slate-400 group-hover:text-slate-700">
        <Icon name="chevron" size={14} />
      </span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
        <optgroup label="VCT Americas and Masters">
          {vct.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.maps} maps)
            </option>
          ))}
        </optgroup>
        <optgroup label="Game Changers">
          {gc.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.maps} maps)
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}

/** Top bar: logo, the four sections as pills, the matchup and Ask AI. */
function TopBar({ onCoach, coachOpen }: { onCoach: () => void; coachOpen: boolean }) {
  const path = usePathname();
  const page = pageFor(path);
  const { index, usId, themId, setUs, setThem } = useMatch();
  const teams = index?.teams ?? [];
  return (
    <header className="sticky top-0 z-50 flex h-16 items-center gap-3 border-b border-edge bg-rail px-3 sm:gap-4 sm:px-5">
      <Link href="/plan" aria-label="ValC9Scout home" className="flex flex-none items-center gap-2.5">
        <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden>
          <path d="M3 20L12 3l9 17h-5l-4-8-4 8z" fill="none" stroke={ACCENT} strokeWidth="2.2" strokeLinejoin="round" />
        </svg>
        <span className="hidden text-[18px] font-extrabold tracking-tight text-slate-950 xl:inline">ValC9Scout</span>
      </Link>
      <span className="hidden h-7 w-px bg-edge xl:block" />
      <nav aria-label="Sections" className="scroll-thin flex min-w-0 gap-1 overflow-x-auto">
        {SECTIONS.map((s) => {
          const on = page.section.key === s.key;
          return (
            <Link
              key={s.key}
              href={s.pages[0].href}
              aria-current={on ? "page" : undefined}
              className={`flex flex-none items-center gap-2 rounded-full px-3.5 py-2 text-[14px] font-semibold transition-colors ${on ? "bg-sky-400/15 text-slate-950 shadow-[inset_0_0_0_1px_rgba(56,189,248,.45)]" : "text-slate-400 hover:bg-slate-100 hover:text-slate-800"}`}
            >
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: on ? ACCENT : "#3B4E66" }} />
              {s.label}
            </Link>
          );
        })}
      </nav>
      <div className="flex-1" />
      <section aria-label="Matchup" className="glass hidden items-center gap-1 rounded-full p-1 md:flex">
        <TeamSelect label="Your team" value={usId} onChange={setUs} teams={teams} color={US_COLOR} />
        <span className="px-1 text-[12px] font-bold text-slate-400">vs</span>
        <TeamSelect label="Scouting" value={themId} onChange={setThem} teams={teams} color={THEM_COLOR} />
      </section>
      <button
        onClick={onCoach}
        aria-pressed={coachOpen}
        className={`flex flex-none items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-extrabold transition-colors ${coachOpen ? "bg-slate-200 text-slate-950 shadow-[inset_0_0_0_1px_rgba(56,189,248,.6)]" : "bg-sky-300 text-[#04131E] shadow-[0_6px_22px_rgba(56,189,248,.35)] hover:bg-sky-200"}`}
      >
        <Icon name="spark" size={16} /> Ask AI
      </button>
    </header>
  );
}

/** Side rail: the pages of the current section, each with an icon and a label. */
function Rail() {
  const path = usePathname();
  const page = pageFor(path);
  return (
    <nav aria-label={page.section.label} className="sticky top-16 z-30 flex h-[calc(100vh-4rem)] w-[84px] flex-none flex-col items-center py-4">
      <div className="glass flex w-[70px] flex-col items-center gap-1 rounded-2xl p-1.5">
        {page.section.pages.map((p) => {
          const on = p.href === page.href;
          return (
            <Link
              key={p.href}
              href={p.href}
              aria-current={on ? "page" : undefined}
              className={`flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center text-[11.5px] font-semibold leading-tight transition-colors ${on ? "bg-sky-400/20 text-slate-950 shadow-[inset_0_0_0_1px_rgba(56,189,248,.5)]" : "text-slate-400 hover:bg-slate-100 hover:text-slate-800"}`}
            >
              <span style={on ? { color: ACCENT } : undefined}>
                <Icon name={p.icon} size={20} />
              </span>
              {p.short ?? p.title}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const page = pageFor(path);
  const { index, usId, themId, setUs, setThem, coachOpen, setCoachOpen } = useMatch();
  const [sideOpen, setSideOpen] = useState(false);
  const teams = index?.teams ?? [];
  const print = path === "/brief";
  const hasFilters = page.filters.length > 0 && !print;
  return (
    <div className="min-h-screen text-slate-800">
      <TopBar onCoach={() => setCoachOpen(!coachOpen)} coachOpen={coachOpen} />
      <div className="flex">
        <Rail />

        {!print && (
          <button
            className="fixed bottom-4 left-24 z-40 flex items-center gap-1.5 rounded-full bg-sky-300 px-4 py-2.5 text-[13px] font-bold text-[#04131E] shadow-lg lg:hidden"
            onClick={() => setSideOpen((o) => !o)}
            aria-expanded={sideOpen}
          >
            <Icon name={sideOpen ? "x" : "filter"} size={15} /> {sideOpen ? "Close" : hasFilters ? "Matchup and filters" : "Matchup"}
          </button>
        )}

        {!print && (
          <aside
            aria-label="Matchup and filters"
            className={`scroll-thin fixed bottom-0 left-[84px] top-16 z-30 w-[264px] flex-none overflow-y-auto py-4 pr-3 transition-transform lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:translate-x-0 ${sideOpen ? "translate-x-0" : "-translate-x-[calc(100%+84px)]"} ${hasFilters ? "" : "lg:hidden"}`}
          >
            <div className="flex flex-col gap-5 rounded-2xl border border-edge bg-[#0a131f]/95 p-4 backdrop-blur-xl lg:bg-panel">
              <section aria-label="Matchup" className="flex flex-col gap-1.5 md:hidden">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Matchup</span>
                <TeamSelect label="Your team" value={usId} onChange={setUs} teams={teams} color={US_COLOR} />
                <TeamSelect label="Scouting" value={themId} onChange={setThem} teams={teams} color={THEM_COLOR} />
              </section>
              {hasFilters ? <FilterPanel page={page} /> : <span className="text-[13px] text-slate-400">This page has no filters.</span>}
            </div>
          </aside>
        )}

        <main className="min-w-0 flex-1">
          <StaleData />
          {children}
        </main>

        {coachOpen && !print && (
          <aside aria-label="Coach AI" className="fixed bottom-0 right-0 top-16 z-40 w-[360px] max-w-[92vw] border-l border-edge bg-[#0a131f]/95 shadow-2xl backdrop-blur-xl 2xl:sticky 2xl:top-16 2xl:h-[calc(100vh-4rem)] 2xl:shadow-none">
            <CoachPanel page={page} onClose={() => setCoachOpen(false)} />
          </aside>
        )}
      </div>
    </div>
  );
}

/** Shown when data/generated was built by an older pipeline than this app expects. */
function StaleData() {
  const { index } = useMatch();
  if (!index || (index.dataVersion ?? 1) >= DATA_VERSION) return null;
  return (
    <div role="alert" className="mx-6 mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-sky-400/40 bg-sky-400/10 px-4 py-3 backdrop-blur text-[13.5px] text-slate-800">
      <b className="text-sky-300">Your data is out of date.</b>
      <span>Player movement, round replays and duel paths need a rebuild. Stop the app, run</span>
      <code className="rounded bg-canvas px-1.5 py-0.5 text-[12.5px] text-slate-950">npm run pipeline</code>
      <span>(about 10 minutes the first time), then start it again.</span>
    </div>
  );
}
