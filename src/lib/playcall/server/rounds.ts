import type { Buy, GameRow, Replay } from "../../types.ts";
import type { Cast, GameInfo, Kill, RawRound, TeamRounds } from "../types.ts";
import { shortTeam } from "../names.ts";

const BUYS: Buy[] = ["pistol", "eco", "half", "full"];
/** Faster than anyone moves without an ability, in metres a second: such a sample is a feed error. */
const TOO_FAST = 14;

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Numbers abilities and weapons once for a whole matchup. */
export class Names {
  abilities: [string, string, string][] = [];
  weapons: string[] = [];
  private ab = new Map<string, number>();
  private wp = new Map<string, number>();
  ability(name: string, slot: string, agent: string) {
    let i = this.ab.get(name);
    if (i === undefined) {
      i = this.abilities.length;
      this.ab.set(name, i);
      this.abilities.push([name, slot, agent]);
    }
    return i;
  }
  weapon(name: string | null) {
    const n = name ?? "";
    let i = this.wp.get(n);
    if (i === undefined) {
      i = this.weapons.length;
      this.wp.set(n, i);
      this.weapons.push(n);
    }
    return i;
  }
}

/** What the optional positions step adds to one match: a snapshot of all ten players about once a second. */
export interface Positions {
  players: string[];
  /** p: [t, u, v, u, v, ...] in tenths and thousandths, -1 for unknown; d: [t, attacker, victim, damage, weapon] */
  rounds: Record<string, { p: number[][]; d: [number, number, number, number, string][] }>;
}

/** Merges the recorded spots of one player with the spots of their kills and death, and drops feed errors. */
function samples(track: number[] | undefined, extra: [number, number, number][], mpu: number): number[] {
  const all: [number, number, number][] = [];
  for (let i = 0; track && i + 2 < track.length; i += 3) all.push([track[i], track[i + 1], track[i + 2]]);
  all.push(...extra);
  all.sort((a, b) => a[0] - b[0]);
  const out: number[] = [];
  all.forEach((q, i) => {
    const n = out.length;
    if (n) {
      const dt = q[0] - out[n - 3];
      if (dt < 0.5) return;
      const m = Math.hypot(q[1] - out[n - 2], q[2] - out[n - 1]) * mpu;
      if (m / Math.max(0.4, dt) > TOO_FAST && i !== all.length - 1) return;
    }
    out.push(Math.round(q[0] * 10) / 10, r3(q[1]), r3(q[2]));
  });
  return out;
}

