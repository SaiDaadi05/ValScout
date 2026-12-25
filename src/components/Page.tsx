"use client";

import { useMemo, type ReactNode } from "react";
import { useMatch } from "./MatchContext";
import { pageFor } from "./nav";
import { TextLink } from "./ui";
import { plural } from "@/lib/format";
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
export function Page({
  href,
  title,
  actions,
  children,
}: {
  href: string;
  title: (r: Ready) => ReactNode;
  actions?: ReactNode;
  children: (r: Ready) => ReactNode;
}) {
  const page = pageFor(href);
  const parent = page.parent ? pageFor(page.parent) : null;
  const { us, them, league, error, loading, filters } = useMatch();
  const scope = useMemo(() => (them ? scopeOf(them, filters, page.filters, { singleMap: page.singleMap }) : null), [them, filters, page]);
  const usScope = useMemo(
    () => (us ? scopeOf(us, filters, sameFiltersForUs(page.filters), { singleMap: page.singleMap, forUs: true }) : null),
    [us, filters, page],
  );
  const ready = us && them && scope && usScope ? { us, them, league, scope, usScope } : null;
  return (
    <div className="flex flex-col gap-7 px-4 pb-16 pt-6 sm:px-8">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.03em] text-slate-950">{ready ? title(ready) : page.title}</h1>
          {ready && page.filters.length > 0 && (
            <span className="self-end pb-1.5 text-[0.875rem] text-slate-400">
              {[...ready.scope.labels, `${ready.scope.rounds.length.toLocaleString()} rounds`, plural(ready.scope.games.length, "map")].join(", ")}
            </span>
          )}
          {(actions || parent) && (
            <div className="no-print ml-auto flex flex-wrap items-center gap-4">
              {actions}
              {parent && <TextLink href={parent.href}>Back to {parent.title}</TextLink>}
            </div>
          )}
        </div>
        {ready && !ready.scope.linked && ready.scope.narrowed && (
          <span className="text-[0.7812rem] text-slate-500">Run npm run pipeline again so the maps follow these filters.</span>
        )}
      </header>
      {error === "missing" ? (
        <MissingData />
      ) : error ? (
        <div className="border-t border-edge pt-4 text-rose-700">Could not load data: {error}</div>
      ) : !ready || loading ? (
        <Loading />
      ) : ready.scope.rounds.length === 0 && page.filters.length > 0 ? (
        <div className="border-t border-edge py-10 text-slate-500">No rounds match these filters.</div>
      ) : (
        children(ready)
      )}
    </div>
  );
}

function Loading() {
  return (
    <p role="status" className="border-t border-edge pt-4 text-slate-400">
      Loading
    </p>
  );
}

function MissingData() {
  return (
    <div className="flex flex-col gap-3 max-w-[80ch] border-t border-edge pt-4">
      <h2 className="text-[1.0625rem] font-semibold text-slate-950">Scouting data has not been built yet</h2>
      <p className="text-slate-600">The GRID match data is licensed for the hackathon and is never stored in this repository. Build it locally:</p>
      <pre className="overflow-x-auto rounded-lg bg-slate-50 p-4 text-sm text-slate-800">
        {`git clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter ../stl-hackathon-2026-grid-starter
pip install -r pipeline/requirements.txt
npm run pipeline`}
      </pre>
    </div>
  );
}
