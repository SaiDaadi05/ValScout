import type { Buy, GameRow, RoundRow, Side, TeamProfile } from "./types";
import { BUY_LABEL, title } from "./format";

export type SideFilter = Side | "both";
export type Situation = "all" | "bonus" | "postPistolLoss" | "afterWin" | "afterLoss";
export type Half = "all" | "first" | "second" | "ot";

export interface Filters {
  /** map name, or "all" */
  map: string;
  side: SideFilter;
  /** their buy this round; empty means every buy */
  buys: Buy[];
  /** the other team's buy this round; empty means every buy */
  obuys: Buy[];
  situation: Situation;
  result: "all" | "won" | "lost";
  half: Half;
  /** most recent N maps, or "all" */
  recent: "all" | "5" | "10" | "20" | "40";
  /** event name, or "all" */
  event: string;
  /** player id, or "all" */
  player: string;
}

export type FilterKey = keyof Filters;

export const DEFAULT_FILTERS: Filters = {
  map: "all",
  side: "both",
  buys: [],
  obuys: [],
  situation: "all",
  result: "all",
  half: "all",
  recent: "all",
  event: "all",
  player: "all",
};

export const BUYS: Buy[] = ["pistol", "eco", "half", "full"];

export const SITUATION_LABEL: Record<Situation, string> = {
  all: "Any round",
  bonus: "Bonus round (after a pistol win)",
  postPistolLoss: "Round after a pistol loss",
  afterWin: "After winning the last round",
  afterLoss: "After losing the last round",
};

export const HALF_LABEL: Record<Half, string> = { all: "Both halves", first: "First half", second: "Second half", ot: "Overtime" };

/** Maps the team has played, most played first. */
export function mapsPlayed(team: TeamProfile): [string, number][] {
  const c = new Map<string, number>();
  for (const g of team.games) c.set(g.map, (c.get(g.map) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]);
}

/** The map a single-map page shows: the chosen one if the team played it, else their most played. */
export function effectiveMap(team: TeamProfile, map: string): string | undefined {
  const maps = mapsPlayed(team);
  return maps.some(([m]) => m === map) ? map : maps[0]?.[0];
}

export function events(team: TeamProfile): string[] {
  return [...new Set(team.games.map((g) => g.event))];
}

function halfOf(rn: number): Half {
  if (rn <= 12) return "first";
  if (rn <= 24) return "second";
  return "ot";
}

function situationOk(r: RoundRow, s: Situation) {
  switch (s) {
    case "all":
      return true;
    case "bonus":
      return (r.rn === 2 || r.rn === 14) && r.after === true;
    case "postPistolLoss":
      return (r.rn === 2 || r.rn === 14) && r.after === false;
    case "afterWin":
      return r.after === true;
    case "afterLoss":
      return r.after === false;
  }
}

export interface Scope {
  /** games that pass the match filters (event, recent, map) */
  games: GameRow[];
  /** rounds that pass every round filter */
  rounds: RoundRow[];
  /** okRound[i] is true when team.rounds[i] passes */
  okRound: boolean[];
  /** true for a spatial point's round index; points from older data without one always pass */
  roundOk: (ri: number | undefined) => boolean;
  /** player filter for points and players */
  playerOk: (pid: string) => boolean;
  /** the single map shown on map pages */
  map: string | undefined;
  /** one short label per active filter */
  labels: string[];
  /** true when any filter beyond the map choice is narrowing rounds */
  narrowed: boolean;
  /** true when spatial points carry round indexes (pipeline built after the filter update) */
  linked: boolean;
}

/** Applies the filters a page supports to one team's data. */
export function scopeOf(team: TeamProfile, f: Filters, keys: readonly FilterKey[], opts: { singleMap?: boolean; forUs?: boolean } = {}): Scope {
  const has = (k: FilterKey) => keys.includes(k);
  const labels: string[] = [];
  let games = team.games;
  if (has("event") && f.event !== "all") {
    games = games.filter((g) => g.event === f.event);
    labels.push(f.event.replace("VCT Americas - ", ""));
  }
  if (has("recent") && f.recent !== "all") {
    games = games.slice(0, +f.recent);
    labels.push(`Last ${f.recent} maps`);
  }
  let map: string | undefined;
  if (has("map")) {
    map = opts.singleMap ? effectiveMap(team, f.map) : f.map === "all" ? undefined : f.map;
    if (map) {
      games = games.filter((g) => g.map === map);
      labels.unshift(title(map));
    }
  }
  const gids = new Set(games.map((g) => g.gid));
  const narrowing: string[] = [];
  if (has("side") && f.side !== "both") narrowing.push(f.side === "attacker" ? "Attack" : "Defense");
  if (has("buys") && f.buys.length) narrowing.push(f.buys.map((b) => BUY_LABEL[b]).join(" + "));
  if (has("obuys") && f.obuys.length) narrowing.push(`vs ${f.obuys.map((b) => BUY_LABEL[b].toLowerCase()).join(" + ")}`);
  if (has("situation") && f.situation !== "all") narrowing.push(SITUATION_LABEL[f.situation]);
  if (has("result") && f.result !== "all") narrowing.push(f.result === "won" ? "Rounds won" : "Rounds lost");
  if (has("half") && f.half !== "all") narrowing.push(HALF_LABEL[f.half]);
  labels.push(...narrowing);
  const playerKey = has("player") && f.player !== "all" && !opts.forUs ? f.player : null;
  if (playerKey) labels.push(team.names[playerKey] ?? "Player");

  const okRound = team.rounds.map(
    (r) =>
      gids.has(r.gid) &&
      (!has("side") || f.side === "both" || r.side === f.side) &&
      (!has("buys") || !f.buys.length || f.buys.includes(r.buy)) &&
      (!has("obuys") || !f.obuys.length || f.obuys.includes(r.obuy)) &&
      (!has("situation") || situationOk(r, f.situation)) &&
      (!has("result") || f.result === "all" || r.won === (f.result === "won")) &&
      (!has("half") || f.half === "all" || halfOf(r.rn) === f.half),
  );
  const rounds = team.rounds.filter((_, i) => okRound[i]);
  const anySp = Object.values(team.spatial)[0];
  const linked = !!anySp && (anySp.kills[0]?.[8] !== undefined || anySp.casts[0]?.[9] !== undefined);
  return {
    games,
    rounds,
    okRound,
    roundOk: (ri) => (ri === undefined ? true : !!okRound[ri]),
    playerOk: (pid) => !playerKey || pid === playerKey,
    map,
    labels,
    narrowed: narrowing.length > 0 || labels.length > (map ? 1 : 0),
    linked,
  };
}

/** Filters that change for our own team: everything but the player. */
export function sameFiltersForUs(keys: readonly FilterKey[]) {
  return keys.filter((k) => k !== "player");
}