/** Every full round of one match, seen from one team. */
export function roundsOf(replay: Replay, team: string, g: number, names: Names, mpu: number, positions?: Positions): RawRound[] {
  const ids = Object.keys(replay.teams);
  const foe = ids.find((t) => t !== team);
  if (!foe || !ids.includes(team)) return [];
  const of = (t: string) =>
    Object.keys(replay.players)
      .filter((p) => replay.players[p].team === t)
      .slice(0, 5);
  const slots = [...of(team), ...of(foe)];
  if (slots.length !== 10) return [];
  const slot = new Map(slots.map((p, i) => [p, i]));
  const score: [number, number] = [0, 0];
  return replay.rounds.flatMap((x) => {
    if (!x.sides[team] || !x.sides[foe] || !x.win) return [];
    const s = x.sides[team] === "attacker" ? 0 : 1;
    const w = x.win === team ? 1 : 0;
    const extra: [number, number, number][][] = slots.map(() => []);
    const K: Kill[] = [];
    for (const [t, k, v, weapon, kuv, vuv] of x.kills) {
      const a = slot.get(k);
      const b = slot.get(v);
      if (a === undefined || b === undefined || a === b) continue;
      if (kuv) extra[a].push([t, ...kuv]);
      if (vuv) extra[b].push([t, ...vuv]);
      const from = kuv ?? vuv;
      const to = vuv ?? kuv;
      if (!from || !to) continue;
      K.push([t, a, b, names.weapon(weapon), from[0], from[1], to[0], to[1]]);
    }
    const more = positions?.rounds[x.rn];
    for (const p of more?.p ?? []) {
      if (p[0] / 10 > x.dur + 1) break;
      positions!.players.forEach((id, i) => {
        const j = slot.get(id);
        const died = K.find((k) => k[2] === j)?.[0] ?? Infinity;
        if (j !== undefined && p[i * 2 + 1] >= 0 && p[0] / 10 <= died) extra[j].push([p[0] / 10, p[i * 2 + 1] / 1000, p[i * 2 + 2] / 1000]);
      });
    }
    const E: RawRound["E"] = [];
    for (const [ms, a, v, dmg] of more?.d ?? []) {
      const one = slot.get(positions!.players[a]);
      const two = slot.get(positions!.players[v]);
      const t = ms / 10;
      if (one === undefined || two === undefined) continue;
      const open = E.find((e) => t - e[0] <= 2.5 && ((e[1] === one && e[2] === two) || (e[1] === two && e[2] === one)));
      if (!open) E.push([t, one, two, dmg, 0]);
      else open[open[1] === one ? 3 : 4] += dmg;
    }
    const C: Cast[] = [];
    for (const [t, p, name, slotName, uv, aim] of x.casts) {
      const j = slot.get(p);
      // a cast long before the barriers drop belongs to the warm-up, not to the round
      if (j === undefined || !uv || !name || t < -45) continue;
      C.push([
        t,
        j,
        names.ability(name, slotName ?? "", replay.players[p].agent ?? ""),
        uv[0],
        uv[1],
        aim && (aim[0] || aim[1]) ? Math.round((Math.atan2(aim[1], aim[0]) * 180) / Math.PI) : null,
      ]);
    }
    const row: RawRound = {
      g,
      rn: x.rn,
      s,
      w,
      b: BUYS.indexOf(x.buy[team]),
      o: BUYS.indexOf(x.buy[foe]),
      lv: Math.round(((x.lv[team] ?? 0) - (x.lv[foe] ?? 0)) / 200) / 100,
      sc: [score[0], score[1]],
      site: x.plant?.site ?? null,
      pt: x.plant ? x.plant.t : null,
      puv: x.plant?.uv ?? null,
      by: x.plant ? (slot.get(x.plant.by) ?? null) : null,
      df: x.defuse?.t ?? null,
      dur: x.dur,
      pn: slots.map((p) => replay.players[p].name),
      ag: slots.map((p) => replay.players[p].agent ?? ""),
      wp: slots.map((p) => names.weapon(x.weapons[p] ?? null)),
      S: slots.map((p, i) => samples(x.trk?.[p], extra[i], mpu)),
      K: K.sort((a, b) => a[0] - b[0]),
      C: C.sort((a, b) => a[0] - b[0]),
      E,
    };
    score[w ? 0 : 1]++;
    return [row];
  });
}

/** All rounds of one team on one map, oldest match first. `all` holds its matches on every map. */
export function teamRounds(
  id: string,
  name: string,
  all: GameRow[],
  rows: GameRow[],
  replays: Map<string, Replay>,
  positions: Map<string, Positions>,
  names: Names,
  mpu: number,
): TeamRounds {
  const games: GameInfo[] = [];
  const r: RawRound[] = [];
  for (const row of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.gid.localeCompare(b.gid))) {
    const replay = replays.get(row.gid);
    if (!replay) continue;
    const rounds = roundsOf(replay, id, games.length, names, mpu, positions.get(row.gid));
    if (rounds.length < 10) continue;
    games.push({ gid: row.gid, date: row.date, opp: shortTeam(row.opp), oppId: row.oppId, event: row.event, stage: row.stage });
    r.push(...rounds);
  }
  const last = [...all].sort((a, b) => b.date.localeCompare(a.date))[0];
  return { id, name: shortTeam(name), five: (last?.players ?? []).slice(0, 5).map((p) => ({ name: p.name, agent: p.agent ?? "" })), games, r };
}
