import { z } from "zod";
import type { FunctionDeclaration } from "@google/genai";
import { DEFAULT_FILTERS, scopeOf, type Filters, type FilterKey } from "@/lib/filters";
import { abilitiesInScope } from "@/lib/abilities";
import { playersInScope } from "@/lib/players";
import { deviations, adviceFor } from "@/lib/insights";
import { predictVeto } from "@/lib/veto";
import { title } from "@/lib/format";
import { isClear, isCurrent } from "@/lib/patterns";
import type { Finding, Index, MapMeta, RoundRow, TeamProfile } from "@/lib/types";
import type { Drawing } from "./protocol";
import { operatorDigest } from "@/lib/operator/server/digest";
import { loadIndex, loadLeague, loadMap, loadPatterns, loadTeam, resolveTeam } from "./data";

/* ------------------------------------------------------------------ helpers */

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const rate = (a: number, b: number) => (b ? r3(a / b) : null);

class ToolError extends Error {}

async function index(): Promise<Index> {
  const ix = await loadIndex();
  if (!ix) throw new ToolError("The scouting data is not built on this machine. Tell the coach to run `npm run pipeline`.");
  return ix;
}

async function team(query: string): Promise<TeamProfile> {
  const t = resolveTeam(await index(), query);
  if ("error" in t) throw new ToolError(t.error);
  const p = await loadTeam(t.id);
  if (!p) throw new ToolError(`No profile file for ${t.name}. The pipeline may need a rebuild.`);
  return p;
}

function mapName(p: TeamProfile, map: string | undefined): string | undefined {
  if (!map) return undefined;
  const m = map.toLowerCase().trim();
  const played = new Set(p.games.map((g) => g.map));
  if (!played.has(m)) throw new ToolError(`${p.team.name} has no maps on ${title(m)} in the data. Maps they played: ${[...played].map(title).join(", ")}.`);
  return m;
}

const BUY = z.enum(["pistol", "eco", "half", "full"]);
const SIDE = z.enum(["attacker", "defender"]);

/** The round filters every stats tool shares, matching the filter panel in the app. */
const RoundFilter = {
  map: z.string().optional().describe("Map name, e.g. haven. Leave out for all maps."),
  side: SIDE.optional().describe("Their side: attacker or defender. Leave out for both."),
  buy: z.array(BUY).optional().describe("Their buy type that round."),
  opp_buy: z.array(BUY).optional().describe("The other team's buy type that round."),
  situation: z.enum(["bonus", "postPistolLoss", "afterWin", "afterLoss"]).optional().describe("bonus = round 2/14 after winning pistol; postPistolLoss = round 2/14 after losing pistol; afterWin / afterLoss = after winning / losing the previous round."),
  result: z.enum(["won", "lost"]).optional(),
  half: z.enum(["first", "second", "ot"]).optional(),
  recent: z.number().int().min(1).max(200).optional().describe("Only their most recent N maps."),
  opponent: z.string().optional().describe("Only maps against this opponent (name or id)."),
};
export const roundFilterSchema = z.object(RoundFilter);
type RoundFilterIn = z.infer<typeof roundFilterSchema>;

async function scoped(p: TeamProfile, f: RoundFilterIn) {
  const filters: Filters = {
    ...DEFAULT_FILTERS,
    map: mapName(p, f.map) ?? "all",
    side: f.side ?? "both",
    buys: f.buy ?? [],
    obuys: f.opp_buy ?? [],
    situation: f.situation ?? "all",
    result: f.result ?? "all",
    half: f.half ?? "all",
  };
  const keys: FilterKey[] = ["map", "side", "buys", "obuys", "situation", "result", "half"];
  let prof = p;
  // opponent and recent narrow the games here, so scopeOf does not know about them
  const extra: string[] = [];
  if (f.recent || f.opponent) {
    let games = p.games;
    if (f.opponent) {
      const o = resolveTeam(await index(), f.opponent);
      if ("error" in o) throw new ToolError(o.error);
      games = games.filter((g) => g.oppId === o.id);
      if (!games.length) throw new ToolError(`${p.team.name} has no maps against ${o.name} in the data.`);
      extra.push(`vs ${o.name}`);
    }
    if (f.recent) {
      games = games.slice(0, f.recent);
      extra.push(f.recent === 1 ? "Last map" : `Last ${f.recent} maps`);
    }
    prof = { ...p, games };
  }
  const scope = scopeOf(prof, filters, keys);
  scope.labels.push(...extra);
  if (extra.length) scope.narrowed = true;
  return { scope, filters: scope.labels };
}

