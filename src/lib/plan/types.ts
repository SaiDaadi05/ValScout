/**
 * A plan on the tactics board: pages of players, utility and drawings on one clock.
 * Positions are world units (1 cm) and world yaw, like everything else in the app, so a plan keeps
 * its accuracy whatever map picture, zoom or screen it was made on.
 */
import type { Team } from "../board.ts";
import type { Vec2 } from "../mapTransform.ts";

export type { Team, Vec2 };

/** Speeds in m/s. Knife out is the wiki's running speed; the others are the game's published movement speeds. */
export const PACE = { run: 5.4, knife: 6.75, walk: 3.62, sprint: 9.11 } as const;
export type Pace = keyof typeof PACE;
export const PACE_NAME: Record<Pace, string> = { run: "Rifle out", knife: "Knife out", walk: "Walking", sprint: "Neon sprint" };

/** How we know where something is. Only `placed` was put there by staff. */
export type Basis = "placed" | "guess" | "habit" | "recorded" | "estimated";
export const BASIS_NAME: Record<Basis, string> = {
  placed: "Placed by us",
  guess: "Our guess",
  habit: "Where they usually stand",
  recorded: "From a recorded round",
  estimated: "Estimated from a recorded round",
};

interface Common {
  id: number;
  group?: number;
  lock?: boolean;
  hide?: boolean;
  /** drawn only during this phase */
  only?: string;
}

/** One run: leaves at `t` for the last of `to`, over the others. */
export interface Move {
  t: number;
  to: Vec2[];
  pace: Pace;
  /** seconds it takes, when it was set by hand or recorded */
  dur?: number;
  /** follow the points as they are instead of walking around walls */
  free?: boolean;
}

export interface AgentObj extends Common {
  kind: "agent";
  team: Team;
  agent: string;
  name?: string;
  x: number;
  y: number;
  yaw: number;
  lift?: number;
  /** what they see is drawn */
  cone?: boolean;
  moves: Move[];
  /** [second, world yaw]: turns to look somewhere */
  looks: [number, number][];
  basis?: Basis;
  /** [rounds they stood here, rounds counted] */
  often?: [number, number];
  /** second they die */
  out?: number;
  /** who kills them */
  outBy?: number;
  /** stretches of a recorded round in which the spot is worked out, not recorded: [from, to] */
  soft?: [number, number][];
}

export interface AbilityObj extends Common {
  kind: "ability";
  team: Team;
  agent: string;
  ability: string;
  x: number;
  y: number;
  yaw: number;
  lift?: number;
  /** the player who uses it */
  by?: number;
  /** second it is up, the moment teams call. It is cast a little earlier, see clock.ts */
  t: number;
  /** seconds it lasts when set by hand, null = until the end */
  dur?: number | null;
  /** steered abilities: the way it flies or runs, after the first point */
  path?: Vec2[];
  /** metres, for abilities whose length the player picks */
  len?: number;
  /** range rings hidden */
  quiet?: boolean;
  basis?: Basis;
  /** from a recorded round: this is where it was thrown from, the landing spot is not in the data */
  thrown?: boolean;
}

export type Dash = 0 | 1 | 2;
/** Freehand, lines, arrows, polygons and zones: a list of points and a look. */
export interface LineObj extends Common {
  kind: "line";
  made: "pen" | "arrow" | "line" | "zone" | "box";
  pts: Vec2[];
  color: string;
  width: number;
  dash: Dash;
  alpha: number;
  head?: boolean;
  curve?: boolean;
  closed?: boolean;
  label?: string;
}
export interface CircleObj extends Common {
  kind: "circle";
  x: number;
  y: number;
  /** world units */
  r: number;
  color: string;
  width: number;
  dash: Dash;
  alpha: number;
  label?: string;
}
export interface TextObj extends Common {
  kind: "text";
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
}
export interface MarkObj extends Common {
  kind: "mark";
  x: number;
  y: number;
  n: number;
  color: string;
}
/** A tape measure: straight, or the way a player would walk. */
export interface MeasureObj extends Common {
  kind: "measure";
  a: Vec2;
  b: Vec2;
  walk: boolean;
}
export interface SightObj extends Common {
  kind: "sight";
  a: Vec2;
  b: Vec2;
}
export type Obj = AgentObj | AbilityObj | LineObj | CircleObj | TextObj | MarkObj | MeasureObj | SightObj;
export type Kind = Obj["kind"];
export type Drawn = LineObj | CircleObj | TextObj | MarkObj;

export interface Phase {
  id: string;
  t: number;
  name: string;
  /** what gets called, one thing a line */
  note?: string;
}
export interface Plant {
  /** second the plant starts; the spike is down four seconds later */
  t: number;
  x: number;
  y: number;
  by?: number;
}
export const PLANT_TIME = 4;
export const SPIKE_TIME = 45;
export const ROUND_TIME = 100;
export const BUY_TIME = 30;

export interface Page {
  id: string;
  name: string;
  /** seconds after the barriers drop; negative while buying */
  start: number;
  end: number;
  phases: Phase[];
  objs: Obj[];
  plant: Plant | null;
  notes: string;
}

export interface Slot {
  agent: string;
  name?: string;
}
export interface Version {
  n: number;
  at: number;
  note: string;
  pages: Page[];
  rosters: Record<Team, Slot[]>;
  us: Team;
}
export interface Plan {
  v: 3;
  id: string;
  name: string;
  map: string;
  /** the side we play */
  us: Team;
  rosters: Record<Team, Slot[]>;
  pages: Page[];
  made: number;
  saved: number;
  /** the team it was made for */
  against?: { id: string; name: string };
  /** where it came from: a recorded round, a counter, a file */
  from?: string;
  /** the recorded round it was opened from */
  round?: string;
  /** a third team plays our side, as in a recorded round we weren't in */
  guest?: string;
  /** id of the call in the match brief it belongs to */
  call?: string;
  versions: Version[];
}
