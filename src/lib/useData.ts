"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { Index, League, MapMeta, Replay, TeamPatterns, TeamProfile, } from "./types";

const cache = new Map<string, Promise<unknown>>();

function load<T>(rel: string): Promise<T> {
  if (!cache.has(rel)) {
    cache.set(
      rel,
      fetch(rel.startsWith("/") ? rel : `/api/data/${rel}`)
        .then(async (r) => {
          if (!r.ok) throw new Error(r.status === 404 ? "missing" : `HTTP ${r.status}`);
          return r.json();
        })
        // no failure is kept, whether the network, the status or the body was at fault, so the next page asks again
        .catch((e) => {
          cache.delete(rel);
          throw e;
        }),
    );
  }
  return cache.get(rel) as Promise<T>;
}

export interface Loaded<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
}

/** Asks again when the page changes, because the providers in the layout stay mounted: what loaded comes from the cache, what failed is fetched anew. */
export function useJson<T>(rel: string | null): Loaded<T> {
  const path = usePathname();
  const [state, setState] = useState<{ rel: string | null; data?: T; error?: string }>({ rel: null });
  useEffect(() => {
    if (!rel) return;
    let alive = true;
    load<T>(rel).then(
      // the same answer keeps the same state, so changing page does not draw everything a second time
      (data) => alive && setState((s) => (s.rel === rel && s.data === data ? s : { rel, data })),
      (e: Error) => alive && setState((s) => (s.rel === rel && s.error === e.message ? s : { rel, error: e.message })),
    );
    return () => {
      alive = false;
    };
  }, [rel, path]);
  const fresh = state.rel === rel;
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : undefined, loading: !!rel && !fresh };
}

export const useIndex = () => useJson<Index>("index.json");
export const useTeam = (id: string | null) => useJson<TeamProfile>(id ? `teams/${id}.json` : null);
export const useLeague = (circuit: string | null) => useJson<League>(circuit ? `league/${circuit}.json` : null);
export const useMapMeta = (map: string | null) => useJson<MapMeta>(map ? `maps/${map}.json` : null);
export const useReplay = (gid: string | null) => useJson<Replay>(gid ? `games/${gid}.json` : null);
export const usePatterns = (team: string | null) => useJson<TeamPatterns>(team ? `patterns/${team}.json` : null);
export const mapImage = (map: string) => `/api/data/maps/${map}.png`;