function wl(rs: RoundRow[]) {
  const w = rs.filter((r) => r.won).length;
  return { rounds: rs.length, won: w, winRate: rate(w, rs.length) };
}

function countBy<T>(xs: T[], key: (x: T) => string | null | undefined) {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    if (k === null || k === undefined) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return m;
}

function breakdown(rs: RoundRow[], key: (r: RoundRow) => string | null | undefined, top = 12) {
  return [...countBy(rs, key).entries()]
    .map(([k, v]) => ({ key: k, ...wl(v), share: rate(v.length, rs.length) }))
    .sort((a, b) => b.rounds - a.rounds)
    .slice(0, top);
}

/* ------------------------------------------------------------------ tools */

interface ToolCtx {
  emitDrawing: (d: Drawing) => void;
}

interface CoachTool<S extends z.ZodType> {
  name: string;
  /** short label for the "Looked up" chip in the chat */
  label: (input: z.infer<S>) => string;
  description: string;
  schema: S;
  run: (input: z.infer<S>, ctx: ToolCtx) => Promise<unknown>;
}

const tool = <S extends z.ZodType>(t: CoachTool<S>) => t;

const listTeams = tool({
  name: "list_teams",
  label: () => "Teams in the data",
  description: "Every team in the scouting data with its id, circuit (vct = VCT Americas and Masters, gc = Game Changers), number of maps and most recent match date. Use it to find a team's exact name or to answer who is covered.",
  schema: z.object({ circuit: z.enum(["vct", "gc"]).optional() }),
  run: async ({ circuit }) => {
    const ix = await index();
    return {
      maps: ix.maps,
      teams: ix.teams.filter((t) => !circuit || t.circuit === circuit).map((t) => ({ id: t.id, name: t.name, circuit: t.circuit, maps: t.maps, series: t.series, last: t.last })),
    };
  },
});

const teamOverview = tool({
  name: "team_overview",
  label: ({ team }) => `${team} overview`,
  description: "A team's big picture: record, map pool with attack and defense round win rates, veto habits (first bans, bans, picks), most played compositions per map, core players and their agents, recent results. Start here for any question about a team.",
  schema: z.object({ team: z.string().describe("Team name or id") }),
  run: async ({ team: q }) => {
    const p = await team(q);
    const w = p.games.filter((g) => g.won).length;
    const pool = Object.entries(p.pool)
      .map(([m, s]) => ({
        map: m, maps: s.w + s.l, w: s.w, l: s.l,
        atkRoundWin: rate(s.atkW, s.atkW + s.atkL), defRoundWin: rate(s.defW, s.defW + s.defL),
        picked: s.picked, banned: s.banned, oppPicked: s.oppPicked, decider: s.decider,
      }))
      .sort((a, b) => b.maps - a.maps);
    const top = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, n]) => `${m} ${n}`);
    return {
      team: p.team,
      record: { maps: p.games.length, w, l: p.games.length - w },
      pool,
      veto: { series: p.veto.series, firstBan: top(p.veto.firstBan), bans: top(p.veto.bans), firstPick: top(p.veto.firstPick), picks: top(p.veto.picks) },
      comps: Object.fromEntries(Object.entries(p.comps).map(([m, cs]) => [m, cs.slice(0, 2)])),
      players: p.players.slice(0, 8).map((pl) => ({ name: pl.name, rounds: pl.rounds, agents: pl.agents.slice(0, 3).map((a) => `${a.agent} ${a.rounds}`), kpr: pl.kpr, fkpr: pl.fkpr, fdpr: pl.fdpr, adr: pl.adr })),
      recent: p.games.slice(0, 10).map((g) => `${g.date.slice(0, 10)} ${g.map} vs ${g.opp} ${g.score}-${g.oscore}${g.pick ? ` (pick: ${g.pick})` : ""}`),
    };
  },
});

