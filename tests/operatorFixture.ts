/**
 * A made-up team on a made-up open map, to test the Operator engine without any match data. Every habit in these rounds
 * is planted on purpose, so a test can say exactly what has to come out, and what must not.
 */
import { GRID, type Cast, type Kill, type MapData, type MatchData, type RawRound, type TeamRounds } from "../src/lib/playcall/types.ts";
import type { Carry, OpData, OpGame, OpRow, Purse } from "../src/lib/operator/types.ts";

const AREAS: [name: string, zone: string, x0: number, x1: number, y0: number, y1: number][] = [
  ["Defender Side Spawn", "Spawn", 0, 200, 0, 40],
  ["B Site", "B", 0, 60, 40, 100],
  ["Mid Top", "Mid", 60, 140, 40, 100],
  ["A Site", "A", 140, 200, 40, 100],
  ["B Main", "B", 0, 60, 100, 160],
  ["Mid Bottom", "Mid", 60, 140, 100, 160],
  ["A Main", "A", 140, 200, 100, 160],
  ["Attacker Side Spawn", "Spawn", 0, 200, 160, 200],
];
const center = (i: number): [number, number] => [(AREAS[i][2] + AREAS[i][3]) / 2 / GRID, (AREAS[i][4] + AREAS[i][5]) / 2 / GRID];
const TOUCH: [number, number][] = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [1, 4], [2, 5], [3, 6], [4, 5], [5, 6], [4, 7], [5, 7], [6, 7]];

export const MAP: MapData = {
  map: "test",
  names: AREAS.map((a) => a[0]),
  reg: AREAS.map((a) => a[1]),
  cen: AREAS.map((_, i) => center(i)),
  sites: [
    { name: "A", u: center(3)[0], v: center(3)[1] },
    { name: "B", u: center(1)[0], v: center(1)[1] },
  ],
  spawn: { attacker: center(7), defender: center(0) },
  rle: Array.from({ length: GRID * GRID }, (_, k) => AREAS.findIndex(([, , x0, x1, y0, y1]) => k % GRID >= x0 && k % GRID < x1 && Math.floor(k / GRID) >= y0 && Math.floor(k / GRID) < y1)).flatMap((c) => [c, 1]),
  links: TOUCH.map(([a, b]) => ({ a, b, d: 30, path: [center(a), center(b)] })),
  mpu: 100,
};

const OWN = ["Ann", "Ben", "Cas", "Dov", "Eli"];
const FOE = ["Vic", "Wes", "Xan", "Yun", "Zoe"];
const AGENTS = ["jett", "omen", "sova", "killjoy", "sage"];
/** Slot of the usual Operator player. */
export const ANN = 0;
export const BEN = 1;

export interface Planted {
  /** where the Operator stands, or none */
  op: "A" | "B" | null;
  /** second carrier, on the other site */
  two?: boolean;
  /** Ben throws this ability around a zone at a second */
  cast?: { z: "A" | "B"; t: number };
  /** second of the first kill with the Operator */
  kill?: number;
  won?: boolean;
  /** credits of Ann when the buy phase starts */
  money?: number;
  how?: Carry["how"];
  /** the feed has no inventories for this round */
  blank?: boolean;
}

const spot = (z: "A" | "B", site: boolean, i: number): [number, number] => {
  const [u, v] = center(z === "A" ? (site ? 3 : 6) : site ? 1 : 4);
  return [u + ((i % 3) - 1) * 0.02, v + ((i % 2) - 0.5) * 0.02];
};
const still = ([u, v]: [number, number], until: number) => Array.from({ length: Math.floor(until) + 1 }, (_, t) => [t, u, v]).flat();

