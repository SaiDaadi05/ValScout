"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useIndex, useLeague, useTeam } from "@/lib/useData";
import type { Index, League, TeamProfile } from "@/lib/types";
import { DEFAULT_FILTERS, type Filters } from "@/lib/filters";

interface MatchState {
  usId: string;
  themId: string;
  setUs: (id: string) => void;
  setThem: (id: string) => void;
  index: Index | undefined;
  us: TeamProfile | undefined;
  them: TeamProfile | undefined;
  league: League | undefined;
  error: string | undefined;
  loading: boolean;
  filters: Filters;
  setFilters: (patch: Partial<Filters>) => void;
  resetFilters: (keys?: readonly (keyof Filters)[]) => void;
}

const Ctx = createContext<MatchState | null>(null);

const DEFAULT_US = "79"; // Cloud9 (VCT Americas)
const DEFAULT_THEM = "96"; // G2 Esports

function stored(key: string, fallback: string) {
  if (typeof window === "undefined") return fallback;
  return window.localStorage.getItem(key) ?? fallback;
}

export function MatchProvider({ children }: { children: React.ReactNode }) {
  // Restore the last matchup chosen on this device.
  const [usId, setUsId] = useState(() => stored("scout.us", DEFAULT_US));
  const [themId, setThemId] = useState(() => stored("scout.them", DEFAULT_THEM));
  const setUs = useCallback((id: string) => {
    setUsId(id);
    window.localStorage.setItem("scout.us", id);
  }, []);
  const [filters, setFiltersState] = useState<Filters>(() => {
    try {
      return { ...DEFAULT_FILTERS, ...JSON.parse(stored("scout.filters", "{}")) };
    } catch {
      return DEFAULT_FILTERS;
    }
  });
  const setFilters = useCallback((patch: Partial<Filters>) => {
    setFiltersState((f) => {
      const next = { ...f, ...patch };
      window.localStorage.setItem("scout.filters", JSON.stringify(next));
      return next;
    });
  }, []);
  const resetFilters = useCallback(
    (keys?: readonly (keyof Filters)[]) => {
      const patch: Partial<Filters> = {};
      for (const k of keys ?? (Object.keys(DEFAULT_FILTERS) as (keyof Filters)[])) (patch as Record<string, unknown>)[k] = DEFAULT_FILTERS[k];
      setFilters(patch);
    },
    [setFilters],
  );
  const setThem = useCallback(
    (id: string) => {
      setThemId(id);
      window.localStorage.setItem("scout.them", id);
      // a player or event of the old opponent means nothing for the new one
      setFilters({ player: "all", event: "all" });
    },
    [setFilters],
  );
  const index = useIndex();
  const us = useTeam(usId);
  const them = useTeam(themId);
  const league = useLeague(them.data?.team.circuit ?? null);
  const value = useMemo<MatchState>(
    () => ({
      usId, themId, setUs, setThem, index: index.data, us: us.data, them: them.data, league: league.data,
      error: index.error ?? them.error ?? us.error,
      loading: index.loading || them.loading || us.loading,
      filters, setFilters, resetFilters,
    }),
    [usId, themId, setUs, setThem, index, us, them, league, filters, setFilters, resetFilters],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMatch() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMatch outside MatchProvider");
  return v;
}
