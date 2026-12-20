import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Finding, PatternKind, Side, TeamPatterns } from "./types";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");

/** Reads one team's patterns file (written by pipeline/patterns.py), or null when it has not been built. */
export async function loadPatterns(teamId: string): Promise<TeamPatterns | null> {
  if (!/^\d+$/.test(teamId)) return null;
  try {
    return JSON.parse(await readFile(path.join(DATA_DIR, "patterns", `${teamId}.json`), "utf8")) as TeamPatterns;
  } catch {
    return null;
  }
}

export interface PatternQuery {
  map?: string;
  side?: Side;
  kind?: PatternKind;
  /** drop weak findings (default true) */
  skipWeak?: boolean;
  limit?: number;
}

/** Findings for a team, filtered by map, side and kind; without a map, the overall list. */
export async function queryPatterns(teamId: string, q: PatternQuery = {}): Promise<{ team: string; maps: string[]; findings: Finding[] } | null> {
  const p = await loadPatterns(teamId);
  if (!p) return null;
  const map = q.map?.toLowerCase();
  const pool = map ? (p.maps[map]?.findings ?? []) : p.overall;
  const findings = pool
    .filter((f) => (!q.side || !f.side || f.side === q.side) && (!q.kind || f.kind === q.kind) && (q.skipWeak === false || f.strength !== "weak"))
    .slice(0, q.limit ?? 25);
  return { team: p.team.name, maps: Object.keys(p.maps), findings };
}