const roundStats = tool({
  name: "round_stats",
  label: ({ team, map, group_by }) => `${team} rounds${map ? ` on ${title(map)}` : ""}${group_by ? ` by ${group_by}` : ""}`,
  description:
    "Counts and win rates over a team's rounds, with the same filters as the app (map, side, buy, opponent buy, situation, half, result, recent maps, opponent). Returns plants by site, first-kill share and what happens after a first kill or first death, where first kills happen (zone), Operator rounds, and an optional breakdown. Use group_by to split: buy, opp_buy, side, half, map, opponent, first_kill_zone, plant_site, round (round number).",
  schema: z.object({
    team: z.string(),
    ...RoundFilter,
    group_by: z.enum(["buy", "opp_buy", "side", "half", "map", "opponent", "first_kill_zone", "plant_site", "round"]).optional(),
  }),
  run: async (input) => {
    const p = await team(input.team);
    const { scope, filters } = await scoped(p, input);
    const rs = scope.rounds;
    const gameOf = new Map(scope.games.map((g) => [g.gid, g]));
    const fk = rs.filter((r) => r.fk === 1);
    const fd = rs.filter((r) => r.fk === 0);
    const atk = rs.filter((r) => r.side === "attacker");
    const planted = atk.filter((r) => r.plant);
    const defPlanted = rs.filter((r) => r.side === "defender" && r.plant);
    const keyOf: Record<string, (r: RoundRow) => string | null> = {
      buy: (r) => r.buy, opp_buy: (r) => r.obuy, side: (r) => r.side, half: (r) => (r.rn <= 12 ? "first" : r.rn <= 24 ? "second" : "ot"),
      map: (r) => r.m, opponent: (r) => gameOf.get(r.gid)?.opp ?? null, first_kill_zone: (r) => r.fkz, plant_site: (r) => r.plant, round: (r) => String(r.rn),
    };
    return {
      team: p.team.name,
      filters,
      maps: scope.games.length,
      ...wl(rs),
      attack: wl(atk),
      defense: wl(rs.filter((r) => r.side === "defender")),
      plants: { attackRounds: atk.length, planted: planted.length, plantRate: rate(planted.length, atk.length), bySite: breakdown(planted, (r) => r.plant), avgPlantTime: planted.length ? r3(planted.reduce((a, r) => a + (r.pt ?? 0), 0) / planted.length) : null },
      onDefenseOpponentPlanted: { rounds: defPlanted.length, bySite: breakdown(defPlanted, (r) => r.plant), retakeWin: rate(defPlanted.filter((r) => r.won).length, defPlanted.length) },
      openings: {
        firstKillShare: rate(fk.length, fk.length + fd.length),
        winAfterFirstKill: rate(fk.filter((r) => r.won).length, fk.length),
        winAfterFirstDeath: rate(fd.filter((r) => r.won).length, fd.length),
        avgFirstContactSec: rs.length ? r3(rs.filter((r) => r.fkt !== null).reduce((a, r) => a + (r.fkt ?? 0), 0) / Math.max(1, rs.filter((r) => r.fkt !== null).length)) : null,
        firstKillZones: breakdown(fk, (r) => r.fkz, 8),
        firstDeathZones: breakdown(fd, (r) => r.fkz, 8),
        firstKillWeapons: breakdown(fk, (r) => r.fkw, 5).map((x) => ({ weapon: x.key, n: x.rounds })),
      },
      operator: { roundsWithOp: rs.filter((r) => r.op > 0).length, winWithOp: rate(rs.filter((r) => r.op > 0 && r.won).length, rs.filter((r) => r.op > 0).length), opponentOpRounds: rs.filter((r) => r.oop > 0).length },
      clutches: { played: rs.filter((r) => r.clutch !== null).length, won: rs.filter((r) => r.cw).length },
      breakdown: input.group_by ? breakdown(rs, keyOf[input.group_by], 30) : undefined,
    };
  },
});