/** Defense rounds 2 to 12 of as many matches as it takes, eleven to a match. */
export function matchOf(rounds: Planted[]): { data: MatchData; op: OpData } {
  const per = 11;
  const games = Array.from({ length: Math.ceil(rounds.length / per) }, (_, g) => ({
    gid: `g${g}`, date: `2026-0${1 + (g % 9)}-10`, opp: `Team ${g}`, oppId: `${100 + g}`, event: "Cup", stage: "",
  }));
  const dur = 60;
  const raw = rounds.map((x, i): RawRound => {
    const g = Math.floor(i / per);
    const at: [number, number][] = [
      x.op ? spot(x.op, true, i) : [center(2)[0], center(2)[1]],
      spot("A", true, i + 1), spot("B", true, i + 1), [center(2)[0] - 0.05, center(2)[1]], [center(2)[0] + 0.05, center(2)[1]],
      spot("A", false, i), spot("A", false, i + 1), spot("B", false, i), spot("B", false, i + 1), center(5),
    ];
    if (x.two && x.op) at[BEN] = spot(x.op === "A" ? "B" : "A", true, i);
    const C: Cast[] = x.cast ? [[x.cast.t, BEN, 0, ...spot(x.cast.z, true, i), null]] : [];
    const K: Kill[] = x.kill !== undefined ? [[x.kill, ANN, 5, 1, ...at[ANN], ...at[5]]] : [];
    return {
      g, rn: 2 + (i % per), s: 1, w: x.won === false ? 0 : 1, b: 3, o: 3, lv: 0, sc: [0, 0], site: null, pt: null, puv: null, by: null, df: null, dur,
      pn: [...OWN, ...FOE], ag: [...AGENTS, ...AGENTS], wp: Array(10).fill(0),
      S: at.map((p, j) => still(p, j === 5 && x.kill !== undefined ? x.kill : dur)), K, C, E: [],
      O: x.blank ? null : x.op ? [[ANN, 0, null] as [number, number, null], ...(x.two ? [[BEN, 0, null] as [number, number, null]] : [])] : [],
    };
  });
  const team = (id: string, name: string, r: RawRound[], pn: string[]): TeamRounds => ({ id, name, five: pn.map((p, j) => ({ name: p, agent: AGENTS[j] })), games: r.length ? games : [], r });
  const purse = (m: number, w: string | null): Purse => [m, w ? 4700 : 0, w];
  const rows = (g: number): OpRow[] =>
    rounds.flatMap((x, i): OpRow[] => {
      if (Math.floor(i / per) !== g || x.blank) return [];
      const carry = (j: number): Carry => ({ j, from: 0, to: null, how: x.how ?? "bought", by: j, end: "kept", seen: true, got: null, lost: null, late: false });
      const kept = x.how === "kept";
      return [
        {
          rn: 2 + (i % per), s: 1, w: x.won === false ? 0 : 1, b: 3, o: 3,
          start: OWN.map((_, j) => purse(j === ANN ? (x.money ?? 5000) : 3000, j === ANN && kept ? "operator" : null)),
          end: OWN.map((_, j) => purse(500, x.op && (j === ANN || (x.two && j === BEN)) ? "operator" : "vandal")),
          carries: x.op ? [carry(ANN), ...(x.two ? [carry(BEN)] : [])] : [],
          shots: x.kill !== undefined ? [{ t: x.kill, j: ANN, at: 5, damage: 150, killed: true, from: spot(x.op ?? "A", true, i), to: spot("A", false, i) }] : [],
          timeout: false,
        },
      ];
    });
  const op: OpData = {
    team: "1", name: "Test", missing: 0, normal: { teams: 0, rows: {} },
    games: games.map((g, k): OpGame => ({ gid: g.gid, date: g.date, event: g.event, map: "test", patch: "12.00", opp: g.opp, oppId: g.oppId, players: [...OWN, ...FOE], agents: [...AGENTS, ...AGENTS], rounds: rows(k) })),
  };
  // our own team needs rounds too, or there is nobody to give a call to
  const ours = team("2", "Us", raw.map((r) => ({ ...r, O: [], pn: [...FOE, ...OWN] })), FOE);
  return { data: { map: MAP, abilities: [["Dark Cover", "ABILITY2", "omen"]], weapons: ["vandal", "operator"], them: team("1", "Test", raw, OWN), us: ours, recorded: true }, op };
}

/** Numbers between 0 and 1 that look random and are the same every run. */
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
