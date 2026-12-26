import { open, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { GameRow, Index, MapMeta, Replay, TeamProfile } from "../../types.ts";
import { STEP, STEPS } from "../floor.ts";
import { createCues, type CuePart } from "../cues.ts";
import { createModel, type Round } from "../model.ts";
import type { GameInfo, MapData, MapLeague, MatchData, PlayerHabit, RawRound, SiteCounts, TeamRounds } from "../types.ts";
import { carriersOf } from "../../operator/server/load.ts";
import { buildFloor } from "./floor.ts";
import { decodePng } from "./png.ts";
import { shortTeam } from "../names.ts";
import { Names, roundsOf, teamRounds, type Positions } from "./rounds.ts";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");
const file = (rel: string) => path.join(DATA_DIR, rel);
const json = async <T>(rel: string): Promise<T> => JSON.parse(await readFile(file(rel), "utf8")) as T;

/** Remembers the last few results, so switching pages or going back does not rebuild them. */
function remember<T>(size: number, make: (key: string) => Promise<T>) {
  const held = new Map<string, Promise<T>>();
  return (key: string) => {
    const had = held.get(key);
    if (had) {
      held.delete(key);
      held.set(key, had);
      return had;
    }
    const p = make(key);
    held.set(key, p);
    p.catch(() => held.delete(key));
    if (held.size > size) held.delete(held.keys().next().value!);
    return p;
  };
}

const floorOf = remember<MapData>(13, async (map) => buildFloor(await json<MapMeta>(`maps/${map}.json`), decodePng(await readFile(file(`maps/${map}.png`)))));

/** Runs a job over a list, a few at a time. */
async function each<T, R>(list: T[], job: (x: T) => Promise<R>, width = 12): Promise<R[]> {
  const out = new Array<R>(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(width, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await job(list[i]);
      }
    }),
  );
  return out;
}

/** The optional ten-player snapshots of a match. Without them the reads rest on the replay tracks alone. */
const positionsOf = (gid: string) => json<Positions>(`positions/${gid}.json`).catch(() => undefined);

export const matchData = remember<MatchData>(6, async (key) => {
  const [them, us, mapName] = key.split("|");
  const map = await floorOf(mapName);
  const names = new Names();
  let recorded = false;
  const team = async (id: string): Promise<TeamRounds> => {
    const t = await json<TeamProfile>(`teams/${id}.json`);
    const rows: GameRow[] = t.games.filter((g) => g.map === mapName);
    const loaded = await each(rows, async (g) => [g.gid, await json<Replay>(`games/${g.gid}.json`), await positionsOf(g.gid)] as const);
    const extra = loaded.flatMap(([gid, , p]) => (p ? [[gid, p] as const] : []));
    recorded ||= extra.length > 0;
    const out = teamRounds(id, t.team.name, t.games, rows, new Map(loaded.map(([gid, r]) => [gid, r])), new Map(extra), names, map.mpu);
    const carriers = new Map(await each(rows, async (g) => [g.gid, await carriersOf(g.gid, id)] as const));
    for (const r of out.r) {
      const list = carriers.get(out.games[r.g].gid)?.get(r.rn);
      r.O = list ? list.map(([name, from, to]): [number, number, number | null] => [r.pn.indexOf(name), from, to]).filter(([j]) => j >= 0) : null;
    }
    return out;
  };
  const a = await team(them);
  const b = await team(us);
  return { map, abilities: names.abilities, weapons: names.weapons, them: a, us: b, recorded };
});

// ---- the rest of the circuit on one map

/** Which map and event every match was, from the first bytes of its file. */
const matchList = remember<{ gid: string; date: string; event: string; map: string }[]>(1, async () => {
  const files = (await readdir(file("games"))).filter((f) => f.endsWith(".json"));
  const rows = await each(files, async (f) => {
    const h = await open(file(`games/${f}`));
    try {
      const { buffer, bytesRead } = await h.read(Buffer.alloc(400), 0, 400, 0);
      const head = buffer.toString("utf8", 0, bytesRead);
      const of = (k: string) => new RegExp(`"${k}":"([^"]*)"`).exec(head)?.[1] ?? "";
      return { gid: f.slice(0, -5), date: of("date"), event: of("event"), map: of("map") };
    } finally {
      await h.close();
    }
  });
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.gid.localeCompare(b.gid));
});

const circuitOf = (event: string) => (event.includes("Game Changers") ? "gc" : "vct");

/** Every attack round of a circuit on one map. In games, oppId is the team that attacks. */
const circuitRounds = remember(2, async (key) => {
  const [circuit, mapName] = key.split("|");
  const map = await floorOf(mapName);
  const names = new Names();
  const games: GameInfo[] = [];
  const r: RawRound[] = [];
  const list = (await matchList("")).filter((g) => g.map === mapName && circuitOf(g.event) === circuit);
  const loaded = await each(list, async (g) => ({ replay: await json<Replay>(`games/${g.gid}.json`), positions: await positionsOf(g.gid) }));
  loaded.forEach(({ replay, positions }) => {
    for (const [id, name] of Object.entries(replay.teams)) {
      const rounds = roundsOf(replay, id, games.length, names, map.mpu, positions).filter((x) => x.s === 0);
      if (!rounds.length) continue;
      games.push({ gid: replay.gid, date: replay.date, event: replay.event, stage: "", opp: shortTeam(name), oppId: id });
      r.push(...rounds);
    }
  });
  const none: TeamRounds = { id: "", name: "", five: [], games: [], r: [] };
  const M = createModel({ map, abilities: names.abilities, weapons: names.weapons, them: { ...none, id: "league", games, r }, us: none, recorded: true });
  return { M, Q: createCues(M), rounds: M.them.r, teams: r.map((x) => games[x.g].oppId), circuit };
});