const openingsToSites = tool({
  name: "opening_to_site",
  label: ({ team, map }) => `${team} openings → sites on ${title(map)}`,
  description:
    "How a team's round develops after the opening duel on one map. For each zone where the first kill or death happened, which site the spike went down on and how often they won. On attack this shows where they hit (or rotate to) after winning or losing an opening in a zone; on defense it shows where the attackers ended up planting. Use for 'if they get first kill in X, where do they go' questions.",
  schema: z.object({ team: z.string(), map: z.string(), side: SIDE.optional(), ...{ recent: RoundFilter.recent, opponent: RoundFilter.opponent, buy: RoundFilter.buy } }),
  run: async (input) => {
    const p = await team(input.team);
    const { scope, filters } = await scoped(p, input);
    const out: Record<string, unknown> = { team: p.team.name, filters };
    for (const side of input.side ? [input.side] : (["attacker", "defender"] as const)) {
      const rs = scope.rounds.filter((r) => r.side === side && r.fkz);
      const rows = [...countBy(rs, (r) => `${r.fk === 1 ? "they got first kill" : "they lost first duel"} @ ${r.fkz}`).entries()]
        .filter(([, v]) => v.length >= 2)
        .map(([k, v]) => {
          const sites = breakdown(v, (r) => r.plant ?? "no plant", 4).map((s) => `${s.key}: ${s.rounds} (won ${s.won})`);
          return { opening: k, rounds: v.length, won: v.filter((r) => r.won).length, winRate: rate(v.filter((r) => r.won).length, v.length), avgTime: r3(v.reduce((a, r) => a + (r.fkt ?? 0), 0) / v.length), endedAt: sites };
        })
        .sort((a, b) => b.rounds - a.rounds)
        .slice(0, 14);
      out[side] = { rounds: rs.length, rows };
    }
    return out;
  },
});

const players = tool({
  name: "players",
  label: ({ team, map }) => `${team} players${map ? ` on ${title(map)}` : ""}`,
  description: "Player stats for a team, recounted for the filtered rounds: kills and deaths per round, damage, KAST, headshots, first kills and deaths, clutches, utility use, Operator use and agents. Use to find who takes opening duels, who to target, who holds the Operator.",
  schema: z.object({ team: z.string(), ...RoundFilter }),
  run: async (input) => {
    const p = await team(input.team);
    const { scope, filters } = await scoped(p, input);
    // recount for the map too (the app shows season numbers when only a map is chosen)
    const pl = playersInScope(p, { ...scope, narrowed: scope.narrowed || !!scope.map }).filter((x) => x.rounds > 0);
    return {
      team: p.team.name, filters,
      players: pl.slice(0, 10).map((x) => ({
        name: x.name, rounds: x.rounds, agents: x.agents.slice(0, 3).map((a) => `${a.agent} ${a.rounds}`),
        kpr: r3(x.kpr), dpr: r3(x.dpr), adr: Math.round(x.adr), kast: r3(x.kast), hs: r3(x.hs), firstKills: x.fk, firstDeaths: x.fd, fkpr: r3(x.fkpr), fdpr: r3(x.fdpr),
        multiKills: x.mk, clutches: `${x.clutchW}/${x.clutch}`, utilPerRound: r3(x.utilPr), ultPerRound: r3(x.ultPr),
        operator: { rounds: x.op.rounds, rate: r3(x.op.rate), kills: x.op.kills, firstKills: x.op.fk },
      })),
    };
  },
});

