import { count, interval, mean, median } from "@/lib/playcall/math";

/** b weapon, sidearm, armor 0 none 1 light 2 regen 3 heavy, credits left, value carried, ability charges, how, then the start of the buy phase */
type RawKit = [number, number, number, number, number, number, string, number | null, number | null, number | null, number | null] | null;
export interface EconFile {
  team: string;
  weapons: string[];
  names: string[];
  games: { gid: string; date: string; event: string; map: string; opp: string; oppId: string; pn: number[]; ag: (string | null)[] }[];
  rounds: { g: number; rn: number; s: 0 | 1; w: 0 | 1; b: number; o: number; sc: [number, number]; site: string | null; wt: string | null; P: RawKit[] }[];
}

/**
 * How a player came to the weapon held at the barrier drop. Only kept and bought are read straight off the records;
 * the others are worked out from who had what and whose credits fell.
 */
export type How = "kept" | "recovered" | "bought" | "handed" | "teammate" | "unknown";
const HOW: Record<string, How> = { k: "kept", r: "recovered", b: "bought", h: "handed", t: "teammate", u: "unknown" };
export const HOW_NAME: Record<How, string> = {
  bought: "Bought", kept: "Kept from the last round", recovered: "Picked up last round", handed: "Handed over by a teammate", teammate: "Bought by a teammate", unknown: "Not known",
};
export const HOW_SURE: Record<How, "recorded" | "worked out" | "not known"> = {
  bought: "recorded", kept: "recorded", recovered: "worked out", handed: "worked out", teammate: "worked out", unknown: "not known",
};
export const ARMOR_NAME = ["No armor", "Light armor", "Regen shield", "Heavy armor"];

export interface Kit {
  name: string;
  agent: string | null;
  /** primary weapon at the barrier drop, "" for none */
  gun: string;
  sidearm: string;
  armor: 0 | 1 | 2 | 3;
  /** credits left after buying */
  left: number;
  /** value of everything carried, as the feed counts it */
  value: number;
  /** ability charges ready */
  charges: number;
  how: How | null;
  /** at the start of the buy phase, when recorded */
  had: { credits: number; gun: string; armor: number } | null;
  /** credits spent in the buy phase, when both ends are recorded */
  spent: number | null;
  /** weapon still in hand when the round ended; null when dead or not recorded */
  after: string | null;
  survived: boolean | null;
}
export type Choice = "pistol" | "save" | "force" | "half" | "full";
export const CHOICE_NAME: Record<Choice, string> = { pistol: "Pistol", save: "Save", force: "Force", half: "Half buy", full: "Full buy" };

export interface EcoGame {
  i: number;
  gid: string;
  date: string;
  event: string;
  map: string;
  opp: string;
  oppId: string;
  rounds: EcoRound[];
  won: boolean;
  score: [number, number];
}
export interface EcoRound {
  id: string;
  g: EcoGame;
  rn: number;
  /** 0 attack, 1 defense */
  s: 0 | 1;
  w: boolean;
  /** 0 pistol, 1 eco, 2 half, 3 full, by loadout value as everywhere in the app */
  b: number;
  o: number;
  /** score before the round, theirs first */
  sc: [number, number];
  site: string | null;
  own: (Kit | null)[];
  foe: (Kit | null)[];
  prev: EcoRound | null;
  next: EcoRound | null;
  /** rounds lost in a row going into this one, within the half */
  losses: number;
  choice: Choice;
  foeChoice: Choice;
  /** team totals */
  value: number;
  foeValue: number;
  left: number;
  /** average credits per player when the buy phase starts, null when not recorded */
  bank: number | null;
  /** share of those credits they spent */
  spent: number | null;
}

