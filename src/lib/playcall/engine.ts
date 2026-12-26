import { createCues } from "./cues.ts";
import { createHeat, framesOf } from "./heat.ts";
import { createModel, type Round, type RoundSide } from "./model.ts";
import { createMoves } from "./moves.ts";
import { createPlans } from "./plans.ts";
import { createReads } from "./reads.ts";
import type { MatchData } from "./types.ts";

/** Which rounds a page counts on. One set of rules everywhere, so no two pages disagree. */
export interface RoundFilter {
  era: "all" | "now" | "old";
  buy: "all" | "full" | "half" | "pistol";
  /** index of the match, or "all" */
  opp: string;
  /** did the team start the round with an Operator */
  op: "all" | "with" | "without";
}
export const EVERY_ROUND: RoundFilter = { era: "all", buy: "all", opp: "all", op: "all" };

/** Does the team the round belongs to have an Operator at the barrier drop? Null when the feed does not say. */
export const hasOperator = (r: Round): boolean | null => (r.O ? r.O.some(([j, from]) => j < 5 && from === 0) : null);

export const passes = (r: Round, f: RoundFilter) =>
  (f.buy === "all" || (f.buy === "full" ? r.b === 3 : f.buy === "pistol" ? r.b === 0 : r.b === 1 || r.b === 2)) &&
  (f.era === "all" || r.recent === (f.era === "now")) &&
  (f.opp === "all" || r.g === +f.opp) &&
  (f.op === "all" || hasOperator(r) === (f.op === "with"));

/** Everything worked out from one matchup on one map. Pages read from here and never count on their own. */
export function createEngine(data: MatchData) {
  const M = createModel(data);
  const Q = createCues(M);
  const V = createMoves(M);
  const R = createReads(M, Q, V);
  const P = createPlans(M, Q, V, R);
  const H = createHeat(M);
  const pool = (team: "them" | "us", side: RoundSide, f: RoundFilter = EVERY_ROUND) => M[team].r.filter((r) => r.s === side && passes(r, f));
  return { M, Q, V, R, P, H, frames: framesOf(M.floor), pool };
}
export type Engine = ReturnType<typeof createEngine>;