const utility = tool({
  name: "utility",
  label: ({ team, map, agent }) => `${team} utility${agent ? ` (${agent})` : ""}${map ? ` on ${title(map)}` : ""}`,
  description: "A team's ability usage for the filtered rounds: casts per round on attack and defense, when in the round they are thrown (seconds after barriers drop), how often before first contact or after the plant, the zones they land in, and season damage/kills (left out when a filter other than the map is used, because they are not known per round). Filter by agent to see one player's utility.",
  schema: z.object({ team: z.string(), agent: z.string().optional(), ...RoundFilter }),
  run: async (input) => {
    const p = await team(input.team);
    const { scope, filters } = await scoped(p, input);
    let rows = abilitiesInScope(p, scope);
    if (input.agent) rows = rows.filter((a) => a.agent.toLowerCase() === input.agent!.toLowerCase());
    const ix = await index();
    return {
      team: p.team.name, filters, timeBins: ix.timeLabels,
      abilities: rows.slice(0, input.agent ? 8 : 18).map((a) => ({
        agent: a.agent, ability: a.ability, casts: a.casts, perRound: r3(a.perRound), atkPerRound: a.atkPerRound === null ? null : r3(a.atkPerRound), defPerRound: a.defPerRound === null ? null : r3(a.defPerRound),
        byTime: a.time, preContactShare: rate(a.preContact, a.casts), postPlantShare: rate(a.postPlant, a.casts),
        topZones: Object.entries(a.zones).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([z, n]) => `${z} ${n}`),
        // only known for the season: left out of a narrowed sample, where they would read as zero
        ...(!scope.narrowed && { damage: a.dmg, kills: a.kills }), winWhenUsed: rate(a.usedWon, a.usedRounds),
      })),
    };
  },
});

const operator = tool({
  name: "operator",
  label: ({ team, map }) => `${team} Operator${map ? ` on ${title(map)}` : ""}`,
  description: "A team's Operator habits over all their maps: who holds it, how often per map and side, kills, deaths and first kills with it, by buy type, where the OP kills happen, and how often the OP was bought, kept or (inferred) picked up. With a map it adds what the Operator page knows there: where it opens, tells for having one and for where it is, set-ups around it, purchase conditions and counters, each with counts and how strong the evidence is. Quote those counts, and never call anything a habit that is marked as not enough rounds.",
  schema: z.object({
    team: z.string(),
    map: RoundFilter.map,
    side: SIDE.optional().describe("Their side on that map. Defender when left out, where most Operators are."),
    us: z.string().optional().describe("Our team, so counters use our agents."),
  }),
  run: async ({ team: q, map, side, us }) => {
    const p = await team(q);
    const o = p.operator;
    const m = mapName(p, map);
    const onMap = m ? await operatorDigest(p.team.id, us ? (await team(us)).team.id : p.team.id, m, side === "attacker" ? 0 : 1).catch(() => "The Operator files are not built. Run `npm run operator`.") : undefined;
    return {
      team: p.team.name,
      holders: o.holders.slice(0, 5),
      roundsWithOpByTheirBuy: Object.fromEntries(Object.entries(o.byBuy).map(([b, [n, op]]) => [b, { rounds: n, withOp: op, rate: rate(op, n) }])),
      byMapSide: o.byMapSide,
      killZones: o.killZones.slice(0, 12),
      deathsToEnemyOp: o.deathsToOp,
      ...(m && { [`on ${title(m)}, their ${side === "attacker" ? "attack" : "defense"}`]: onMap }),
      source: o.src ? { ...o.src, note: "b bought, k kept, a/m picked up (inferred)" } : undefined,
    };
  },
});