export interface Situation {
  key: string;
  /** short, for buttons: "They lost pistol" */
  name: string;
  /** for the start of a sentence: "After a lost pistol" */
  after: string;
  of: (r: EcoRound) => boolean;
}
export const SITUATIONS: Situation[] = [
  { key: "lostPistol", name: "They lost pistol", after: "After a lost pistol", of: (r) => r.prev?.b === 0 && !r.prev.w },
  { key: "wonPistol", name: "They won pistol", after: "After a won pistol", of: (r) => r.prev?.b === 0 && r.prev.w },
  { key: "lostFull", name: "They lost a full buy", after: "After a lost full buy", of: (r) => r.prev?.b === 3 && !r.prev.w },
  { key: "lostTwo", name: "They lost two in a row", after: "After two lost rounds in a row", of: (r) => r.losses === 2 },
  { key: "lostThree", name: "They lost three or more", after: "After three or more lost rounds", of: (r) => r.losses >= 3 },
  { key: "won", name: "They won the last round", after: "After a win", of: (r) => !!r.prev && r.prev.w && r.prev.b !== 0 },
  { key: "afterSave", name: "They just saved", after: "After a save", of: (r) => r.prev?.choice === "save" },
  { key: "last", name: "Last round of the half", after: "In the last round of a half", of: (r) => r.rn === 12 || r.rn === 24 },
];

export interface EcoFilter {
  map?: string | null;
  s?: 0 | 1 | null;
  /** only games on or after this date */
  since?: string | null;
  oppId?: string | null;
}

