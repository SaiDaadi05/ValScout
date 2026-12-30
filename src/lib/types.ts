export type Side = "attacker" | "defender";
export type Buy = "pistol" | "eco" | "half" | "full";

export interface TeamMeta {
  id: string;
  name: string;
  circuit: "vct" | "gc";
  maps: number;
  series: number;
  events: string[];
  last: string;
}

export interface Index {
  teams: TeamMeta[];
  maps: string[];
  events: Record<string, number>;
  players: Record<string, { id: string; name: string; team: string }>;
  timeLabels: string[];
  /** pipeline output version; older data lacks movement */
  dataVersion?: number;
}

/** Output version of the pipeline this app expects (pipeline/aggregate.py index.json). */
export const DATA_VERSION = 2;

export interface GameRow {
  gid: string;
  sid: string;
  date: string;
  event: string;
  stage: string;
  map: string;
  opp: string;
  oppId: string;
  score: number;
  oscore: number;
  won: boolean;
  start: Side | undefined;
  atkW: number;
  atkL: number;
  defW: number;
  defL: number;
  pick: "us" | "them" | "decider" | null;
  players: { id: string; name: string; agent: string | null }[];
}

export interface RoundRow {
  g: number;
  gid: string;
  m: string;
  rn: number;
  side: Side;
  won: boolean;
  wt: string | null;
  buy: Buy;
  obuy: Buy;
  lv: number;
  olv: number;
  fk: 0 | 1 | null;
  fkt: number | null;
  fkw: string | null;
  fkz: string | null;
  plant: string | null;
  pt: number | null;
  defuse: boolean;
  op: number;
  oop: number;
  k: number;
  d: number;
  util: number;
  ult: number;
  clutch: number | null;
  cw: boolean | null;
  after: boolean | null | undefined;
  /** players holding an Operator this round (bought or picked up) */
  oph?: string[];
  /** one OpSource letter per entry of oph */
  ops?: string;
  /** one line per player: see PlayerRound */
  ps?: PlayerRound[];
}

/** [playerId, kills, died, openingKill, openingDeath, kast, traded, damage, headshotHits, hits, utility, ultimates, inClutch, operatorKills] */
export type PlayerRound = [string, number, 0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1, number, number, number, number, number, 0 | 1, number];

/** [roundIndex, playerId, castKeyIndex, time, flags (1 before first kill, 2 after plant), zoneIndex or -1] */
export type CastLogRow = [number, string, number, number, number, number];

export interface PoolRow {
  w: number;
  l: number;
  rw: number;
  rl: number;
  atkW: number;
  atkL: number;
  defW: number;
  defL: number;
  picked: number;
  banned: number;
  oppPicked: number;
  decider: number;
}

export interface VetoStep {
  a: "banned" | "picked" | "decider";
  us: boolean | null;
  map: string;
}

export interface Veto {
  series: number;
  firstBan: Record<string, number>;
  secondBan: Record<string, number>;
  firstPick: Record<string, number>;
  bans: Record<string, number>;
  picks: Record<string, number>;
  history: { sid: string; date: string; event: string; opp: string | null; steps: VetoStep[] }[];
}

export interface PlayerAbility {
  agent: string;
  ability: string;
  slot: string;
  casts: number;
}

export interface Player {
  id: string;
  name: string;
  rounds: number;
  agents: { agent: string; rounds: number }[];
  k: number;
  d: number;
  kpr: number;
  dpr: number;
  adr: number;
  kd: number;
  hs: number;
  fk: number;
  fd: number;
  fkpr: number;
  fdpr: number;
  kast: number;
  mk: number;
  mk3: number;
  clutch: number;
  clutchW: number;
  traded: number;
  utilPr: number;
  ultPr: number;
  abilDmgPr: number;
  abilKills: number;
  atkRounds: number;
  defRounds: number;
  op: { rounds: number; rate: number; kills: number; fk: number; deaths: number; won: number; atk: number; def: number };
  abilities: PlayerAbility[];
}

