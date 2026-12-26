import { count, interval, median } from "../playcall/math.ts";
import { contrast, expected, settle, share, type Contrast, type Share } from "./evidence.ts";
import { halfOf, ledgerOf, type Entry } from "./ledger.ts";
import type { Carry, How, OpData, OpGame } from "./types.ts";

/**
 * What the Operator has cost, by the first patch each price was in. Patch 1.09 raised it to 5,000, and every buy in the
 * match data (patches 10 to 13) is at 4,700.
 */
const PRICES: [patch: number, price: number][] = [
  [0, 4500],
  [1.09, 5000],
  [3, 4700],
];
export function priceOn(patch: string | null): number {
  const [major, minor] = (patch ?? "99.0").split(".").map(Number);
  const now = major + (minor || 0) / 100;
  return [...PRICES].reverse().find(([p]) => now >= p)![1];
}
const ARMOR = 1000;
/** A rifle and light armor: less than this is not a full loadout. */
const RIFLE = 3300;

export type Streak = "any" | "won" | "won2" | "lost" | "lost2";
export type Credits = "any" | "low" | "enough" | "plenty";
/** What a coach knows before a round starts. */
export interface Situation {
  side: "any" | "att" | "def";
  last: Streak;
  /** did their Operator live through the last round */
  saved: "any" | "yes" | "no";
  /** credits of the player who usually has it */
  credits: Credits;
}
export const ANY: Situation = { side: "any", last: "any", saved: "any", credits: "any" };

export interface Estimate {
  k: number;
  n: number;
  /** pulled toward the normal rate when rounds are few */
  rate: number;
  lo: number;
  hi: number;
  base: number;
  /** what had to be left out to find enough rounds */
  dropped: (keyof Situation)[];
  /** the rounds that match everything asked for */
  exact: [number, number];
  entries: Entry[];
}

export interface EcoPattern {
  key: string;
  label: string;
  /** the same after "they have an Operator" */
  when: string;
  /** "They have one" or "They buy one" */
  what: "has" | "buys";
  c: Contrast;
  base: number;
  entries: Entry[];
}

export interface Cell {
  e: Entry;
  /** how the Operator the round is counted under was got, null without one */
  how: How | null;
  two: boolean;
  /** an Operator came into their hands during the round */
  later: Carry | null;
  /** died, given up or lost by the end of the round */
  lost: boolean;
}

