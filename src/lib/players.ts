import type { Player, TeamProfile } from "./types";
import type { Scope } from "./filters";

/**
 * Player stats recounted from the per-round player lines for the rounds in scope.
 * Without those lines (older data) the season numbers are returned unchanged.
 */
export function playersInScope(team: TeamProfile, scope: Scope): Player[] {
  if (!scope.narrowed || !team.rounds.some((r) => r.ps)) return team.players;
  type Acc = { rounds: number; atk: number; def: number; k: number; d: number; fk: number; fd: number; kast: number; traded: number; dmg: number; hs: number; hits: number; util: number; ult: number; clutch: number; clutchW: number; mk: number; mk3: number; opR: number; opK: number; opFk: number; opD: number; opW: number; opAtk: number; opDef: number };
  const acc = new Map<string, Acc>();
  for (const r of scope.rounds) {
    const op = new Set(r.oph ?? []);
    for (const [pid, k, died, fk, fd, kast, traded, dmg, hs, hits, util, ult, clutch, opk] of r.ps ?? []) {
      const a = acc.get(pid) ?? { rounds: 0, atk: 0, def: 0, k: 0, d: 0, fk: 0, fd: 0, kast: 0, traded: 0, dmg: 0, hs: 0, hits: 0, util: 0, ult: 0, clutch: 0, clutchW: 0, mk: 0, mk3: 0, opR: 0, opK: 0, opFk: 0, opD: 0, opW: 0, opAtk: 0, opDef: 0 };
      a.rounds++;
      if (r.side === "attacker") a.atk++;
      else a.def++;
      a.k += k;
      a.d += died;
      a.fk += fk;
      a.fd += fd;
      a.kast += kast;
      a.traded += traded;
      a.dmg += dmg;
      a.hs += hs;
      a.hits += hits;
      a.util += util;
      a.ult += ult;
      a.clutch += clutch;
      a.clutchW += clutch && r.won ? 1 : 0;
      a.mk += k >= 2 ? 1 : 0;
      a.mk3 += k >= 3 ? 1 : 0;
      if (op.has(pid)) {
        a.opR++;
        a.opK += opk;
        a.opD += died;
        a.opW += r.won ? 1 : 0;
        a.opFk += fk && r.fkw === "operator" ? 1 : 0;
        if (r.side === "attacker") a.opAtk++;
        else a.opDef++;
      }
      acc.set(pid, a);
    }
  }
  const agents = new Map<string, Map<string, number>>();
  const inScope = new Set(scope.games.map((g) => g.gid));
  for (const g of team.games) {
    if (!inScope.has(g.gid)) continue;
    for (const p of g.players) {
      if (!p.agent) continue;
      const m = agents.get(p.id) ?? new Map<string, number>();
      m.set(p.agent, (m.get(p.agent) ?? 0) + 1);
      agents.set(p.id, m);
    }
  }
  const abil = new Map<string, Map<number, number>>();
  for (const [ri, pid, k] of team.castLog ?? []) {
    if (!scope.okRound[ri]) continue;
    const m = abil.get(pid) ?? new Map<number, number>();
    m.set(k, (m.get(k) ?? 0) + 1);
    abil.set(pid, m);
  }
  const season = new Map(team.players.map((p) => [p.id, p]));
  const out: Player[] = [];
  for (const p of team.players) {
    const a = acc.get(p.id);
    if (!a || !a.rounds) continue;
    const n = a.rounds;
    const ag = [...(agents.get(p.id) ?? new Map()).entries()].sort((x, y) => y[1] - x[1]);
    const agMaps = ag.reduce((s, [, c]) => s + c, 0) || 1;
    out.push({
      ...season.get(p.id)!,
      rounds: n,
      // agent share by maps played in scope, scaled to rounds so the cards read the same
      agents: ag.map(([agent, c]) => ({ agent, rounds: Math.round((c / agMaps) * n) })),
      k: a.k, d: a.d, kpr: a.k / n, dpr: a.d / n, adr: a.dmg / n, kd: a.d ? a.k / a.d : a.k,
      hs: a.hits ? a.hs / a.hits : 0, fk: a.fk, fd: a.fd, fkpr: a.fk / n, fdpr: a.fd / n, kast: a.kast / n,
      mk: a.mk, mk3: a.mk3, clutch: a.clutch, clutchW: a.clutchW, traded: a.d ? a.traded / a.d : 0,
      utilPr: a.util / n, ultPr: a.ult / n, abilDmgPr: NaN, abilKills: NaN, atkRounds: a.atk, defRounds: a.def,
      op: { rounds: a.opR, rate: a.opR / n, kills: a.opK, fk: a.opFk, deaths: a.opD, won: a.opW, atk: a.opAtk, def: a.opDef },
      abilities: [...(abil.get(p.id) ?? new Map()).entries()]
        .sort((x, y) => y[1] - x[1])
        .slice(0, 8)
        .map(([k, casts]) => {
          const [agent, ability, slot] = team.castKeys![k];
          return { agent, ability, slot, casts };
        }),
    });
  }
  return out.sort((x, y) => y.rounds - x.rounds);
}