export interface AbilityRow {
  agent: string;
  ability: string;
  slot: string;
  casts: number;
  perRound: number;
  atkPerRound: number | null;
  defPerRound: number | null;
  time: number[];
  postPlant: number;
  preContact: number;
  dmg: number;
  kills: number;
  usedRounds: number;
  usedWon: number;
  situ: Record<string, number>;
  zones: Record<string, number>;
}

export interface OpHolder {
  id: string;
  name: string;
  rounds: number;
  r_attacker?: number;
  r_defender?: number;
  won: number;
  kills: number;
  deaths: number;
  fk: number;
  fd: number;
  bought: number;
  /** rounds by where the Operator came from (see OpSource) */
  src_b?: number;
  src_k?: number;
  src_a?: number;
  src_m?: number;
}

/** b bought, k kept from last round, a picked up after last round (inferred), m picked up mid-round (inferred) */
export type OpSource = "b" | "k" | "a" | "m";

export interface Operator {
  holders: OpHolder[];
  byBuy: Record<string, [number, number]>;
  killsTime: number[];
  deathsToOp: number;
  enemyOpRounds: number;
  killZones: { side: Side; zone: string; n: number }[];
  byMapSide: { map: string; side: Side; rounds: number; op: number }[];
  /** holder-rounds by source */
  src?: Record<OpSource, number>;
}

/** [u, v, t, side(0 atk / 1 def), weapon, playerId, firstKill, roundWon, roundIndex] */
export type KillPt = [number, number, number, 0 | 1, string | null, string, 0 | 1, boolean, number?];
/** [u, v, t, side, ability, agent, playerId, slot, aimDir, roundIndex] */
export type CastPt = [number, number, number, 0 | 1, string, string | null, string, string | null, [number, number] | null, number?];
/** [u, v, t, site, won, roundIndex] */
export type PlantPt = [number, number, number, string | null, boolean, number?];
/** [u, v, t, playerId, roundIndex] */
export type SetupPt = [number, number, number, string, number?];
/** [u, v, t, side, playerId, isKill(1) / death(0), roundIndex] */
export type OpPt = [number, number, number, 0 | 1, string, 0 | 1, number?];

export interface Spatial {
  kills: KillPt[];
  deaths: KillPt[];
  casts: CastPt[];
  plants: PlantPt[];
  setup: SetupPt[];
  op: OpPt[];
  orbs: [number, number, string][];
  duels?: DuelPt[];
}

/**
 * Opening duel seen from the team: [roundIndex, t, side, won, weapon, theirPlayer, otherPlayer,
 * theirUV, otherUV, theirApproach, otherApproach]. Approaches are tracks with t relative to the kill (negative).
 */
export type DuelPt = [number, number, 0 | 1, 0 | 1, string | null, string, string, [number, number] | null, [number, number] | null, number[], number[]];

export interface MetricInfo {
  [key: string]: [string, "pct" | "sec" | "num", string];
}

export interface TeamProfile {
  team: TeamMeta;
  metrics: Record<string, number | null>;
  metricInfo: MetricInfo;
  games: GameRow[];
  rounds: RoundRow[];
  pool: Record<string, PoolRow>;
  veto: Veto;
  players: Player[];
  abilities: AbilityRow[];
  operator: Operator;
  spatial: Record<string, Spatial>;
  comps: Record<string, { agents: string[]; n: number }[]>;
  agentPool: { agent: string; maps: number }[];
  orbs: number;
  names: Record<string, string>;
  core: string[];
  /** [agent, ability, slot] for castLog rows */
  castKeys?: [string, string, string][];
  zones?: string[];
  castLog?: CastLogRow[];
}

export interface League {
  circuit: string;
  teams: string[];
  metrics: Record<string, { mean: number; sd: number; n: number; min: number; max: number; values: Record<string, number> }>;
  abilityPerRound: Record<string, number | null>;
  players?: Record<string, number[]>;
}

