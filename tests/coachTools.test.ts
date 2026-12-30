import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CastLogRow, GameRow, PlayerRound, RoundRow } from "../src/lib/types.ts";

// The coach tools import the way Next resolves it ("@/lib/x", "./data"); Node needs the full file name.
type Next = (specifier: string, context: { parentURL?: string }) => unknown;
const { registerHooks } = nodeModule as unknown as { registerHooks: (h: { resolve: (s: string, c: { parentURL?: string }, next: Next) => unknown }) => void };
const SRC = new URL("../src/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/node_modules/")) return next(specifier, context);
    const s = specifier.startsWith("@/") ? new URL(specifier.slice(2), SRC).href : specifier;
    const own = s !== specifier || s.startsWith("./") || s.startsWith("../");
    return next(own && !/\.\w+$/.test(s) ? `${s}.ts` : s, context);
  },
});

const dir = mkdtempSync(path.join(tmpdir(), "scout-coach-"));
after(() => rmSync(dir, { recursive: true, force: true }));
// the data module reads the folder when it loads
process.env.SCOUT_DATA_DIR = dir;
const { runTool } = await import("../src/lib/coach/tools.ts");

// ---- a made-up team: 4 maps, newest first, 2 of them against Bravo, 4 rounds each

const ROUNDS = 4;
const SEASON = { rounds: 999, dmg: 777, kills: 55 };
const team = (id: string, name: string) => ({ id, name, circuit: "vct" as const, maps: 4, series: 4, events: ["Cup"], last: "2026-01-04" });
const games = [["g4", "Charlie", "3", "haven"], ["g3", "Bravo", "2", "haven"], ["g2", "Charlie", "3", "bind"], ["g1", "Bravo", "2", "bind"]].map(
  ([gid, opp, oppId, map], i) =>
    ({ gid, sid: gid, date: `2026-01-0${4 - i}`, event: "Cup", stage: "", map, opp, oppId, score: 2, oscore: 2, won: false, start: "attacker", atkW: 1, atkL: 1, defW: 1, defL: 1, pick: null, players: [{ id: "p1", name: "One", agent: "sova" }, { id: "p2", name: "Two", agent: "jett" }] }) satisfies GameRow,
);
const line = (pid: string): PlayerRound => [pid, 1, 0, 0, 0, 1, 0, 100, 1, 4, 1, 0, 0, 0];
const rounds: RoundRow[] = games.flatMap((g, gi) =>
  Array.from({ length: ROUNDS }, (_, i): RoundRow => ({
    g: gi, gid: g.gid, m: g.map, rn: i + 3, side: i % 2 ? "defender" : "attacker", won: i < 2, wt: null, buy: "full", obuy: "full", lv: 20000, olv: 20000,
    fk: 1, fkt: 20, fkw: "vandal", fkz: "A Main", plant: null, pt: null, defuse: false, op: 0, oop: 0, k: 2, d: 0, util: 2, ult: 0, clutch: null, cw: null, after: true,
    ps: [line("p1"), line("p2")],
  })),
);
const castLog = rounds.map((_, ri): CastLogRow => [ri, "p1", 0, 12, 1, 0]);
const op = { rounds: 0, rate: 0, kills: 0, fk: 0, deaths: 0, won: 0, atk: 0, def: 0 };
const player = (id: string, name: string, agent: string) => ({
  id, name, rounds: SEASON.rounds, agents: [{ agent, rounds: SEASON.rounds }], k: 1, d: 1, kpr: 1, dpr: 1, adr: 1, kd: 1, hs: 0, fk: 0, fd: 0, fkpr: 0, fdpr: 0, kast: 0, mk: 0, mk3: 0,
  clutch: 0, clutchW: 0, traded: 0, utilPr: 0, ultPr: 0, abilDmgPr: 0, abilKills: 0, atkRounds: 0, defRounds: 0, op, abilities: [],
});
mkdirSync(path.join(dir, "teams"));
writeFileSync(path.join(dir, "index.json"), JSON.stringify({ teams: [team("1", "Alpha"), team("2", "Bravo"), team("3", "Charlie"), team("4", "Delta")], maps: ["haven", "bind"], events: {}, players: {}, timeLabels: [] }));
writeFileSync(
  path.join(dir, "teams", "1.json"),
  JSON.stringify({
    team: team("1", "Alpha"), games, rounds, players: [player("p1", "One", "sova"), player("p2", "Two", "jett")], names: { p1: "One", p2: "Two" }, spatial: {},
    abilities: [{ agent: "sova", ability: "Recon Bolt", slot: "SIGNATURE", dmg: SEASON.dmg, kills: SEASON.kills }],
    castKeys: [["sova", "Recon Bolt", "SIGNATURE"]], zones: ["A Main"], castLog,
  }),
);

