import { readFile } from "node:fs/promises";
import path from "node:path";
import { createEngine } from "../../playcall/engine.ts";
import { matchData } from "../../playcall/server/load.ts";
import { perBuild } from "../../server/build.ts";
import type { TeamProfile } from "../../types.ts";
import { createOperator } from "../engine.ts";
import { headOf, partOf } from "../tree/build.ts";
import type { MapPart, TeamHead } from "../tree/types.ts";
import { operatorData } from "./load.ts";
import { outlineOf } from "./outline.ts";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");
const profileOf = async (team: string) => JSON.parse(await readFile(path.join(DATA_DIR, `teams/${team}.json`), "utf8")) as TeamProfile;

/** Remembers what was built last, so going back to a team or a map does not build it again. */
const once = perBuild(48);

/** A team on the Operator map, without its maps. */
export const treeHead = (team: string): Promise<TeamHead> => once(team, async () => headOf(await operatorData(team), await profileOf(team)));

/** One map of that team, with every Operator round on it. `us` are the players the counters are written for. */
export const treePart = (team: string, us: string, map: string): Promise<MapPart> =>
  once(`${team}|${us}|${map}`, async () => {
    const [data, profile, match, shape] = await Promise.all([operatorData(team), profileOf(team), matchData(`${team}|${us}|${map}`), outlineOf(map)]);
    return partOf(createOperator(createEngine(match), data), data, profile, shape);
  });
