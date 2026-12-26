import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { shortTeam } from "../../playcall/names.ts";
import type { Index, TeamProfile } from "../../types.ts";
import type { Carry, How, OpData, OpGame, OpNormal, OpRow, Purse, Shot } from "../types.ts";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");
const file = (rel: string) => path.join(DATA_DIR, rel);
const json = async <T>(rel: string): Promise<T> => JSON.parse(await readFile(file(rel), "utf8")) as T;

/** What pipeline/ownership.py writes for one map. */
export interface OwnershipFile {
  v: number;
  gid: string;
  date: string;
  event: string;
  map: string;
  patch: string | null;
  teams: [string, string][];
  players: [string, string, string | null, number][];
  rounds: Record<string, OwnershipRound>;
}
type Snapshot = ([number, number, string | null] | null)[];
export interface OwnershipRound {
  d: number;
  w: number;
  y: [number, number];
  a?: Snapshot;
  b?: Snapshot;
  s: [number, number, number | null, How, number | null, Carry["end"], number, [number, number] | null, [number, number] | null, number][];
  h: [number, number, number, number, number, number, number, number, number][];
  o?: number;
  e?: number;
}

const uv = (p: [number, number] | null): [number, number] | null => (p && p[0] >= 0 ? [p[0] / 1000, p[1] / 1000] : null);

/** One match seen from one team, or null when the team did not play it. */
export function gameOf(f: OwnershipFile, team: string): OpGame | null {
  const own = f.teams.findIndex((t) => t[0] === team);
  if (own < 0) return null;
  const foe = 1 - own;
  const order = [own, foe].flatMap((t) => f.players.flatMap((p, i) => (p[3] === t ? [i] : [])).slice(0, 5));
  if (order.length !== 10) return null;
  const slot = new Map(order.map((i, k) => [i, k]));
  const five = (s: Snapshot | undefined): (Purse | null)[] | null => (s ? order.slice(0, 5).map((i) => s[i]) : null);
  const rounds = Object.entries(f.rounds).map(([rn, r]): OpRow => {
    const carries = r.s.flatMap(([p, from, to, how, by, end, seen, got, lost, late]): Carry[] => {
      const j = slot.get(p);
      if (j === undefined) return [];
      return [
        { j, from: from / 10, to: to === null ? null : to / 10, how, by: by === null ? null : (slot.get(by) ?? null), end, seen: seen === 1, got: uv(got), lost: uv(lost), late: late === 1 },
      ];
    });
    const shots = r.h.flatMap(([t, a, v, damage, killed, u1, v1, u2, v2]): Shot[] => {
      const j = slot.get(a);
      const at = slot.get(v);
      return j === undefined || at === undefined ? [] : [{ t: t / 10, j, at, damage, killed: killed === 1, from: uv([u1, v1]), to: uv([u2, v2]) }];
    });
    return {
      rn: +rn,
      s: r.d === own ? 1 : 0,
      w: r.w === own ? 1 : 0,
      b: r.y[own],
      o: r.y[foe],
      start: five(r.a),
      end: five(r.b),
      carries,
      shots,
      timeout: !!r.o,
    };
  });
  return {
    gid: f.gid,
    date: f.date,
    event: f.event,
    map: f.map,
    patch: f.patch,
    opp: shortTeam(f.teams[foe][1]),
    oppId: f.teams[foe][0],
    players: order.map((i) => f.players[i][1]),
    agents: order.map((i) => f.players[i][2] ?? ""),
    rounds: rounds.sort((a, b) => a.rn - b.rn),
  };
}

const circuitOf = (event: string) => (event.includes("Game Changers") ? "gc" : "vct");
/** The first round of a half is played with pistols, so it never has an Operator. */
export const isPistol = (rn: number) => rn === 1 || rn === 13;

type Tally = { circuit: string; map: string; side: 0 | 1; team: string; n: [number, number, number, number, number] };
let tallies: Promise<Tally[]> | undefined;
/** Operator rounds per team, map and side over every match there is. Read once per server. */
function everyTeam(): Promise<Tally[]> {
  tallies ??= (async () => {
    const all = new Map<string, Tally>();
    const files = (await readdir(file("operator"))).filter((f) => f.endsWith(".json"));
    for (let i = 0; i < files.length; i += 24) {
      const batch = await Promise.all(files.slice(i, i + 24).map((f) => json<OwnershipFile>(`operator/${f}`)));
      for (const f of batch) {
        for (const [t, [team]] of f.teams.entries()) {
          for (const [rn, r] of Object.entries(f.rounds)) {
            if (isPistol(+rn)) continue;
            const side = r.d === t ? 1 : 0;
            const key = `${circuitOf(f.event)}|${f.map}|${side}|${team}`;
            let row = all.get(key);
            if (!row) all.set(key, (row = { circuit: circuitOf(f.event), map: f.map, side, team, n: [0, 0, 0, 0, 0] }));
            const ops = r.s.filter((s) => s[1] === 0 && f.players[s[0]][3] === t).length;
            row.n[0]++;
            if (ops) row.n[1]++;
            if (ops > 1) row.n[2]++;
            if (r.y[t] === 3) {
              row.n[3]++;
              if (ops) row.n[4]++;
            }
          }
        }
      }
    }
    return [...all.values()];
  })();
  tallies.catch(() => (tallies = undefined));
  return tallies;
}

async function normalFor(circuit: string, skip: string): Promise<OpNormal> {
  const list = (await everyTeam()).filter((t) => t.circuit === circuit && t.team !== skip);
  const rows: OpNormal["rows"] = {};
  for (const t of list) {
    const row = (rows[`${t.map}|${t.side}`] ??= [0, 0, 0, 0, 0]);
    t.n.forEach((x, i) => (row[i] += x));
  }
  return { teams: new Set(list.map((t) => t.team)).size, rows };
}

/** Who carries an Operator in every round of one match, by player name, for pages that only need to show it. */
export async function carriersOf(gid: string, team: string): Promise<Map<number, [name: string, from: number, to: number | null][]> | null> {
  const f = await json<OwnershipFile>(`operator/${gid}.json`).catch(() => null);
  const g = f && gameOf(f, team);
  return g && new Map(g.rounds.map((r) => [r.rn, r.carries.map((c) => [g.players[c.j], c.from, c.to])]));
}

const held = new Map<string, Promise<OpData>>();
export function operatorData(team: string): Promise<OpData> {
  const had = held.get(team);
  if (had) return had;
  const p = (async (): Promise<OpData> => {
    const profile = await json<TeamProfile>(`teams/${team}.json`);
    const files = await Promise.all(profile.games.map((g) => json<OwnershipFile>(`operator/${g.gid}.json`).catch(() => null)));
    const games = files.flatMap((f) => (f ? (gameOf(f, team) ?? []) : [])).sort((a, b) => a.date.localeCompare(b.date) || a.gid.localeCompare(b.gid));
    const circuit = (await json<Index>("index.json")).teams.find((t) => t.id === team)?.circuit ?? "vct";
    const normal = games.length ? await normalFor(circuit, team) : { teams: 0, rows: {} };
    return { team, name: shortTeam(profile.team.name), games, normal, missing: profile.games.length - games.length };
  })();
  held.set(team, p);
  p.catch(() => held.delete(team));
  if (held.size > 6) held.delete(held.keys().next().value!);
  return p;
}
