import type { AbilityRow, Side, TeamProfile } from "./types";
import type { Scope } from "./filters";

const TIME_BINS = [0, 10, 20, 30, 45, 60, 80, 100];

function tbin(t: number) {
  if (t < 0) return 0;
  let i = 0;
  while (i < TIME_BINS.length && TIME_BINS[i] <= t) i++;
  return i;
}

/**
 * Ability usage recounted from the cast log for the rounds in scope.
 * Falls back to the season totals when the data has no cast log.
 * Damage and kills from abilities are only known for the whole season, so they are kept only when nothing is filtered.
 */
export function abilitiesInScope(team: TeamProfile, scope: Scope): AbilityRow[] {
  const log = team.castLog;
  const keys = team.castKeys;
  if (!log || !keys) return team.abilities;
  const zones = team.zones ?? [];
  // rounds each agent was on the field for this team (or for the chosen player)
  const gameAgents = new Map<string, { id: string; agent: string | null }[]>();
  for (const g of team.games) gameAgents.set(g.gid, g.players);
  const agentRounds = new Map<string, { all: number; attacker: number; defender: number }>();
  for (const r of scope.rounds) {
    for (const p of gameAgents.get(r.gid) ?? []) {
      if (!p.agent || !scope.playerOk(p.id)) continue;
      const x = agentRounds.get(p.agent) ?? { all: 0, attacker: 0, defender: 0 };
      x.all++;
      x[r.side as Side]++;
      agentRounds.set(p.agent, x);
    }
  }
  type Acc = { casts: number; atk: number; def: number; time: number[]; post: number; pre: number; used: Set<number>; won: Set<number>; situ: Record<string, number>; zones: Record<string, number> };
  const acc = new Map<number, Acc>();
  for (const [ri, pid, k, t, flags, zi] of log) {
    if (!scope.okRound[ri] || !scope.playerOk(pid)) continue;
    const r = team.rounds[ri];
    let a = acc.get(k);
    if (!a) {
      a = { casts: 0, atk: 0, def: 0, time: TIME_BINS.map(() => 0).concat(0), post: 0, pre: 0, used: new Set(), won: new Set(), situ: {}, zones: {} };
      acc.set(k, a);
    }
    a.casts++;
    if (r.side === "attacker") a.atk++;
    else a.def++;
    a.time[tbin(t)]++;
    if (flags & 1) a.pre++;
    if (flags & 2) a.post++;
    a.used.add(ri);
    if (r.won) a.won.add(ri);
    if (keys[k][2] === "ULTIMATE") {
      const s = r.side === "attacker" ? (flags & 2 ? "Post-plant" : "Execute / entry") : flags & 2 ? "Retake" : "Site hold";
      a.situ[s] = (a.situ[s] ?? 0) + 1;
    }
    if (zi >= 0) a.zones[zones[zi]] = (a.zones[zones[zi]] ?? 0) + 1;
  }
  const season = new Map(team.abilities.map((x) => [`${x.agent}|${x.ability}|${x.slot}`, x]));
  const rows: AbilityRow[] = [];
  for (const [k, a] of acc) {
    const [agent, ability, slot] = keys[k];
    if (!agent || a.casts < 2) continue;
    const ar = agentRounds.get(agent) ?? { all: 0, attacker: 0, defender: 0 };
    const full = season.get(`${agent}|${ability}|${slot}`);
    const z = Object.entries(a.zones).sort((x, y) => y[1] - x[1]).slice(0, 6);
    rows.push({
      agent, ability, slot, casts: a.casts,
      perRound: ar.all ? a.casts / ar.all : 0,
      atkPerRound: ar.attacker ? a.atk / ar.attacker : null,
      defPerRound: ar.defender ? a.def / ar.defender : null,
      time: a.time, postPlant: a.post, preContact: a.pre,
      dmg: !scope.narrowed && full ? full.dmg : 0,
      kills: !scope.narrowed && full ? full.kills : 0,
      usedRounds: a.used.size, usedWon: a.won.size, situ: a.situ, zones: Object.fromEntries(z),
    });
  }
  const order = (agent: string) => -(agentRounds.get(agent)?.all ?? 0);
  return rows.sort((x, y) => order(x.agent) - order(y.agent) || (x.slot ?? "").localeCompare(y.slot ?? "") || y.casts - x.casts);
}

/** Maps played per agent within scope, for the agent picker. */
export function agentPoolInScope(team: TeamProfile, scope: Scope) {
  const c = new Map<string, number>();
  for (const g of scope.games) for (const p of g.players) if (p.agent && scope.playerOk(p.id)) c.set(p.agent, (c.get(p.agent) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([agent, maps]) => ({ agent, maps }));
}
