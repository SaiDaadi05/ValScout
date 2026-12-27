import type { Level } from "../evidence.ts";
import type { How } from "../types.ts";

/** What the server hands to the Operator map: one team, every map, both sides, every Operator round. */

/** The outline of a map, traced from its picture so that it stays sharp at any zoom. */
export interface MapShape {
  /** outline of the floor and of everything drawn on it, 0 to 1000 */
  floor: string;
  walls: string;
  /** floor only, few points, for small sizes */
  rough: string;
  /** box the floor fills */
  box: [number, number, number, number];
}

export interface Game {
  id: string;
  date: string;
  opp: string;
  event: string;
  patch: string | null;
  score: [number, number];
}

export interface Beat {
  t: number;
  kind: "place" | "hit" | "kill" | "hurt" | "dies" | "leaves" | "gets" | "drops" | "plant" | "defuse";
  label: string;
  text: string;
}

export type After = "stays" | "repeeks" | "back" | "rotates" | "dies" | "drops";

/** One round in which the team starts with an Operator, with everything its replay needs. */
export interface TreeRound {
  /** the round everywhere else in the app */
  id: string;
  /** position in the side's list */
  i: number;
  /** position of the match in the map's list */
  g: number;
  rn: number;
  score: [number, number];
  won: boolean;
  /** buys, own and theirs: 0 pistol, 1 eco, 2 half, 3 full */
  buy: [number, number];
  dur: number;
  plant: number | null;
  site: string | null;
  defuse: number | null;
  /** slot of the carrier the round is counted under */
  j: number;
  player: string;
  agent: string;
  how: How;
  /** another player had a second one */
  second: string | null;
  names: string[];
  agents: string[];
  /** where it opens. Null when no record says */
  open: { u: number; v: number; t: number; place: number; zone: string } | null;
  /** key of the position it is filed under */
  pos: string;
  contact: { t: number; first: boolean; u: number; v: number; to: [number, number] | null } | null;
  kills: number;
  /** second the Operator is lost, null when it lived */
  lost: number | null;
  died: boolean;
  /** 10 s after the first contact */
  after: { move: After; place: number | null; way: [number, number][] } | null;
  /** second at which they leave the opening spot for good */
  left: number | null;
  /** part of the map they went to when they left */
  went: string | null;
  mates: string[];
  nearest: number | null;
  /** where the other four stand at 1:25, by part of the map. Null when not all are recorded */
  four: Record<string, number> | null;
  /** utility of teammates near it in the opening: [ability, player] */
  help: [string, string][];
  /** where the Operator opened in their next Operator round of the same half */
  next: { i: number; kept: boolean } | null;
  beats: Beat[];
  /** kills: t, killer, victim, killer u, v, victim u, v, with the Operator */
  K: [number, number, number, number, number, number, number, 0 | 1][];
  /** utility: t, slot, ability index, u, v, relation to the Operator (0 away, 1 near, 2 likely support, 3 own, 4 other side) */
  C: [number, number, number, number, number, number][];
  /** one entry per player: first second, then u, v deltas once a second */
  P: [number, number[]][];
  /** seconds in which the carrier's spot is worked out between far records */
  gaps: [number, number][];
}

export interface Position {
  key: string;
  name: string;
  zone: string;
  u: number;
  v: number;
}

/** A count with its rounds. `right` and `wrong` point into the side's Operator rounds. */
export interface Finding {
  topic: string;
  text: string;
  brief: string;
  k: number;
  n: number;
  against: string;
  base: number | null;
  level: Level;
  right: number[];
  wrong: number[];
}
export interface Tell {
  kind: string;
  cue: string;
  means: string;
  zone: string | null;
  when: string;
  sight: "live" | "sometimes" | "record";
  /** answer is yes when the cue is there, and without looking */
  k: number;
  n: number;
  base: number;
  /** and without the cue */
  k0: number;
  n0: number;
  /** the other way around: cue seen when the answer is yes, and when it is no */
  back: [number, number, number, number];
  level: Level;
  response: string;
  ability: string | null;
  right: number[];
  wrong: number[];
}
export interface UtilRow {
  ability: string;
  zone: string | null;
  who: string;
  a: [number, number];
  b: [number, number];
  t: number | null;
  level: Level;
  right: number[];
}
export interface Counter {
  aim: string;
  threat: string;
  why: string;
  see: { text: string; k: number; n: number }[];
  answers: { text: string; basis: "seen" | "habit" | "general"; proof: [number, number, number, number] | null }[];
  next: { text: string; k: number; n: number } | null;
  level: Level;
  beat: number[];
  held: number[];
}
export interface Setup {
  name: string;
  marks: string[];
  k: number;
  of: number;
  won: number;
  level: Level;
  typical: number;
  weakness: string | null;
  rounds: number[];
}
export interface Shape {
  text: string;
  a: [number, number];
  b: [number, number];
  level: Level;
}
export interface MoneyRow {
  label: string;
  a: [number, number];
  b: [number, number];
  level: Level;
}

export interface Side {
  /** 0 attack, 1 defense */
  s: 0 | 1;
  /** rounds per match that have inventories in the feed, and how many of those were won: what "how often" is counted over */
  per: { g: number; known: number; won: number }[];
  /** share of Operator rounds of the other teams here */
  normal: number | null;
  rounds: TreeRound[];
  positions: Position[];
  findings: Finding[];
  tells: Tell[];
  tried: number;
  setups: Setup[];
  counters: Counter[];
  /** with an Operator against without, full buys only; then by part of the map against elsewhere */
  utility: { key: string; rows: UtilRow[] }[];
  shape: { key: string; rows: Shape[]; mean: Record<string, number>; other: Record<string, number> }[];
  money: MoneyRow[];
}

export interface MapPart {
  map: string;
  name: string;
  shape: MapShape;
  sites: { name: string; u: number; v: number }[];
  /** names of the abilities the rounds point at */
  abilities: string[];
  games: Game[];
  sides: [Side, Side];
}

export interface Strip {
  g: string;
  map: string;
  date: string;
  opp: string;
  /** one per round: number, side, won, how it was got (null none), lost by the end */
  cells: [number, 0 | 1, 0 | 1, How | null, 0 | 1][];
}

/** A team without its maps: they come one by one, so the page can say how far it is. */
export type TeamHead = Omit<Team, "maps"> & { maps: string[] };

export interface Team {
  id: string;
  name: string;
  full: string;
  /** their usual Operator player and everyone who had one, all maps */
  main: string | null;
  players: { name: string; n: number; agents: [string, number][] }[];
  maps: MapPart[];
  strips: Strip[];
  /** "last|saved|credits" for both sides: k, n, smoothed rate, base, what was left out */
  odds: [Record<string, [number, number, number, number, string]>, Record<string, [number, number, number, number, string]>];
}
