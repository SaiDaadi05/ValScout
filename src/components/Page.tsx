"use client";

import { useMemo, type ReactNode } from "react";
import { useMatch } from "./MatchContext";
import { pageFor } from "./nav";
import { sameFiltersForUs, scopeOf, type Scope } from "@/lib/filters";
import type { League, TeamProfile } from "@/lib/types";

export interface Ready {
  us: TeamProfile;
  them: TeamProfile;
  league: League | undefined;
  /** the opponent's data under this page's filters */
  scope: Scope;
  /** our team's data under the same filters (no player filter) */
  usScope: Scope;
}

/** Frame for every tab: header with the active filters, then the page body once data has loaded. */
export function Page({ href, title, actions, children }: { href: string; title: (r: Ready) => ReactNode; actions?: ReactNode; children: (r: Ready) => ReactNode }) {
  const page = pageFor(href);
  const { us, them, league, error, loading, filters } = useMatch();
  const scope = useMemo(() => (them ? scopeOf(them, filters, page.filters, { singleMap: page.singleMap }) : null), [them, filters, page]);
  const usScope = useMemo(() => (us ? scopeOf(us, filters, sameFiltersForUs(page.filters), { singleMap: page.singleMap, forUs: true }) : null), [us, filters, page]);
  const ready = us && them && scope && usScope ? { us, them, league, scope, usScope } : null;
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 pb-24 pt-5 sm:px-6 lg:pb-12">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-slate-950">{ready ? title(ready) : page.title}</h1>
          {ready && page.filters.length > 0 && (
            <>
              {ready.scope.labels.map((l) => (
                <span key={l} className="rounded-full border border-sky-400/40 bg-sky-400/10 px-3 py-1 text-[12.5px] font-semibold text-sky-200">
                  {l}
                </span>
              ))}
              <span className="glass rounded-full px-3 py-1 text-[12.5px] font-medium text-slate-500">
                {ready.scope.rounds.length.toLocaleString()} rounds · {ready.scope.games.length} maps
              </span>
            </>
          )}
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {ready && !ready.scope.linked && ready.scope.narrowed && <span className="text-[12.5px] text-amber-900">Run npm run pipeline again so the maps follow these filters.</span>}
      </header>
      {error === "missing" ? (
        <MissingData />
      ) : error ? (
        <div className="rounded-xl bg-rose-50 p-4 text-rose-800">Could not load data: {error}</div>
      ) : !ready || loading ? (
        <Loading />
      ) : ready.scope.rounds.length === 0 && page.filters.length > 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-slate-500">No rounds match these filters.</div>
      ) : (
        children(ready)
      )}
    </div>
  );
}

function Loading() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-44 animate-pulse rounded-2xl bg-panel" />
      ))}
    </div>
  );
}

function MissingData() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-6">
      <h2 className="font-display text-lg font-bold text-amber-900">Scouting data has not been built yet</h2>
      <p className="text-amber-900">
        The GRID match data is licensed for the hackathon and is never stored in this repository. Build it locally:
      </p>
      <pre className="overflow-x-auto rounded-lg bg-canvas p-4 text-sm text-slate-800">
        {`git clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter ../stl-hackathon-2026-grid-starter
pip install -r pipeline/requirements.txt
npm run pipeline`}
      </pre>
    </div>
  );
}