const economy = tool({
  name: "economy",
  label: ({ team, map }) => `${team} economy${map ? ` on ${title(map)}` : ""}`,
  description: "Buy decisions and results: win rate for every pair of their buy vs the opponent's buy, what they buy on round 2/14 after winning or losing pistol, and win rates on pistols, bonus rounds and ecos.",
  schema: z.object({ team: z.string(), map: RoundFilter.map, recent: RoundFilter.recent, opponent: RoundFilter.opponent }),
  run: async (input) => {
    const p = await team(input.team);
    const { scope, filters } = await scoped(p, input);
    const rs = scope.rounds;
    const matrix = breakdown(rs, (r) => `${r.buy} vs ${r.obuy}`, 16);
    const r2 = rs.filter((r) => r.rn === 2 || r.rn === 14);
    return {
      team: p.team.name, filters,
      pistols: wl(rs.filter((r) => r.buy === "pistol")),
      afterPistolWin: { ...wl(r2.filter((r) => r.after === true)), theirBuy: breakdown(r2.filter((r) => r.after === true), (r) => r.buy).map((b) => `${b.key} ${b.rounds}`) },
      afterPistolLoss: { ...wl(r2.filter((r) => r.after === false)), theirBuy: breakdown(r2.filter((r) => r.after === false), (r) => r.buy).map((b) => `${b.key} ${b.rounds}`) },
      buyVsBuy: matrix,
      avgLoadout: rs.length ? Math.round(rs.reduce((a, r) => a + r.lv, 0) / rs.length) : null,
    };
  },
});

const unusual = tool({
  name: "compare_to_league",
  label: ({ team }) => `${team} vs league`,
  description: "How a team differs from the league average on every tracked metric (round win rates per side, pistol and eco results, first-kill share, plant rate, post-plant and retake win rates, tempo, Operator rate, utility, trades, clutches), sorted by how unusual it is, with a short counter idea for each.",
  schema: z.object({ team: z.string(), against: z.string().optional().describe("Optional second team (usually ours) to show its value next to theirs.") }),
  run: async ({ team: q, against }) => {
    const p = await team(q);
    const league = await loadLeague(p.team.circuit);
    const us = against ? await team(against) : undefined;
    const devs = deviations(p, league ?? undefined, us);
    return {
      team: p.team.name, league: league?.circuit, teamsInLeague: league?.teams.length,
      metrics: devs.slice(0, 20).map((d) => ({ metric: d.label, group: d.group, value: r3(d.value), leagueAvg: r3(d.mean), z: r3(d.z), rank: `${d.rank}/${d.of}`, ours: d.us === null ? undefined : r3(d.us), counter: adviceFor(d) || undefined })),
    };
  },
});

const headToHead = tool({
  name: "head_to_head",
  label: ({ team, opponent }) => `${team} vs ${opponent}`,
  description: "Every map two teams played against each other in the data, newest first, with score, who picked it and starting side, plus the predicted veto between them.",
  schema: z.object({ team: z.string(), opponent: z.string() }),
  run: async ({ team: a, opponent: b }) => {
    const p = await team(a);
    const o = await team(b);
    const games = p.games.filter((g) => g.oppId === o.team.id);
    return {
      team: p.team.name, opponent: o.team.name,
      maps: games.map((g) => ({ date: g.date.slice(0, 10), event: g.event, map: g.map, score: `${g.score}-${g.oscore}`, won: g.won, pick: g.pick, start: g.start })),
      predictedVetoIfWeStart: predictVeto(o, p, true).map((s) => `${s.step}. ${s.who === "us" ? o.team.name : s.who === "them" ? p.team.name : "decider"} ${s.action} ${s.map} — ${s.why}`),
    };
  },
});

