import { readFile } from "node:fs/promises";
import path from "node:path";
import { createEngine } from "../../playcall/engine.ts";
import { matchData } from "../../playcall/server/load.ts";
import type { TeamProfile } from "../../types.ts";
import { createOperator } from "../engine.ts";
import { headOf, partOf } from "../tree/build.ts";
import type { MapPart, TeamHead } from "../tree/types.ts";
import { operatorData } from "./load.ts";
import { outlineOf } from "./outline.ts";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");
const profileOf = async (team: string) => JSON.parse(await readFile(path.join(DATA_DIR, `teams/${team}.json`), "utf8")) as TeamProfile;

const KEEP = 48;
const held = new Map<string, Promise<unknown>>();
/** Remembers what was built last, so going back to a team or a map does not build it again. */
function once<T>(key: string, make: () => Promise<T>): Promise<T> {
  const had = held.get(key) as Promise<T> | undefined;
  if (had) {
    held.delete(key);
    held.set(key, had);
    return had;
  }
  const p = make();
  held.set(key, p);
  p.catch(() => held.delete(key));
  if (held.size > KEEP) held.delete(held.keys().next().value!);
  return p;
}

/** A team on the Operator map, without its maps. */
export const treeHead = (team: string): Promise<TeamHead> => once(team, async () => headOf(await operatorData(team), await profileOf(team)));

/** One map of that team, with every Operator round on it. `us` are the players the counters are written for. */
export const treePart = (team: string, us: string, map: string): Promise<MapPart> =>
  once(`${team}|${us}|${map}`, async () => {
    const [data, profile, match, shape] = await Promise.all([operatorData(team), profileOf(team), matchData(`${team}|${us}|${map}`), outlineOf(map)]);
    return partOf(createOperator(createEngine(match), data), data, profile, shape);
  });
