import type { Engine, RoundFilter } from "../playcall/engine.ts";
import { passes } from "../playcall/engine.ts";
import { createCounterplay, type Counter } from "./counterplay.ts";
import { createEconomy } from "./economy.ts";
import { createFindings, type Finding } from "./findings.ts";
import { createHistory } from "./history.ts";
import { createMovement } from "./movement.ts";
import { createHolders, isCarried, isNew, type OpRound } from "./ownership.ts";
import { createPlayers } from "./players.ts";
import { createPositions } from "./positions.ts";
import { createSetups, type Setup } from "./setups.ts";
import { createStory } from "./story.ts";
import { createStructure } from "./structure.ts";
import { createTells, type Tell } from "./tells.ts";
import type { Entry } from "./ledger.ts";
import type { OpData } from "./types.ts";
import { createUtility } from "./utility.ts";

/** What the Operator pages can be narrowed to, on top of side, matches, buy and opponent. */
export interface OpFilter {
  /** about the Operator: these leave rounds without one alone, so there is still something to compare with */
  player: string;
  agent: string;
  /** part of the map it opens on */
  zone: string;
  how: "all" | "new" | "carried";
  /** about the round */
  patch: string;
  event: string;
  /** first month that counts, "2025-06" */
  from: string;
  result: "all" | "won" | "lost";
}
export const EVERY_OP: OpFilter = { player: "all", agent: "all", zone: "all", how: "all", patch: "all", event: "all", from: "all", result: "all" };
export const filtersOn = (f: OpFilter) => (Object.keys(EVERY_OP) as (keyof OpFilter)[]).filter((k) => f[k] !== EVERY_OP[k]);

/** Everything the Operator pages show for one set of rounds. Parts that take a moment are worked out when first asked for. */
export interface Brief {
  /** every round of the side under the filters about rounds: what "how often" is counted over */
  all: OpRound[];
  /** the same, with an Operator that passes the filters about it or without one */
  rounds: OpRound[];
  /** rounds with an Operator at the barrier drop */
  op: OpRound[];
  /** rounds whose inventories are not in the feed */
  unknown: number;
  readonly setups: { setups: Setup[]; loose: OpRound[]; read: number };
  readonly tells: { tells: Tell[]; tried: number };
  readonly counters: Counter[];
  readonly findings: Finding[];
}

export function createOperator({ M }: Engine, data: OpData) {
  const H = createHolders(M, data);
  const P = createPositions(M, H);
  const U = createUtility(M, H, P);
  const S = createStructure(M, H);
  const V = createMovement(M, H);
  const W = createStory(M, H, P, U);
  const X = createSetups(M, H, P, U, S, V);
  /** Their usual Operator player: the one with the most rounds, over every map, among those who play now. */
  const starts = new Map<string, number>();
  for (const o of H.all) for (const c of o.start) starts.set(H.name(o, c), (starts.get(H.name(o, c)) ?? 0) + 1);
  const now = [...M.them.lineup].sort((a, b) => H.rank(b) - H.rank(a))[0];
  const main = now && H.rank(now) > 0 ? now : ([...starts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null);
  const before = createHistory(H, P, main);
  const T = createTells(M, H, P, S, V, before, main);
  const E = createEconomy(data, main);
  const Y = createPlayers(M, data, H, P, S, V, X);
  const C = createCounterplay(M, H, P, S, V, X);
  const F = createFindings(M, H, P, U, V, E);

  const inRound = (o: OpRound, f: OpFilter) =>
    (f.patch === "all" || o.game?.patch === f.patch) &&
    (f.event === "all" || o.game?.event === f.event) &&
    (f.from === "all" || M.them.games[o.g].date.slice(0, 7) >= f.from) &&
    (f.result === "all" || (o.r.w === 1) === (f.result === "won"));
  const carries = (o: OpRound, f: OpFilter) =>
    !o.start.length ||
    ((f.zone === "all" || !!P.zones(o)?.includes(f.zone)) &&
      o.start.some(
        (c) =>
          (f.player === "all" || H.name(o, c) === f.player) && (f.agent === "all" || H.agent(o, c) === f.agent) && (f.how === "all" || (f.how === "new" ? isNew(c) : isCarried(c))),
      ));
  /** Rounds under every filter. Filters about the Operator leave rounds without one alone. */
  const select = (side: 0 | 1, rf: RoundFilter, f: OpFilter = EVERY_OP): OpRound[] => H.all.filter((o) => o.r.s === side && passes(o.r, rf) && inRound(o, f) && carries(o, f));

  const byRow = new Map(H.all.map((o) => [o.row, o]));
  /** The rounds of this map behind lines of the economy. */
  const roundsOf = (list: Entry[]): OpRound[] => list.flatMap((e) => byRow.get(e.row) ?? []);

  const once = <A>(make: () => A) => {
    let had: { v: A } | null = null;
    return () => (had ??= { v: make() }).v;
  };
  const kept = new Map<string, Brief>();
  /** The brief for one side and one set of filters. The same question is only worked out once. */
  function brief(side: 0 | 1, given: RoundFilter, f: OpFilter = EVERY_OP): Brief {
    // with or without an Operator is the question here, never a filter
    const rf: RoundFilter = { ...given, op: "all" };
    const key = JSON.stringify([side, rf, f]);
    const had = kept.get(key);
    if (had) return had;
    const all = H.all.filter((o) => o.r.s === side && passes(o.r, rf) && inRound(o, f));
    const rounds = all.filter((o) => carries(o, f));
    const op = rounds.filter((o) => o.start.length);
    const setups = once(() => X.find(rounds));
    const tells = once(() => T.search(rounds));
    const counters = once(() => C.build(rounds, setups().setups, tells().tells));
    const rows = new Set(rounds.map((o) => o.row));
    const findings = once(() => F.build(rounds, { tells: tells().tells, counters: counters(), entries: E.entries({ map: M.map.map, side }).filter((e) => rows.has(e.row)), roundsOf }));
    const out: Brief = {
      all,
      rounds,
      op,
      unknown: all.filter((o) => !o.row).length,
      get setups() {
        return setups();
      },
      get tells() {
        return tells();
      },
      get counters() {
        return counters();
      },
      get findings() {
        return findings();
      },
    };
    kept.set(key, out);
    if (kept.size > 24) kept.delete(kept.keys().next().value!);
    return out;
  }

  return { M, data, H, P, U, S, V, W, X, T, E, Y, C, F, before, main, select, roundsOf, brief };
}
export type OperatorEngine = ReturnType<typeof createOperator>;
