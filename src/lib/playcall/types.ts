/** Shapes shared by the server that prepares one matchup on one map and the pages that read it. */

/** Cells per side of the floor grid that says which callout every spot belongs to. */
export const GRID = 200;

export interface MapData {
  map: string;
  /** callout names, in the order every callout index refers to */
  names: string[];
  /** zone of each callout: a site letter, "Mid" or "Spawn" */
  reg: string[];
  /** label position of each callout */
  cen: [number, number][];
  sites: { name: string; u: number; v: number }[];
  spawn: { attacker: [number, number]; defender: [number, number] };
  /** run-length floor grid, row by row: [callout index or -1, cells, ...] */
  rle: number[];
  /** pairs of callouts that touch, with the walking distance in metres and the walked line */
  links: { a: number; b: number; d: number; path: [number, number][] }[];
  /** metres across the whole map image */
  mpu: number;
}

export interface GameInfo {
  gid: string;
  date: string;
  opp: string;
  oppId: string;
  event: string;
  stage: string;
}

/** [t, killer, victim, weapon index, killer u, v, victim u, v] */
export type Kill = [number, number, number, number, number, number, number, number];
/** [t, player, ability index, u, v, aim in screen degrees] */
export type Cast = [number, number, number, number, number, number | null];

/** One round seen from one team. Players 0 to 4 are that team, 5 to 9 the other side. */
export interface RawRound {
  /** index into games */
  g: number;
  rn: number;
  /** 0 attack, 1 defense */
  s: 0 | 1;
  w: 0 | 1;
  /** own buy and the other side's buy: 0 pistol, 1 eco, 2 half, 3 full */
  b: number;
  o: number;
  /** loadout gap, in units of 20,000 credits */
  lv: number;
  /** score before the round, own first */
  sc: [number, number];
  site: string | null;
  /** seconds after barrier drop, for the plant and the defuse */
  pt: number | null;
  puv: [number, number] | null;
  by: number | null;
  df: number | null;
  dur: number;
  pn: string[];
  ag: string[];
  /** weapon index at barrier drop */
  wp: number[];
  /** recorded spots per player: [t, u, v, t, u, v, ...] */
  S: number[][];
  K: Kill[];
  C: Cast[];
  /** damage without a kill, folded into exchanges: [t, one player, the other, damage by the one, damage by the other] */
  E: [number, number, number, number, number][];
  /** who carries an Operator: [player, from, to], to null when they still have it at the end. Null when the feed has no inventories */
  O?: [number, number, number | null][] | null;
}

export interface TeamRounds {
  id: string;
  name: string;
  /** the five of their last match on any map */
  five: { name: string; agent: string }[];
  games: GameInfo[];
  r: RawRound[];
}

export interface MatchData {
  map: MapData;
  /** [ability, slot, agent] */
  abilities: [string, string, string][];
  weapons: string[];
  them: TeamRounds;
  us: TeamRounds;
  /** false until npm run positions has added the recorded ten-player snapshots */
  recorded: boolean;
}

/** How the rest of the circuit does on this map. */
export interface MapLeague {
  /** teams counted, without the scouted one */
  teams: number;
  /** all their attack rounds, and those that ended on each site */
  all: SiteCounts;
  /** the same for every cue asked for */
  cues: Record<string, SiteCounts>;
  /** per team and side: habits of every player with enough rounds here */
  players: PlayerHabit[];
  /** how well a single look at all ten names the plant site, per team and second */
  commit: { id: string; name: string; points: { t: number; right: number; guess: number; n: number }[] }[];
}
export interface SiteCounts {
  n: number;
  by: Record<string, number>;
}
export interface PlayerHabit {
  name: string;
  team: string;
  side: 0 | 1;
  rounds: number;
  /** share of recorded moments more than 20 m from the next teammate */
  alone: number | null;
  /** share of rounds in the first fight, and of those won */
  duel: number;
  duelWon: number | null;
}
