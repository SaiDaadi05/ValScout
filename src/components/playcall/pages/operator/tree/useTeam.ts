import { useEffect, useState } from "react";
import type { MapPart, Team, TeamHead } from "@/lib/operator/tree/types";

const ask = async <T>(q: string): Promise<T> => {
  const r = await fetch(`/api/operator/tree?${q}`);
  if (!r.ok) throw new Error(r.status === 404 ? "missing" : `HTTP ${r.status}`);
  return r.json() as Promise<T>;
};

interface Job {
  done: number;
  of: number;
  team: Team | null;
  error: string | null;
  told: Set<() => void>;
}
const jobs = new Map<string, Job>();

/** A team with all its maps. The open map comes first, then the rest, two at a time so other pages can still ask for theirs. */
function load(id: string, us: string, first: string | undefined): Job {
  const key = `${id}|${us}`;
  const had = jobs.get(key);
  if (had) return had;
  const job: Job = { done: 0, of: 0, team: null, error: null, told: new Set() };
  jobs.set(key, job);
  const tell = () => job.told.forEach((f) => f());
  void (async () => {
    try {
      const head = await ask<TeamHead>(`team=${id}&us=${us}`);
      const parts: (MapPart | null)[] = head.maps.map(() => null);
      job.of = parts.length;
      tell();
      const order = head.maps.map((_, i) => i).sort((a, b) => +(head.maps[b] === first) - +(head.maps[a] === first));
      const work = async () => {
        for (let i = order.shift(); i !== undefined; i = order.shift()) {
          parts[i] = await ask<MapPart>(`team=${id}&us=${us}&map=${head.maps[i]}`);
          job.done++;
          tell();
        }
      };
      await Promise.all([work(), work()]);
      job.team = { ...head, maps: parts.filter((p): p is MapPart => !!p && p.sides.some((s) => s.rounds.length > 0)) };
    } catch (e) {
      job.error = (e as Error).message;
      jobs.delete(key);
    }
    tell();
  })();
  if (jobs.size > 6) jobs.delete(jobs.keys().next().value!);
  return job;
}

export interface Loading {
  team: Team | null;
  error: string | null;
  /** maps that are there, of all maps */
  done: number;
  of: number;
}
const WAITING: Loading = { team: null, error: null, done: 0, of: 0 };
export function useTeam(id: string, us: string, first: string | undefined): Loading {
  const key = `${id}|${us}`;
  const [state, setState] = useState<Loading & { key: string }>({ key: "", ...WAITING });
  useEffect(() => {
    const job = load(id, us, first);
    const tell = () => setState({ key, team: job.team, error: job.error, done: job.done, of: job.of });
    job.told.add(tell);
    tell();
    return () => void job.told.delete(tell);
    // `first` only says where to begin, a change of map is no reason to load again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, us, key]);
  return state.key === key ? state : WAITING;
}
