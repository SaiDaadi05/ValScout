import type { Carry, OpGame, OpRow } from "./types.ts";

/** What had already happened in the match when a round starts. Nothing here looks at the round itself. */
export interface Before {
  /** first round of a half: nobody can afford an Operator */
  pistol: boolean;
  /** result of the round before in the same half, null right after the pistol break or a gap in the feed */
  won: boolean | null;
  /** rounds won in a row before this one, negative for lost. Only this half */
  streak: number;
  /** one of their Operators was still in somebody's hands when the last round ended */
  saved: boolean | null;
  /** they had one in the last round and it was gone at the end */
  lost: boolean | null;
  /** credits when the buy phase starts: the player who usually has the Operator, the richest of the five, all five together */
  main: number | null;
  top: number | null;
  team: number | null;
  timeout: boolean;
}

/** Overtime swaps sides every round, so each of its rounds counts as a half of its own. */
export const halfOf = (rn: number) => (rn <= 12 ? 1 : rn <= 24 ? 2 : rn - 22);
export const isPistol = (rn: number) => rn === 1 || rn === 13;

const own = (c: Carry) => c.j < 5;
/** The team's Operators at the barrier drop. */
export const startsOf = (row: OpRow) => row.carries.filter((c) => own(c) && c.from === 0);

export interface Entry {
  game: OpGame;
  /** position of the match in the list */
  g: number;
  row: OpRow;
  before: Before;
  op: Carry[];
}

/** One match as a ledger: every round with what led up to it. */
export function ledgerOf(game: OpGame, g: number, main: string | null): Entry[] {
  let streak = 0;
  let prev: OpRow | null = null;
  const slot = main ? game.players.slice(0, 5).indexOf(main) : -1;
  return game.rounds.map((row) => {
    if (prev && halfOf(prev.rn) !== halfOf(row.rn)) {
      streak = 0;
      prev = null;
    }
    const last: OpRow | null = prev && prev.rn === row.rn - 1 ? prev : null;
    if (!last) streak = 0;
    const money = (row.start ?? []).map((p) => p?.[0]).filter((x): x is number => x != null);
    const carried = last?.carries.filter(own) ?? null;
    const alive = carried?.some((c) => c.end === "kept") ?? null;
    const before: Before = {
      pistol: isPistol(row.rn),
      won: last ? last.w === 1 : null,
      streak,
      saved: alive,
      lost: carried ? carried.length > 0 && !alive : null,
      main: slot >= 0 ? (row.start?.[slot]?.[0] ?? null) : null,
      top: money.length ? Math.max(...money) : null,
      team: money.length === 5 ? money.reduce((s, x) => s + x, 0) : null,
      timeout: row.timeout,
    };
    streak = row.w ? Math.max(1, streak + 1) : Math.min(-1, streak - 1);
    prev = row;
    return { game, g, row, before, op: startsOf(row) };
  });
}