const patterns = tool({
  name: "team_patterns",
  label: ({ team, map }) => `${team} patterns${map ? ` on ${title(map)}` : ""}`,
  description:
    "Precomputed behavior patterns for a team on each map: what they tend to do after an opening kill or death, rotations, utility habits, setups, retakes, post-plants, economy, and how they react to specific opponents. Each finding has a plain sentence, the number of rounds n behind it, the share (rate) with its 90% range (lo to hi), and the base it is compared with (against says what that is). Only findings whose range leaves out the base are listed; when nothing is listed for something, no clear pattern was found. Check this early for any 'how do they play X' question.",
  schema: z.object({ team: z.string(), map: z.string().optional(), side: SIDE.optional(), kind: z.string().optional().describe("opening, tempo, first-kill-rotation, rotation, utility, setup, retake, post-plant, vs-opponent or economy") }),
  run: async ({ team: q, map, side, kind }) => {
    const ix = await index();
    const t = resolveTeam(ix, q);
    if ("error" in t) throw new ToolError(t.error);
    const pat = await loadPatterns(t.id);
    if (!pat) return { team: t.name, available: false, note: "Pattern findings are not built yet on this machine. Use round_stats and opening_to_site instead." };
    if (!isCurrent(pat)) return { team: t.name, available: false, note: "The pattern findings on this machine were built before the current evidence rule and have to be built again (npm run pipeline). Use round_stats and opening_to_site instead." };
    const keep = (fs: Finding[]) => fs.filter((f) => isClear(f) && (!side || f.side === side) && (!kind || f.kind === kind));
    const maps = map ? { [map.toLowerCase()]: pat.maps[map.toLowerCase()] } : pat.maps;
    return {
      team: t.name,
      overall: map ? undefined : keep(pat.overall).slice(0, 12),
      maps: Object.fromEntries(Object.entries(maps).filter(([, v]) => v).map(([m, v]) => [m, { games: v.games, rounds: v.rounds, findings: keep(v.findings).slice(0, map ? 40 : 8) }])),
    };
  },
});

/* ------------------------------------------------------------------ drawing */

async function mapMeta(map: string): Promise<MapMeta> {
  const m = await loadMap(map.toLowerCase());
  if (!m) throw new ToolError(`No map file for ${map}.`);
  return m;
}

function places(m: MapMeta) {
  const out = new Map<string, [number, number]>();
  for (const c of m.callouts ?? []) out.set(c.name.toLowerCase(), [c.u, c.v]);
  for (const s of m.sites) if (!out.has(`${s.name.toLowerCase()} site`)) out.set(`${s.name.toLowerCase()} site`, [s.u, s.v]);
  out.set("attacker spawn", m.spawn.attacker);
  out.set("defender spawn", m.spawn.defender);
  return out;
}

const mapCallouts = tool({
  name: "map_callouts",
  label: ({ map }) => `${title(map)} callouts`,
  description: "The named places on a map (A Main, Mid Courtyard, B Site, ...) with their position (u right, v down, 0 to 1; defender spawn at the top, attacker spawn at the bottom). Call before draw_plan to use exact names.",
  schema: z.object({ map: z.string() }),
  run: async ({ map }) => {
    const m = await mapMeta(map);
    return { map: m.map, sites: m.sites.map((s) => s.name), places: [...places(m).entries()].map(([n, [u, v]]) => `${title(n)} (${r3(u)}, ${r3(v)})`) };
  },
});

const At = z.string().describe("A callout name from map_callouts, optionally with an offset like 'A Main+0.02,-0.01' (u, v).");