const siteCounts = (rs: Round[], sites: string[]): SiteCounts => ({
  n: rs.length,
  by: Object.fromEntries(sites.map((s) => [s, rs.filter((r) => r.site === s).length])),
});

/** Regulars only: a habit from a handful of rounds is noise. */
const REGULAR = 40;

function playerHabits(M: ReturnType<typeof createModel>): PlayerHabit[] {
  const all = new Map<string, { name: string; team: string; side: 0 | 1; rounds: number; known: number; alone: number; duels: number; won: number }>();
  for (const r of M.them.r) {
    const g = M.them.games[r.g];
    const f = M.fight(r);
    for (let j = 0; j < 10; j++) {
      const side = j < 5 ? 0 : 1;
      const key = `${r.pn[j]}|${side}`;
      let p = all.get(key);
      if (!p) all.set(key, (p = { name: r.pn[j], team: j < 5 ? g.opp : "", side, rounds: 0, known: 0, alone: 0, duels: 0, won: 0 }));
      p.rounds++;
      if (f && (f.own === j || f.foe === j)) {
        p.duels++;
        if ((f.won === 1) === j < 5) p.won++;
      }
      const mates = j < 5 ? [0, 1, 2, 3, 4] : [5, 6, 7, 8, 9];
      for (const t of [10, 20, 30]) {
        const a = M.at(r, j, t);
        if (!a || a.q > 1) continue;
        const near = mates.flatMap((k) => {
          const q = k === j ? null : M.at(r, k, t);
          return q && q.q <= 1 ? [M.meters(a, q)] : [];
        });
        if (!near.length) continue;
        p.known++;
        if (Math.min(...near) > 20) p.alone++;
      }
    }
  }
  const teamOf = new Map([...all.values()].filter((p) => p.team).map((p) => [p.name, p.team]));
  return [...all.values()]
    .filter((p) => p.rounds >= REGULAR)
    .map((p) => ({
      name: p.name,
      team: teamOf.get(p.name) ?? "",
      side: p.side,
      rounds: p.rounds,
      alone: p.known >= 20 ? p.alone / p.known : null,
      duel: p.duels / p.rounds,
      duelWon: p.duels >= 5 ? p.won / p.duels : null,
    }));
}

/**
 * How early a recording names the plant site: every planted round is judged by the seven rounds of other matches in
 * which the five stood most alike.
 */
function commitment(M: ReturnType<typeof createModel>) {
  const byTeam = new Map<string, Round[]>();
  for (const r of M.them.r) {
    if (!r.site || r.pt === null) continue;
    const id = M.them.games[r.g].oppId;
    byTeam.set(id, [...(byTeam.get(id) ?? []), r]);
  }
  return [...byTeam].flatMap(([id, rs]) => {
    if (rs.length < 20 || new Set(rs.map((r) => r.g)).size < 3) return [];
    const points = [];
    for (let i = 2; i <= 12 && i < STEPS; i += 2) {
      const t = i * STEP;
      const L = rs
        .filter((r) => r.pt! > t)
        .map((r) => {
          const h = new Array<number>(M.names.length).fill(0);
          for (let j = 0; j < 5; j++) {
            const c = M.cell(r, i, j);
            if (c) h[c.c]++;
          }
          return { r, h };
        });
      let right = 0;
      let guess = 0;
      let n = 0;
      for (const a of L) {
        const rest = L.filter((b) => b.r.g !== a.r.g).map((b) => ({ site: b.r.site!, d: b.h.reduce((s, x, k) => s + Math.abs(x - a.h[k]), 0) }));
        if (rest.length < 10) continue;
        const near = [...rest].sort((x, y) => x.d - y.d).slice(0, 7);
        const vote = (list: { site: string; d: number }[], w: (d: number) => number) => {
          const o = new Map<string, number>();
          for (const x of list) o.set(x.site, (o.get(x.site) ?? 0) + w(x.d));
          return [...o].sort((x, y) => y[1] - x[1])[0][0];
        };
        n++;
        if (vote(near, (d) => 1 / (0.001 + d)) === a.r.site) right++;
        if (vote(rest, () => 1) === a.r.site) guess++;
      }
      if (n >= 20) points.push({ t, right, guess, n });
    }
    return points.length ? [{ id, name: M.them.games[rs[0].g].opp, points }] : [];
  });
}

const circuitFacts = remember(2, async (key) => {
  const { M } = await circuitRounds(key);
  return { players: playerHabits(M), commit: commitment(M) };
});

/** What the other teams of the circuit did on this map after the same cues. */
export async function mapLeague(map: string, circuit: string, skip: string, cues: Record<string, CuePart[]>): Promise<MapLeague> {
  const key = `${circuit}|${map}`;
  const { M, Q, rounds, teams } = await circuitRounds(key);
  const rest = rounds.filter((r) => teams[r.i] !== skip);
  const facts = await circuitFacts(key);
  return {
    teams: new Set(rest.map((r) => teams[r.i])).size,
    all: siteCounts(rest, M.sites),
    cues: Object.fromEntries(
      Object.entries(cues).map(([id, cue]) => [
        id,
        siteCounts(
          rest.filter((r) => Q.holds(r, cue)),
          M.sites,
        ),
      ]),
    ),
    ...facts,
  };
}

export const teamCircuit = async (id: string) => (await json<Index>("index.json")).teams.find((t) => t.id === id)?.circuit ?? "vct";
