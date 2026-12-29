import type { Engine } from "@/lib/playcall/engine";
import type { Round } from "@/lib/playcall/model";
import { count, interval, mean, median } from "@/lib/playcall/math";
import { abilityName, agentName, roleOf } from "@/lib/playcall/names";
import type { League, Player, TeamProfile } from "@/lib/types";
import type { Economy, EcoRound, Kit } from "./economy";
import { CLOSE, type Duel, type Fights } from "./fights";

/** Something a player does, with the rounds behind it. Never a guess: k of n is always there. */
export interface Trait {
  key: "first" | "spot" | "alone" | "with" | "traded" | "clutch" | "operator" | "utility" | "gun";
  /** two or three words: "Fights first" */
  head: string;
  /** one sentence a coach would say */
  line: string;
  k: number;
  n: number;
  /** the same count for the average teammate, when that means something */
  team: { k: number; n: number } | null;
  /** 0 to 1, how far it stands out */
  weight: number;
  rs: Round[];
  /** second to open those rounds at */
  t: number | null;
}

/** Everything about one of their players: season numbers on every map, and how they play this one. */
export function createPeople(E: Engine, season: TeamProfile, league: League, eco: Economy, F: Fights) {
  const { M, V } = E;
  const T = M.them;
  const byName = new Map(season.players.map((p) => [p.name, p]));

  /** Share of league players this one is ahead of, or null without league numbers. Season, every map. */
  function rank(key: string, v: number): number | null {
    const L = league.players?.[key];
    return L?.length ? L.filter((x) => x < v).length / L.length : null;
  }

  const memo = new Map<string, unknown>();
  function once<X>(key: string, rs: Round[], make: () => X): X {
    const had = memo.get(key) as { rs: Round[]; v: X } | undefined;
    if (had && had.rs === rs) return had.v;
    const v = make();
    memo.set(key, { rs, v });
    return v;
  }

  /** One player over a set of rounds on this map. Use attack or defense rounds, not both together, for places. */
  function on(name: string, rs: Round[]) {
    return once(`on|${name}|${rs[0]?.s ?? ""}`, rs, () => {
      const P = V.profile(name, T, rs);
      const duels = F.list(P.rs).filter((d) => d.player === name);
      const kills = duels.filter((d) => d.won);
      const deaths = duels.filter((d) => !d.won);
      const opened = duels.filter((d) => d.opening);
      const habit = V.habit(P);
      const thrown = V.thrown(P.rs, -5, 100).map((x) => ({ ...x, cs: x.cs.filter((c) => c.player === name) })).filter((x) => x.cs.length)
        .map((x) => ({ a: x.a, name: abilityName(x.a), n: new Set(x.cs.map((c) => c.r)).size, cs: x.cs, t: median(x.cs.map((c) => c.t)) ?? 0 }))
        .sort((a, b) => b.n - a.n);
      const firstKill = P.rs.flatMap((r) => { const d = F.of(r).find((q) => q.player === name); return d ? [d.t] : []; });
      return {
        name, P, rs: P.rs, n: P.rs.length, won: P.rs.filter((r) => r.w).length,
        agents: count(P.rs, (r) => r.ag[P.slot(r)]),
        duels, kills, deaths,
        opened, openedWon: opened.filter((d) => d.won).length,
        /** their deaths answered within 5 s */
        traded: { k: deaths.filter((d) => d.answer).length, n: deaths.length },
        /** times they answered a teammate's death */
        trades: kills.filter((d) => d.answers).length,
        multi: F.multi(P.rs).filter((x) => x.player === name),
        /** seconds into the round of their first kill or death */
        contact: median(firstKill),
        dist: median(kills.map((d) => d.dist)),
        zones: F.group(duels, (d) => d.zone),
        places: F.group(duels, (d) => d.callout),
        habit,
        thrown,
        /** no teammate within 20 m, counted at 1:30, 1:20 and 1:10 where both places are recorded */
        alone: { k: P.alone, n: P.known },
        mates: P.mates,
      };
    });
  }
  type On = ReturnType<typeof on>;

  /** What they hold, on every map: rounds per weapon at the barrier drop, and how they came to it. */
  function armory(name: string, rs: EcoRound[] = eco.rounds) {
    const kits = rs.filter((r) => r.b !== 0).flatMap((r) => { const k = r.own.find((x) => x?.name === name); return k ? [{ r, k: k as Kit }] : []; });
    return { kits, n: kits.length, guns: count(kits, (x) => x.k.gun || "none"), how: count(kits, (x) => x.k.how), value: mean(kits.map((x) => x.k.value)) };
  }

  const mateMean = (names: string[], rs: Round[], f: (o: On) => { k: number; n: number }) => {
    const all = names.map((n) => f(on(n, rs)));
    return { k: all.reduce((s, x) => s + x.k, 0), n: all.reduce((s, x) => s + x.n, 0) };
  };

  /** What stands out about a player on these rounds, strongest first. Only things their own rounds show clearly. */
  function traits(name: string, rs: Round[]): Trait[] {
    return once(`traits|${name}|${rs[0]?.s ?? ""}`, rs, () => {
      const o = on(name, rs);
      if (o.n < 6) return [];
      const others = T.lineup.filter((n) => n !== name && on(n, rs).n >= 6);
      const out: Trait[] = [];
      const add = (x: Trait) => out.push(x);
      const lean = (k: number, n: number, team: { k: number; n: number }) => {
        const [lo, hi] = interval(k, n);
        const t = team.k / Math.max(1, team.n);
        return { t, up: lo > t, down: hi < t, by: Math.abs(k / Math.max(1, n) - t) };
      };
      const verb = o.rs[0].s === 0 ? "attack" : "defense";
      {
        const team = mateMean(others, rs, (x) => ({ k: x.opened.length, n: x.n }));
        const q = lean(o.opened.length, o.n, team);
        if (q.up) add({ key: "first", head: "Fights first", line: `${name} is in the first fight of ${o.opened.length} of ${o.n} ${verb} rounds and wins ${o.openedWon} of them.`, k: o.opened.length, n: o.n, team, weight: q.by * 2, rs: o.opened.map((d) => d.r), t: null });
        else if (q.down && o.n >= 15) add({ key: "first", head: "Stays out of the first fight", line: `${name} is in the first fight of only ${o.opened.length} of ${o.n} ${verb} rounds.`, k: o.opened.length, n: o.n, team, weight: q.by, rs: o.opened.map((d) => d.r), t: null });
      }
      if (o.habit && o.habit.share >= 0.4 && o.habit.t >= 10)
        add({ key: "spot", head: `Starts at ${o.habit.callout}`, line: `At ${clockOf(o.habit.t)} ${name} is at ${o.habit.callout} in ${o.habit.k} of ${o.habit.n} rounds.`, k: o.habit.k, n: o.habit.n, team: null, weight: o.habit.share * 0.7, rs: o.habit.rs, t: o.habit.t });
      if (o.alone.n >= 15) {
        const team = mateMean(others, rs, (x) => x.alone);
        const q = lean(o.alone.k, o.alone.n, team);
        if (q.up) add({ key: "alone", head: "Plays alone", line: `No teammate within ${CLOSE} m in ${o.alone.k} of ${o.alone.n} recorded moments early in the round.`, k: o.alone.k, n: o.alone.n, team, weight: q.by * 1.6, rs: o.rs, t: 20 });
        else if (o.mates[0] && o.mates[0][1] / o.alone.n >= 0.4)
          add({ key: "with", head: `Moves with ${o.mates[0][0]}`, line: `${o.mates[0][0]} is the closest teammate in ${o.mates[0][1]} of ${o.alone.n} recorded moments early in the round.`, k: o.mates[0][1], n: o.alone.n, team: null, weight: (o.mates[0][1] / o.alone.n) * 0.6, rs: o.rs, t: 20 });
      }
      if (o.traded.n >= 12) {
        const team = mateMean(others, rs, (x) => x.traded);
        const q = lean(o.traded.k, o.traded.n, team);
        if (q.up || q.down)
          add({ key: "traded", head: q.up ? "Dies with help close" : "Dies untraded", line: `Teammates answered ${o.traded.k} of ${o.traded.n} of ${name}'s deaths within 5 s.`, k: o.traded.k, n: o.traded.n, team, weight: q.by * 1.4, rs: o.deaths.filter((d) => !!d.answer === q.up).map((d) => d.r), t: null });
      }
      // only with the agent they play here now: habits with an old agent's abilities are gone
      const agent = M.agentNow(T, name);
      const same = o.rs.filter((r) => r.ag[o.P.slot(r)] === agent);
      const top = same.length < 6 ? undefined : V.thrown(same, -5, 40).map((x) => ({ a: x.a, cs: x.cs.filter((c) => c.player === name) })).filter((x) => x.cs.length)
        .map((x) => ({ name: abilityName(x.a), n: new Set(x.cs.map((c) => c.r)).size, cs: x.cs, t: median(x.cs.map((c) => c.t)) ?? 0 })).sort((a, b) => b.n - a.n)[0];
      if (top && top.n / same.length >= 0.5) add({ key: "utility", head: `${top.name} early`, line: `On ${agentName(agent)} ${name} uses ${top.name} in the first 40 s of ${top.n} of ${same.length} rounds, usually around ${clockOf(top.t)}.`, k: top.n, n: same.length, team: null, weight: (top.n / same.length) * 0.35, rs: top.cs.map((c) => c.r).filter((r, i, a) => a.indexOf(r) === i), t: top.t });
      const op = o.rs.filter((r) => r.O?.some(([j, from]) => j === P5(r, name) && from === 0));
      if (op.length >= 5 && op.length / o.n >= 0.15) add({ key: "operator", head: "Carries the Operator", line: `${name} starts ${op.length} of ${o.n} ${verb} rounds with an Operator.`, k: op.length, n: o.n, team: null, weight: 0.3 + op.length / o.n, rs: op, t: 0 });
      return out.sort((a, b) => b.weight - a.weight);
    });
  }
  const P5 = (r: Round, name: string) => r.pn.indexOf(name);

  /** Suggestions, never findings: each leans on one trait and says so. */
  function prepare(name: string, rs: Round[]): { text: string; from: Trait }[] {
    return traits(name, rs).flatMap((x) => {
      const atk = rs[0]?.s === 0;
      const text = {
        first: x.head === "Fights first" ? (atk ? `Hold the first angle with two. ${name} usually comes to it.` : `Bait the first peek, then trade ${name}.`) : null,
        spot: atk ? `Have somebody check ${x.head.replace("Starts at ", "")} early.` : `Use utility on ${x.head.replace("Starts at ", "")} before you walk in.`,
        alone: `Send two at ${name}. Help is usually more than ${CLOSE} m away.`,
        with: `Where ${name} is, expect ${x.head.replace("Moves with ", "")} close behind.`,
        traded: x.head === "Dies untraded" ? `Take the fight with ${name}. The answer rarely comes.` : `After killing ${name}, move. A teammate answers fast.`,
        utility: `Wait out ${x.head.replace(" early", "")} before you commit.`,
        operator: `Smoke or flash the long angles before you cross.`,
        clutch: null,
        gun: null,
      }[x.key];
      return text ? [{ text, from: x }] : [];
    });
  }

  /** Name, agent, role and season line. The agent is the one they had last on this map. */
  function who(name: string) {
    const p = byName.get(name) as Player | undefined;
    const agent = M.agentNow(T, name) || p?.agents[0]?.agent || "";
    return {
      name, agent, agentName: agentName(agent), role: roleOf(agent) || "Flex", season: p ?? null,
      rank: p ? { kpr: rank("kpr", p.kpr), adr: rank("adr", p.adr), fkpr: rank("fkpr", p.fkpr), kast: rank("kast", p.kast) } : null,
      /** agents on every map, most played first: rounds per agent */
      pool: p?.agents ?? [],
      onMap: T.lineup.includes(name),
    };
  }

  /** Season lines per map, both sides, from the recorded round lines of every map. */
  function maps(name: string) {
    const id = byName.get(name)?.id;
    const all = new Map<string, { map: string; n: number; w: number; k: number; d: number; fk: number; fd: number; dmg: number; atk: number; def: number }>();
    for (const r of season.rounds) {
      const l = r.ps?.find((x) => x[0] === id);
      if (!l) continue;
      const m = all.get(r.m) ?? { map: r.m, n: 0, w: 0, k: 0, d: 0, fk: 0, fd: 0, dmg: 0, atk: 0, def: 0 };
      m.n++;
      m.w += r.won ? 1 : 0;
      m.k += l[1];
      m.d += l[2];
      m.fk += l[3];
      m.fd += l[4];
      m.dmg += l[7];
      if (r.side === "attacker") m.atk++;
      else m.def++;
      all.set(r.m, m);
    }
    return [...all.values()].sort((a, b) => b.n - a.n);
  }
  /** Attack next to defense over the season: kills, deaths and first fights per round. */
  function sides(name: string, map?: string) {
    const id = byName.get(name)?.id;
    const side = (s: string) => {
      const L = season.rounds.filter((r) => r.side === s && (!map || r.m === map)).flatMap((r) => { const l = r.ps?.find((x) => x[0] === id); return l ? [l] : []; });
      const sum = (i: 1 | 2 | 3 | 4 | 5 | 6 | 7) => L.reduce((a, l) => a + (l[i] as number), 0);
      return { n: L.length, k: sum(1), d: sum(2), fk: sum(3), fd: sum(4), kast: sum(5), traded: sum(6), dmg: sum(7) };
    };
    return { attack: side("attacker"), defense: side("defender") };
  }

  return { lineup: T.lineup, roster: T.roster, who, on, traits, prepare, armory, maps, sides, rank };
}
export type People = ReturnType<typeof createPeople>;
export type { Duel };

const clockOf = (s: number) => {
  const left = Math.max(0, Math.round(100 - s));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
};