// ---- patterns: Alpha's file is current, Bravo's was written before findings had a range

const finding = (id: string, lo: number, hi: number, base: number) => ({ id, map: "haven", side: "attacker", kind: "opening", text: id, n: 40, rate: (lo + hi) / 2, lo, hi, base, against: "other teams" });
const patternsFile = (version: number, findings: object[]) =>
  JSON.stringify({ team: { id: "1", name: "Alpha" }, version, notes: "", maps: { haven: { games: 4, rounds: 80, findings, tables: { opponents: [] } } }, overall: findings });
mkdirSync(path.join(dir, "patterns"));
writeFileSync(path.join(dir, "patterns", "1.json"), patternsFile(2, [finding("above", 0.5, 0.7, 0.3), finding("inside", 0.5, 0.7, 0.6), finding("below", 0.1, 0.2, 0.3)]));
writeFileSync(path.join(dir, "patterns", "2.json"), patternsFile(1, [{ id: "old", side: "attacker", kind: "opening", text: "old", n: 15, rate: 0.5, base: 0.3, strength: "strong" }]));

interface Out { filters: string[]; rounds: number; players: { name: string; rounds: number }[]; abilities: { casts: number; damage?: number; kills?: number }[] }
async function call(name: string, input: object): Promise<Out> {
  const r = await runTool(name, { team: "Alpha", ...input }, { emitDrawing: () => {} });
  assert.equal(r.isError, false, r.content);
  return r.output as Out;
}
const roundsOf = (o: Out) => o.players.map((p) => p.rounds);

// ---- tests

test("players against one opponent are counted on those rounds only, and the reply names the opponent", async () => {
  const sample = await call("round_stats", { opponent: "Bravo" });
  assert.equal(sample.rounds, 2 * ROUNDS);
  const o = await call("players", { opponent: "Bravo" });
  assert.equal(o.players.length, 2);
  for (const p of o.players) assert.ok(p.rounds <= sample.rounds, `${p.name}: ${p.rounds} rounds of ${sample.rounds}`);
  assert.deepEqual(roundsOf(o), [8, 8]);
  assert.deepEqual(o.filters, ["vs Bravo"]);
});

test("players over the most recent maps are counted on those maps only, and the reply says so", async () => {
  const o = await call("players", { recent: 1 });
  assert.deepEqual(roundsOf(o), [ROUNDS, ROUNDS]);
  assert.deepEqual(o.filters, ["Last map"]);
});

test("opponent, recent and the other filters add up, and each one is named", async () => {
  const o = await call("players", { opponent: "Bravo", recent: 1, map: "haven", side: "attacker" });
  assert.deepEqual(roundsOf(o), [2, 2]);
  assert.deepEqual([...o.filters].sort(), ["Attack", "Haven", "Last map", "vs Bravo"]);
});

test("without a filter players get season numbers, and a map alone is still recounted", async () => {
  const all = await call("players", {});
  assert.deepEqual(roundsOf(all), [SEASON.rounds, SEASON.rounds]);
  assert.deepEqual(all.filters, []);
  assert.deepEqual(roundsOf(await call("players", { map: "haven" })), [2 * ROUNDS, 2 * ROUNDS]);
});

test("ability damage and kills are left out of a narrowed sample instead of reading zero", async () => {
  const [season] = (await call("utility", {})).abilities;
  assert.equal(season.damage, SEASON.dmg);
  assert.equal(season.kills, SEASON.kills);
  for (const f of [{ opponent: "Bravo" }, { recent: 2 }]) {
    const [a] = (await call("utility", f)).abilities;
    assert.equal(a.casts, 2 * ROUNDS);
    assert.ok(!("damage" in a) && !("kills" in a));
  }
});

test("team patterns hold only findings whose range leaves out the base, with the range and the base", async () => {
  type Found = { id: string; n: number; lo: number; hi: number; base: number }[];
  for (const input of [{ map: "haven" }, {}]) {
    const r = await runTool("team_patterns", { team: "Alpha", ...input }, { emitDrawing: () => {} });
    assert.equal(r.isError, false, r.content);
    const o = r.output as { overall?: Found; maps: Record<string, { findings: Found }> };
    for (const found of [o.maps.haven.findings, ...(o.overall ? [o.overall] : [])]) {
      assert.deepEqual(found.map((f) => f.id), ["above", "below"]);
      assert.ok(found.every((f) => f.n === 40 && (f.base < f.lo || f.base > f.hi)));
    }
  }
});

test("patterns built before the evidence rule are not passed on", async () => {
  const r = await runTool("team_patterns", { team: "Bravo" }, { emitDrawing: () => {} });
  const o = r.output as { available: boolean; note: string; maps?: unknown };
  assert.equal(o.available, false);
  assert.match(o.note, /built again/);
  assert.ok(!("maps" in o));
});