export interface MapMeta {
  map: string;
  rot: number;
  lo: [number, number];
  span: number;
  sites: { name: string; u: number; v: number; r: number }[];
  spawn: { attacker: [number, number]; defender: [number, number] };
  /** true when the image is the official minimap (valorant-api.com) */
  official?: boolean;
  callouts?: { name: string; u: number; v: number }[];
  /** game units to map units: u = y * xm + xa, v = x * ym + ya (before rotation) */
  api?: { xm: number; ym: number; xa: number; ya: number };
}

/** Movement samples of one player in one round: [t, u, v, t, u, v, ...], t in seconds from barrier drop. */
export type Track = number[];

/** One team on one map: [roundIndex into TeamProfile.rounds, side (0 attack, 1 defense), tracks by player]. */
export interface TeamTracks {
  team: string;
  map: string;
  rounds: [number, 0 | 1, Record<string, Track>][];
}

export interface ReplayRound {
  rn: number;
  sides: Record<string, Side>;
  win: string;
  wt: string | null;
  dur: number;
  lv: Record<string, number>;
  buy: Record<string, Buy>;
  plant: { t: number; uv: [number, number] | null; site: string | null; by: string } | null;
  defuse: { t: number; by: string } | null;
  /** [t, killer, victim, weapon, killerUV, victimUV] */
  kills: [number, string, string, string | null, [number, number] | null, [number, number] | null][];
  /** [t, player, ability, slot, uv, aim] */
  casts: [number, string, string, string | null, [number, number] | null, [number, number] | null][];
  weapons: Record<string, string | null>;
  /** movement samples per player (rebuilt data only) */
  trk?: Record<string, Track>;
  opsrc?: Record<string, OpSource>;
}

export interface Replay {
  gid: string;
  sid: string;
  date: string;
  event: string;
  map: string;
  teams: Record<string, string>;
  players: Record<string, { name: string; team: string; agent: string | null }>;
  rounds: ReplayRound[];
}

/** One plain-language pattern from pipeline/patterns.py. */
export type PatternKind =
  | "opening" | "first-kill-rotation" | "rotation" | "setup" | "utility" | "retake" | "post-plant" | "vs-opponent" | "economy" | "tempo";

export interface Finding {
  id: string;
  map: string;
  side: Side;
  kind: PatternKind;
  text: string;
  /** rounds behind the finding */
  n: number;
  /** the share of those rounds the finding talks about, and its 90% range */
  rate: number;
  lo: number;
  hi: number;
  /** the share it is compared with, always outside the range */
  base: number;
  /** what the base is, e.g. "other teams on this map and side" */
  against: string;
}

export interface PatternSideTable {
  rounds: number;
  winRate: number;
  fkShare: number;
  fkZones?: { zone: string; won: number; lost: number }[];
  openers?: { player: string; duels: number; won: number }[];
  firstContact?: number;
  plants?: Record<string, number>;
  plantRate?: number;
  plantTime?: number;
  afterOpening?: { opening: "win" | "lose"; where: string; n: number; plantRate: number; plants: Record<string, number>; winRate: number }[];
  defaultShapes?: Record<string, number>;
  setups?: { setup: string; n: number }[];
  anchors?: { player: string; region: string; share: number; n: number }[];
  avgOnSite?: Record<string, number>;
  rotations?: { where: string; n: number; avgAdded: number; threePlus: number }[];
  retakes?: Record<string, { n: number; won: number }>;
  utility?: { agent: string; ability: string; slot: string; rounds: number; rate: number; early: number; winUsed: number; winNot: number | null; zone: string | null }[];
}

export interface PatternMap {
  games: number;
  rounds: number;
  findings: Finding[];
  tables: { attacker?: PatternSideTable; defender?: PatternSideTable; opponents: { opp: string; won: boolean; n: number }[] };
}

export interface TeamPatterns {
  team: { id: string; name: string };
  version: number;
  notes: string;
  maps: Record<string, PatternMap>;
  overall: Finding[];
}