/** Everything about one team's money, on every map it played. */
export function createEconomy(f: EconFile) {
  const games: EcoGame[] = f.games.map((g, i) => ({ i, gid: g.gid, date: g.date, event: g.event, map: g.map, opp: g.opp, oppId: g.oppId, rounds: [], won: false, score: [0, 0] }));
  // the feed leaves a few names out and writes "Player 1"
  const names = f.names.map((n) => (/^Player \d+$/.test(n) ? "Unnamed player" : n));
  const gun = (i: number | null) => (i === null || i < 0 ? "" : (f.weapons[i] ?? ""));
  const rounds: EcoRound[] = f.rounds.map((x, i) => {
    const G = f.games[x.g];
    const kit = (k: RawKit, j: number): Kit | null => {
      if (!k) return null;
      const had = k[7] === null ? null : { credits: k[7], gun: gun(k[8]), armor: k[9] ?? 0 };
      return {
        name: names[G.pn[j]], agent: G.ag[j], gun: gun(k[0]), sidearm: gun(k[1]), armor: k[2] as Kit["armor"], left: k[3], value: k[4], charges: k[5],
        how: k[0] ? (HOW[k[6]] ?? "unknown") : null, had, spent: had ? Math.max(0, had.credits - k[3]) : null,
        after: k[10] === null || k[10] === -1 ? null : gun(k[10]), survived: k[10] === null ? null : k[10] !== -1,
      };
    };
    const own = x.P.slice(0, 5).map(kit);
    const foe = x.P.slice(5).map((k, j) => kit(k, j + 5));
    const sum = (L: (Kit | null)[], v: (k: Kit) => number) => L.reduce((s, k) => s + (k ? v(k) : 0), 0);
    const banks = own.flatMap((k) => (k?.had ? [k.had.credits] : []));
    const bank = banks.length === 5 ? mean(banks) : null;
    const spent = bank === null || !bank ? null : sum(own, (k) => k.spent ?? 0) / 5 / bank;
    const choice = (b: number, share: number | null): Choice => (b === 0 ? "pistol" : b === 1 ? "save" : b === 3 ? "full" : share !== null && share >= 0.7 ? "force" : "half");
    const foeBank = sum(foe, (k) => k.had?.credits ?? 0);
    return {
      id: `e${i}`, g: games[x.g], rn: x.rn, s: x.s, w: !!x.w, b: x.b, o: x.o, sc: x.sc, site: x.site, own, foe, prev: null, next: null, losses: 0,
      choice: choice(x.b, spent), foeChoice: choice(x.o, foeBank ? sum(foe, (k) => k.spent ?? 0) / foeBank : null),
      value: sum(own, (k) => k.value), foeValue: sum(foe, (k) => k.value), left: sum(own, (k) => k.left), bank, spent,
    };
  });
  for (const r of rounds) r.g.rounds.push(r);
  for (const g of games) {
    g.rounds.sort((a, b) => a.rn - b.rn);
    g.rounds.forEach((r, i) => {
      // money starts over with each half and every overtime round
      const p = g.rounds[i - 1];
      if (!p || p.rn !== r.rn - 1 || r.rn === 13 || r.rn > 24) return;
      r.prev = p;
      p.next = r;
      // with pistol-round money nearly any buy is a force
      if (p.b === 0 && !p.w && r.choice === "half") r.choice = "force";
      if (p.b === 0 && p.w && r.foeChoice === "half") r.foeChoice = "force";
      r.losses = p.w ? 0 : p.losses + 1;
    });
    const end = g.rounds[g.rounds.length - 1];
    if (end) {
      g.score = [end.sc[0] + (end.w ? 1 : 0), end.sc[1] + (end.w ? 0 : 1)];
      g.won = g.score[0] > g.score[1];
    }
  }

  const pick = (q: EcoFilter = {}) =>
    rounds.filter(
      (r) => (!q.map || r.g.map === q.map) && (q.s == null || r.s === q.s) && (!q.since || r.g.date >= q.since) && (!q.oppId || r.g.oppId === q.oppId),
    );

  /** What these rounds were bought as, with how often each choice won. */
  function choices(rs: EcoRound[]) {
    return (["full", "force", "half", "save", "pistol"] as Choice[])
      .map((c) => {
        const L = rs.filter((r) => r.choice === c);
        return { choice: c, rs: L, n: L.length, w: L.filter((r) => r.w).length, share: L.length / Math.max(1, rs.length), left: mean(L.map((r) => r.left / 5)), value: mean(L.map((r) => r.value)) };
      })
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n);
  }
  /** Primary weapons in these rounds, one count per player and round. "" stands for no primary weapon. */
  const guns = (rs: EcoRound[], who?: string) => count(rs.flatMap((r) => r.own.filter((k): k is Kit => !!k && (!who || k.name === who))), (k) => k.gun || "none");
  /** The gun most of the five hold, and how many hold it on average. */
  function signature(rs: EcoRound[]) {
    const all = guns(rs);
    return all.slice(0, 4).map(([gun, n]) => ({ gun: gun === "none" ? "" : gun, perRound: n / Math.max(1, rs.length), n }));
  }
  /** One situation: what they did next. */
  function next(rs: EcoRound[], s: Situation) {
    const L = rs.filter((r) => r.b !== 0 && s.of(r));
    const by = choices(L);
    return { situation: s, rs: L, n: L.length, by, top: by[0] ?? null, w: L.filter((r) => r.w).length };
  }

  /** How they get and use the Operator. One row per round and holder. */
  function operator(rs: EcoRound[]) {
    const held = rs.flatMap((r) => r.own.filter((k): k is Kit => !!k && k.gun === "operator").map((k) => ({ r, k })));
    return {
      held,
      rounds: new Set(held.map((x) => x.r)).size,
      won: [...new Set(held.map((x) => x.r))].filter((r) => r.w).length,
      how: count(held, (x) => x.k.how),
      who: count(held, (x) => x.k.name),
      /** credits the buyer had, for bought ones */
      bank: median(held.filter((x) => x.k.how === "bought" && x.k.had).map((x) => x.k.had!.credits)),
      lost: held.filter((x) => x.k.survived === false).length,
    };
  }

  /** Weapons that outlived a round: what they kept after losing, and what they picked up. */
  function carry(rs: EcoRound[]) {
    const lost = rs.filter((r) => !r.w && r.b !== 0);
    const saved = lost.flatMap((r) => r.own.filter((k): k is Kit => !!k && k.survived === true && !!k.after && (k.after in { operator: 1, vandal: 1, phantom: 1, odin: 1, guardian: 1, outlaw: 1, bulldog: 1 })).map((k) => ({ r, k })));
    const kits = rs.flatMap((r) => r.own.filter((k): k is Kit => !!k && !!k.gun).map((k) => ({ r, k })));
    return { lost: lost.length, saved, picked: kits.filter((x) => x.k.how === "recovered"), kept: kits.filter((x) => x.k.how === "kept"), kits: kits.length };
  }

  /** After a lost full buy: how many rounds until they stand there with a full buy again, before the half ends. */
  function recovery(rs: EcoRound[]) {
    const L = rs.filter((r) => r.b === 3 && !r.w && r.next);
    const waits = L.map((r) => {
      let n = 0;
      for (let q = r.next; q; q = q.next) {
        n++;
        if (q.b === 3) return n;
      }
      return null;
    });
    return { n: L.length, rs: L, waits, straight: waits.filter((w) => w === 1).length, never: waits.filter((w) => w === null).length };
  }

  /** What each player carries: average value, share of the team's money, and what teammates bought for them. */
  function spenders(rs: EcoRound[], names: string[]) {
    return names.map((name) => {
      const own = rs.flatMap((r) => { const k = r.own.find((x) => x?.name === name); return k && r.b !== 0 ? [{ r, k }] : []; });
      return {
        name, n: own.length, value: mean(own.map((x) => x.k.value)), share: mean(own.map((x) => x.k.value / Math.max(1, x.r.value))),
        given: own.filter((x) => x.k.how === "teammate" || x.k.how === "handed").length, guns: count(own, (x) => x.k.gun || null), heavy: own.filter((x) => x.k.armor === 3).length,
        operator: own.filter((x) => x.k.gun === "operator").length,
      };
    });
  }

  /**
   * Naming the next buy before the barriers drop from what everyone knows: the situation and their credits. Each match is
   * judged by the other matches only.
   */
  function predictable(rs: EcoRound[]) {
    const L = rs.filter((r) => r.b !== 0 && r.prev && r.bank !== null);
    const bin = (r: EcoRound) => `${r.prev!.b === 0 ? "p" : ""}${r.prev!.w ? "w" : "l"}${r.bank! < 2000 ? 0 : r.bank! < 3300 ? 1 : r.bank! < 4500 ? 2 : 3}`;
    const all = new Map<string, Map<number, number>>();
    const base = new Map<number, number>();
    for (const r of L) {
      const m = all.get(bin(r)) ?? new Map<number, number>();
      m.set(r.b, (m.get(r.b) ?? 0) + 1);
      all.set(bin(r), m);
      base.set(r.b, (base.get(r.b) ?? 0) + 1);
    }
    const best = (m: Map<number, number>) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
    let right = 0;
    let guess = 0;
    const byGame = new Map<EcoGame, EcoRound[]>();
    for (const r of L) byGame.set(r.g, [...(byGame.get(r.g) ?? []), r]);
    for (const own of byGame.values()) {
      for (const r of own) {
        const m = new Map(all.get(bin(r)));
        const b = new Map(base);
        for (const q of own) {
          if (bin(q) === bin(r)) m.set(q.b, (m.get(q.b) ?? 0) - 1);
          b.set(q.b, (b.get(q.b) ?? 0) - 1);
        }
        const say = [...m.values()].some((x) => x > 0) ? best(m) : best(b);
        if (say === r.b) right++;
        if (best(b) === r.b) guess++;
      }
    }
    return { right, guess, n: L.length, range: interval(right, L.length) };
  }

  return { games, rounds, names, pick, choices, guns, signature, next, operator, carry, recovery, spenders, predictable, situations: SITUATIONS };
}
export type Economy = ReturnType<typeof createEconomy>;
