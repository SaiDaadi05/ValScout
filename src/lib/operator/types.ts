/** Shapes the server sends about one team's Operators, on every map they played. Players 0 to 4 are that team, 5 to 9 the other side. */

/**
 * How somebody got the Operator.
 * At the barrier drop: bought, kept from the last round, handed over by a teammate who had it, or given (new, and a teammate paid).
 * Later in the round, off the ground: own, team or enemy says whose it was.
 */
export type How = "bought" | "kept" | "handed" | "given" | "own" | "team" | "enemy" | "unknown";

/** One stretch in which one player carries an Operator. Times in seconds after barrier drop. */
export interface Carry {
  j: number;
  from: number;
  /** null: still had it when the round was over */
  to: number | null;
  how: How;
  /** who had it before, or who paid */
  by: number | null;
  end: "died" | "left" | "kept";
  /** proven by an inventory or a shot. False: read from a change in the value of what the player carried */
  seen: boolean;
  got: [number, number] | null;
  lost: [number, number] | null;
  /** true when the feed only shows it by a later inventory, so the time is the latest it can be */
  late: boolean;
}

/** A hit with the Operator. Misses are not in the feed. */
export interface Shot {
  t: number;
  j: number;
  at: number;
  damage: number;
  killed: boolean;
  from: [number, number] | null;
  to: [number, number] | null;
}

/** Credits, value of everything carried and the primary weapon of one player at one moment. */
export type Purse = [money: number, value: number, weapon: string | null];

export interface OpRow {
  rn: number;
  /** 0 attack, 1 defense */
  s: 0 | 1;
  w: 0 | 1;
  /** own buy and the other side's: 0 pistol, 1 eco, 2 half, 3 full */
  b: number;
  o: number;
  /** the five of the team when the buy phase starts and when the barriers drop */
  start: (Purse | null)[] | null;
  end: (Purse | null)[] | null;
  carries: Carry[];
  shots: Shot[];
  /** somebody took a timeout before the round. The feed does not say which team. */
  timeout: boolean;
}

export interface OpGame {
  gid: string;
  date: string;
  event: string;
  map: string;
  patch: string | null;
  opp: string;
  oppId: string;
  /** names and agents of all ten, this team first */
  players: string[];
  agents: string[];
  rounds: OpRow[];
}

/** Rounds of the rest of the circuit, to say what is normal. */
export interface OpNormal {
  teams: number;
  /** by "map|side": rounds after the pistol, those with an Operator at the barrier drop, with two; the same for full buys only */
  rows: Record<string, [rounds: number, op: number, two: number, full: number, fullOp: number]>;
}

export interface OpData {
  team: string;
  name: string;
  games: OpGame[];
  normal: OpNormal;
  /** matches of this team without an Operator file */
  missing: number;
}
