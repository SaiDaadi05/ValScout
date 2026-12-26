import type { Model, Round, Spot } from "../playcall/model.ts";
import { count } from "../playcall/math.ts";
import type { Carry, How, OpData, OpGame, OpRow, Shot } from "./types.ts";

/** One round of the scouted team with everything known about its Operators. Slots are those of the Round. */
export interface OpRound {
  r: Round;
  id: string;
  /** position of the match in the season on this map */
  g: number;
  game: OpGame | null;
  /** null when the feed has no inventories for the round: unknown, which is not the same as no Operator */
  row: OpRow | null;
  /** own carriers, in the order they had it */
  own: Carry[];
  foe: Carry[];
  /** own carriers at the barrier drop */
  start: Carry[];
  /** the carrier the round is counted under: with two Operators, the one their usual Operator player has */
  lead: Carry | null;
  shots: Shot[];
}

export const HOW_NAME: Record<How, string> = {
  bought: "Bought",
  kept: "Kept from last round",
  handed: "Handed over by a teammate",
  given: "Bought by a teammate",
  own: "Picked up again",
  team: "Picked up from a teammate",
  enemy: "Taken from the other side",
  unknown: "Not known",
};
/** New at the barrier drop, whoever paid. */
export const isNew = (c: Carry) => c.how === "bought" || c.how === "given";
/** It survived the last round. */
export const isCarried = (c: Carry) => c.how === "kept" || c.how === "handed";

/** Puts the Operator files next to the rounds of the map. */
export function createHolders(M: Model, data: OpData) {
  const games = new Map(data.games.map((g) => [g.gid, g]));
  const rows = new Map<string, { row: OpRow; game: OpGame }>();
  for (const g of data.games) for (const row of g.rounds) rows.set(`${g.gid}|${row.rn}`, { row, game: g });

  const starts = new Map<string, number>();
  for (const g of data.games)
    for (const row of g.rounds) for (const c of row.carries) if (c.from === 0 && c.j < 5) starts.set(g.players[c.j], (starts.get(g.players[c.j]) ?? 0) + 1);
  const rank = (name: string) => starts.get(name) ?? 0;

  const all: OpRound[] = M.them.r.map((r) => {
    const game = games.get(M.them.games[r.g].gid) ?? null;
    const row = rows.get(`${M.them.games[r.g].gid}|${r.rn}`)?.row ?? null;
    const none: OpRound = { r, id: r.id, g: r.g, game, row: null, own: [], foe: [], start: [], lead: null, shots: [] };
    if (!row || !game) return none;
    const slot = (j: number) => r.pn.indexOf(game.players[j]);
    const carries = row.carries.flatMap((c) => {
      const j = slot(c.j);
      return j < 0 ? [] : [{ ...c, j, by: c.by === null ? null : slot(c.by) }];
    });
    const own = carries.filter((c) => c.j < 5).sort((a, b) => a.from - b.from);
    const start = own.filter((c) => c.from === 0).sort((a, b) => rank(r.pn[b.j]) - rank(r.pn[a.j]));
    return {
      ...none,
      row,
      own,
      foe: carries.filter((c) => c.j > 4).sort((a, b) => a.from - b.from),
      start,
      lead: start[0] ?? null,
      shots: row.shots.map((s) => ({ ...s, j: slot(s.j), at: slot(s.at) })).filter((s) => s.j >= 0 && s.at >= 0),
    };
  });
  const byId = new Map(all.map((o) => [o.id, o]));

  const endOf = (o: OpRound, c: Carry) => Math.min(c.to ?? o.r.dur, o.r.dur);
  const holds = (o: OpRound, c: Carry, t: number) => t >= c.from && (c.to === null || t < c.to) && t <= o.r.dur;
  /** Where a carrier is at a second, or where they last were with it. Null when no record is close enough to say. */
  function spot(o: OpRound, c: Carry, t: number): Spot | null {
    const p = M.at(o.r, c.j, Math.max(0, Math.min(t, endOf(o, c) - 0.05)));
    return p && p.q <= 1 ? p : null;
  }
  const callout = (p: { u: number; v: number }) => M.floor.calloutAt(p.u, p.v);
  const zone = (p: { u: number; v: number }) => M.map.reg[callout(p)];
  /** Name of a callout with its site letter, which the official list leaves out for some: "C Cubby". */
  const place = (c: number) => {
    const [name, z] = [M.names[c], M.map.reg[c]];
    return !M.sites.includes(z) || name.startsWith(`${z} `) || M.sites.some((s) => name.startsWith(`${s} `)) ? name : `${z} ${name}`;
  };
  const name = (o: OpRound, c: Carry) => o.r.pn[c.j];
  const agent = (o: OpRound, c: Carry) => o.r.ag[c.j];
  const shotsOf = (o: OpRound, c: Carry) => o.shots.filter((s) => s.j === c.j && s.t >= c.from - 0.5 && (c.to === null || s.t <= c.to + 1.5));

  /** The first time the carrier hurts somebody with the Operator, is hurt, or is killed. */
  function contact(o: OpRound, c: Carry): { t: number; won: boolean; u: number; v: number; foe: number | null; to: [number, number] | null } | null {
    const hit = shotsOf(o, c)[0];
    const hurt = o.r.E.find((e) => e[0] >= c.from && (c.to === null || e[0] <= c.to + 0.5) && ((e[1] === c.j && e[4] > 0) || (e[2] === c.j && e[3] > 0)));
    const died = c.end === "died" ? o.r.K.find((k) => k[2] === c.j) : undefined;
    const t = Math.min(hit?.t ?? Infinity, hurt?.[0] ?? Infinity, died?.[0] ?? Infinity);
    if (t === Infinity) return null;
    const won = hit !== undefined && hit.t <= t + 0.3;
    const at = (won && hit.from) || (died && died[0] === t && c.lost) || null;
    const p = at ? { u: at[0], v: at[1] } : M.at(o.r, c.j, Math.max(0, t - 0.05));
    if (!p) return null;
    const foe = won ? hit.at : died && died[0] === t ? died[1] : hurt ? (hurt[1] === c.j ? hurt[2] : hurt[1]) : null;
    const to = won ? hit.to : died && died[0] === t ? ([died[4], died[5]] as [number, number]) : null;
    return { t, won, u: p.u, v: p.v, foe, to };
  }

  /** Everyone who had an Operator at the barrier drop in these rounds, most rounds first. */
  const players = (os: OpRound[]) => count(os.flatMap((o) => o.start.map((c) => name(o, c))), (n) => n);

  /** The carrier in question: a named player's, or the one the round is counted under. */
  const pick = (o: OpRound, player?: string | null) => (player ? (o.start.find((c) => name(o, c) === player) ?? null) : o.lead);

  return { all, byId, endOf, holds, spot, callout, zone, place, name, agent, shotsOf, contact, players, pick, rank };
}
export type Holders = ReturnType<typeof createHolders>;