export function createEconomy(data: OpData, main: string | null) {
  const every = data.games.map((g, i) => ledgerOf(g, i, main));

  const isNew = (c: Carry) => c.how === "bought" || c.how === "given";
  const lead = (e: Entry): Carry | null => e.op.find((c) => e.game.players[c.j] === main) ?? e.op[0] ?? null;
  /** Rounds in which an Operator could be bought at all. */
  const open = (e: Entry) => !e.before.pistol;
  /** Nobody on the team has one when the buy phase starts, so having one later means it was bought. */
  const empty = (e: Entry) => open(e) && !!e.row.start && !e.row.start.some((p) => p?.[2] === "operator");
  const buys = (e: Entry) => e.op.some(isNew);
  const enough = (e: Entry) => e.before.main !== null && e.before.main >= priceOn(e.game.patch);

  function entries({ map, side, era }: { map?: string | null; side?: 0 | 1 | null; era?: (g: OpGame) => boolean } = {}): Entry[] {
    return every.flatMap((l) => (l.length && (!map || l[0].game.map === map) && (!era || era(l[0].game)) ? l.filter((e) => side == null || e.row.s === side) : []));
  }

  /** One row per match: what happened with the Operator in every round. */
  function matches(list: Entry[]): { game: OpGame; cells: Cell[] }[] {
    const out = new Map<string, { game: OpGame; cells: Cell[] }>();
    for (const e of list) {
      const m = out.get(e.game.gid) ?? { game: e.game, cells: [] };
      const c = lead(e);
      const held = e.row.carries.filter((x) => x.j < 5);
      m.cells.push({
        e,
        how: c ? c.how : null,
        two: e.op.length > 1,
        later: c ? null : (held.find((x) => x.from > 0) ?? null),
        lost: held.length > 0 && !held.some((x) => x.end === "kept"),
      });
      out.set(e.game.gid, m);
    }
    return [...out.values()].reverse();
  }

  const trials = (l: Entry[], f: (e: Entry) => boolean) => l.map((e) => ({ g: e.g, hit: f(e) }));
  const CONDITIONS: { key: string; label: string; when?: string; of: (e: Entry) => boolean | null }[] = [
    { key: "wins", label: "After two wins or more in a row", of: (e) => (e.before.won === null ? null : e.before.streak >= 2) },
    { key: "won", label: "After a win", of: (e) => e.before.won },
    { key: "lost", label: "After a loss", of: (e) => (e.before.won === null ? null : !e.before.won) },
    { key: "losses", label: "After two losses or more in a row", of: (e) => (e.before.won === null ? null : e.before.streak <= -2) },
    { key: "gone", label: "Right after losing an Operator", of: (e) => (e.before.lost === null ? null : e.before.lost) },
    { key: "timeout", label: "After a timeout by either team", of: (e) => e.before.timeout },
    { key: "rich", label: `${main ?? "Their main player"} has 6,000 credits or more`, when: `when ${main ?? "their main player"} has 6,000 credits or more`, of: (e) => (e.before.main === null ? null : e.before.main >= 6000) },
    { key: "team", label: "The five have 24,000 credits or more", when: "when the five have 24,000 credits or more", of: (e) => (e.before.team === null ? null : e.before.team >= 24000) },
    { key: "def", label: "On defense", of: (e) => e.row.s === 1 },
    { key: "second", label: "In the second half", of: (e) => (e.row.rn > 24 ? null : e.row.rn > 12) },
  ];
  /** Under which conditions they have one, or buy a new one, more or less often than otherwise. */
  function patterns(list: Entry[], what: "has" | "buys"): EcoPattern[] {
    const pool = list.filter(what === "has" ? open : empty);
    const yes = (e: Entry) => (what === "has" ? e.op.length > 0 : buys(e));
    const base = pool.length ? pool.filter(yes).length / pool.length : 0;
    const out = CONDITIONS.flatMap(({ key, label, when, of }): EcoPattern[] => {
      const A = pool.filter((e) => of(e) === true);
      const B = pool.filter((e) => of(e) === false);
      if (A.length < 4 || B.length < 4) return [];
      return [{ key, label, when: when ?? label[0].toLowerCase() + label.slice(1), what, c: contrast(trials(A, yes), trials(B, yes)), base, entries: A }];
    });
    return settle(out).sort((a, b) => a.c.p - b.c.p);
  }

  /** Rounds in which the usual player could pay for one and the team had none: how often they did. */
  function canPay(list: Entry[]): { yes: Share; entries: Entry[]; short: Share } {
    const can = list.filter((e) => empty(e) && enough(e));
    const not = list.filter((e) => empty(e) && !enough(e));
    return { yes: share(trials(can, buys)), entries: can, short: share(trials(not, buys)) };
  }

  /** The round of the half in which the first Operator shows up. */
  function firstOf(list: Entry[]) {
    const halves = new Map<string, Entry[]>();
    for (const e of list) if (e.row.rn <= 24) halves.set(`${e.game.gid}|${halfOf(e.row.rn)}`, [...(halves.get(`${e.game.gid}|${halfOf(e.row.rn)}`) ?? []), e]);
    const full = [...halves.values()].filter((h) => h.length >= 6);
    const firsts = full.flatMap((h) => h.find((e) => e.op.length) ?? []);
    const at = (e: Entry) => (e.row.rn > 12 ? e.row.rn - 12 : e.row.rn);
    return { halves: full.length, firsts, by: Array.from({ length: 12 }, (_, i) => firsts.filter((e) => at(e) === i + 1).length), median: median(firsts.map(at)) };
  }

  /** How they came to have one, and who paid when it was not the player who carried it. */
  function sources(list: Entry[]) {
    const all = list.flatMap((e) => e.op.map((c) => ({ e, c })));
    const later = list.flatMap((e) => e.row.carries.filter((c) => c.j < 5 && c.from > 0).map((c) => ({ e, c })));
    const news = all.filter((x) => isNew(x.c));
    return {
      n: all.length,
      by: count(all, (x) => x.c.how) as [How, number][],
      later: count(later, (x) => x.c.how) as [How, number][],
      news: news.length,
      given: news.filter((x) => x.c.how === "given").length,
      payers: count(
        news.filter((x) => x.c.how === "given" && x.c.by !== null),
        (x) => x.e.game.players[x.c.by!],
      ),
      /** new Operators while two teammates or more were short of a rifle and armor */
      forced: news.filter((x) => (x.e.row.end ?? []).filter((p, j) => j !== x.c.j && p && p[1] < RIFLE).length >= 2).map((x) => x.e),
      /** rounds one Operator lasts, from the buy to the round it is lost in */
      lasts: median(lives(list)),
    };
  }
  function lives(list: Entry[]): number[] {
    const out: number[] = [];
    let run = 0;
    let gid = "";
    for (const e of list) {
      if (e.game.gid !== gid || e.before.pistol) run = 0;
      gid = e.game.gid;
      if (!e.op.length) {
        run = 0;
        continue;
      }
      run = buys(e) ? 1 : run + 1;
      if (!e.row.carries.some((c) => c.j < 5 && c.end === "kept") && run) {
        out.push(run);
        run = 0;
      }
    }
    return out;
  }

  const creditsOf = (e: Entry): Credits | null => {
    const m = e.before.main;
    if (m === null) return null;
    const price = priceOn(e.game.patch);
    return m < price ? "low" : m < price + ARMOR + 600 ? "enough" : "plenty";
  };
  const lastOf = (e: Entry, want: Streak) => {
    const { won, streak } = e.before;
    if (won === null) return false;
    return want === "won" ? won : want === "lost" ? !won : want === "won2" ? streak >= 2 : streak <= -2;
  };
  const passes = (e: Entry, s: Situation, skip: (keyof Situation)[]) =>
    (s.side === "any" || skip.includes("side") || (e.row.s === 1) === (s.side === "def")) &&
    (s.last === "any" || skip.includes("last") || lastOf(e, s.last)) &&
    (s.saved === "any" || skip.includes("saved") || e.before.saved === (s.saved === "yes")) &&
    (s.credits === "any" || skip.includes("credits") || creditsOf(e) === s.credits);
  /** Rounds an estimate needs before it stops leaving conditions out. */
  const ENOUGH = 10;
  /**
   * How often they had an Operator in rounds like this one. With too few such rounds it leaves out one condition after
   * the other, the least telling first, and says which.
   */
  function estimate(list: Entry[], s: Situation): Estimate {
    const pool = list.filter(open);
    const base = pool.length ? pool.filter((e) => e.op.length).length / pool.length : 0;
    const set = (["last", "side", "credits", "saved"] as const).filter((k) => s[k] !== "any");
    const exact = pool.filter((e) => passes(e, s, []));
    let found = exact;
    const dropped: (keyof Situation)[] = [];
    for (const k of set) {
      if (found.length >= ENOUGH) break;
      dropped.push(k);
      found = pool.filter((e) => passes(e, s, dropped));
    }
    const k = found.filter((e) => e.op.length).length;
    const [lo, hi] = interval(k, found.length);
    return { k, n: found.length, rate: expected(k, found.length, base), lo, hi, base, dropped, exact: [exact.filter((e) => e.op.length).length, exact.length], entries: found };
  }

  return { every, entries, matches, patterns, canPay, firstOf, sources, estimate, lead, open, empty, buys, creditsOf };
}
export type Economy = ReturnType<typeof createEconomy>;
