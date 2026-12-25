"use client";

import { useEffect, useMemo, useState } from "react";
import { usePlaycall } from "./PlaycallContext";
import type { CuePart } from "@/lib/playcall/cues";
import type { MapLeague } from "@/lib/playcall/types";

const cache = new Map<string, Promise<MapLeague>>();

/** The same cues for every other team of the circuit on this map. Loads after the page, since it reads every match on it. */
export function useMapLeague(extra?: CuePart[]): MapLeague | null {
  const { M, reads, map } = usePlaycall();
  const them = M.them.id;
  const body = useMemo(() => {
    const own = (cue: CuePart[]) => cue.length > 0 && cue.every((p) => p.k !== "man" && p.k !== "era");
    const cues = Object.fromEntries(reads.filter((r) => r.side === "att" && own(r.cue)).map((r) => [r.id, r.cue]));
    if (extra && own(extra)) cues.extra = extra;
    return JSON.stringify({ them, map, cues });
  }, [reads, extra, them, map]);
  const [state, setState] = useState<{ body: string; data: MapLeague | null }>({ body: "", data: null });
  useEffect(() => {
    let alive = true;
    let p = cache.get(body);
    if (!p) {
      p = fetch("/api/playcall/league", { method: "POST", headers: { "content-type": "application/json" }, body }).then(async (r) => {
        if (!r.ok) throw new Error(`league ${r.status}`);
        return (await r.json()) as MapLeague;
      });
      cache.set(body, p);
      p.catch(() => cache.delete(body));
    }
    p.then((data) => alive && setState({ body, data }), console.error);
    return () => {
      alive = false;
    };
  }, [body]);
  return state.body === body ? state.data : null;
}