const drawPlan = tool({
  name: "draw_plan",
  label: ({ title: t }) => `Drew: ${t}`,
  description:
    "Draw a tactic on the map for the coach: agent positions, utility placements and movement arrows, by callout name. The app shows it in the chat and the coach can open it on the tactics board to edit. Use when asked to draw, show, plan a setup, execute, retake or counter. Place 5 agents per team you draw. Keep notes short (one line each, the timing or the call).",
  schema: z.object({
    map: z.string(),
    title: z.string().describe("Short name, e.g. 'B retake vs their Haven post-plant'"),
    side: z.enum(["attack", "defense"]).describe("The side of the team the plan is for"),
    for: z.enum(["us", "them"]).default("us").describe("us = a plan for our team; them = showing what the opponent does"),
    agents: z.array(z.object({ team: z.enum(["us", "them"]), agent: z.string(), at: At, note: z.string().optional() })).max(10),
    utility: z.array(z.object({ team: z.enum(["us", "them"]), agent: z.string(), ability: z.string(), at: At })).max(20).default([]),
    paths: z.array(z.object({ team: z.enum(["us", "them"]), label: z.string().optional(), via: z.array(At).min(2) })).max(12).default([]),
    notes: z.array(z.string()).max(8).default([]),
  }),
  run: async (input, ctx) => {
    const m = await mapMeta(input.map);
    const pl = places(m);
    const missing = new Set<string>();
    const where = (s: string): [number, number] => {
      const [name, off] = s.split("+");
      const base = pl.get(name.trim().toLowerCase());
      if (!base) {
        missing.add(name.trim());
        return [0.5, 0.5];
      }
      const [du, dv] = (off ?? "").split(",").map(Number);
      const clamp = (x: number) => Math.min(0.99, Math.max(0.01, x));
      return [clamp(base[0] + (du || 0)), clamp(base[1] + (dv || 0))];
    };
    const d: Drawing = {
      map: m.map, title: input.title, side: input.side, for: input.for,
      agents: input.agents.map((a) => { const [u, v] = where(a.at); return { team: a.team, agent: a.agent.toLowerCase(), u, v, at: a.at, note: a.note }; }),
      utility: input.utility.map((a) => { const [u, v] = where(a.at); return { team: a.team, agent: a.agent.toLowerCase(), ability: a.ability, u, v, at: a.at }; }),
      paths: input.paths.map((p) => ({ team: p.team, label: p.label, pts: p.via.map(where) })),
      notes: input.notes,
    };
    if (missing.size) {
      const names = [...pl.keys()].map(title).join(", ");
      throw new ToolError(`Unknown places: ${[...missing].join(", ")}. Use names from this list: ${names}`);
    }
    ctx.emitDrawing(d);
    return { drawn: true, note: "The coach can see the drawing now. Describe the plan in a few lines; don't repeat coordinates." };
  },
});

/* ------------------------------------------------------------------ registry */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TOOLS: CoachTool<any>[] = [listTeams, teamOverview, patterns, roundStats, openingsToSites, players, utility, operator, economy, unusual, headToHead, mapCallouts, drawPlan];

/** Tool definitions sent to Gemini, built once from the zod schemas. */
export const TOOL_DECLARATIONS: FunctionDeclaration[] = TOOLS.map((t) => {
  const { $schema: _drop, ...schema } = z.toJSONSchema(t.schema, { io: "input" }) as Record<string, unknown>;
  void _drop;
  return { name: t.name, description: t.description, parametersJsonSchema: schema };
});

export function toolLabel(name: string, input: unknown): string {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return name;
  const parsed = t.schema.safeParse(input);
  try {
    return parsed.success ? t.label(parsed.data) : name;
  } catch {
    return name;
  }
}

/** Runs one tool call. Returns the tool's output, or an error message the model can read. */
export async function runTool(name: string, input: unknown, ctx: ToolCtx): Promise<{ output?: unknown; content: string; isError: boolean }> {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { content: `Unknown tool ${name}.`, isError: true };
  const parsed = t.schema.safeParse(input);
  if (!parsed.success) return { content: `Invalid input: ${parsed.error.message}. Input was ${JSON.stringify(input)}`, isError: true };
  try {
    const output = await t.run(parsed.data, ctx);
    return { output, content: "", isError: false };
  } catch (e) {
    if (e instanceof ToolError) return { content: e.message, isError: true };
    console.error(`coach tool ${name} failed`, e);
    return { content: `The tool failed: ${(e as Error).message}`, isError: true };
  }
}
