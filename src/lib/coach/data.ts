import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Index, League, MapMeta, TeamMeta, TeamProfile } from "@/lib/types";
import type { TeamPatterns } from "./protocol";

/** Same folder the data route serves: the pipeline output, never committed. */
export const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");

const cache = new Map<string, { mtime: number; value: unknown }>();

/** Reads one pipeline file, cached until the file changes on disk. Returns null when it is missing. */
async function readJson<T>(rel: string): Promise<T | null> {
  const file = path.join(DATA_DIR, rel);
  let mtime: number;
  try {
    mtime = (await stat(file)).mtimeMs;
  } catch {
    return null;
  }
  const hit = cache.get(rel);
  if (hit && hit.mtime === mtime) return hit.value as T;
  const value = JSON.parse(await readFile(file, "utf8")) as T;
  cache.set(rel, { mtime, value });
  return value;
}

export const loadIndex = () => readJson<Index>("index.json");
export const loadTeam = (id: string) => readJson<TeamProfile>(`teams/${id}.json`);
export const loadLeague = (circuit: string) => readJson<League>(`league/${circuit}.json`);
export const loadMap = (map: string) => readJson<MapMeta>(`maps/${map}.json`);
export const loadPatterns = (id: string) => readJson<TeamPatterns>(`patterns/${id}.json`);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Finds a team by id or by (part of) its name: "c9", "Cloud9", "nrg", "79". */
export function resolveTeam(index: Index, query: string): TeamMeta | { error: string } {
  const q = norm(query);
  if (!q) return { error: `No team called "${query}". Call list_teams to see who is in the data.` };
  const alias: Record<string, string> = { c9: "cloud9", sen: "sentinels", eg: "evilgeniuses", loud: "loud", fur: "furia", "100t": "100thieves", kru: "kruesports", lev: "leviatan" };
  const want = alias[q] ?? q;
  const byId = index.teams.find((t) => t.id === query.trim());
  if (byId) return byId;
  const exact = index.teams.filter((t) => norm(t.name) === want);
  const loose = exact.length ? exact : index.teams.filter((t) => norm(t.name).length >= 2 && (norm(t.name).includes(want) || (want.length >= 3 && want.includes(norm(t.name)))));
  if (loose.length === 1) return loose[0];
  if (loose.length > 1) {
    // prefer the main roster over Game Changers when both match
    const vct = loose.filter((t) => t.circuit === "vct");
    if (vct.length === 1) return vct[0];
    return { error: `"${query}" matches several teams: ${loose.map((t) => `${t.name} (id ${t.id}, ${t.circuit})`).join(", ")}. Ask again with the id.` };
  }
  return { error: `No team called "${query}". Call list_teams to see who is in the data.` };
}
