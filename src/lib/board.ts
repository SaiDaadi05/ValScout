/**
 * The tactics board's state, shared by the 2D and 3D views. Both views read and write this one
 * object, so switching views never copies, resets or duplicates a plan.
 *
 * Positions are VALORANT world units (cm) and a world yaw (see mapTransform.ts). The 3D view turns
 * them into scene meters with board3d/coordinates.ts and back, losslessly.
 */
import type { MapTransform, Vec2 } from "./mapTransform";

export type Team = "atk" | "def";

/** Board items live in world space: game units (cm) and a world yaw, so they keep their size and spot whatever the map image does. */
export interface Item {
  id: number;
  kind: "agent" | "ability";
  team: Team;
  agent: string;
  /** ability name, for abilities */
  ability?: string;
  x: number;
  y: number;
  /** world yaw in degrees */
  yaw: number;
  vision: boolean;
  /**
   * Meters above the floor under the item, when it is not standing on that floor (on a box or a
   * ledge). Optional: boards saved before the 3D view have none and sit on the floor. Moving an item
   * in 2D clears it, since the flat map can't tell what it is standing on.
   */
  lift?: number;
}

export interface Stroke {
  c: string;
  /** world points, game units */
  pts: Vec2[];
}

export interface BoardState {
  v: 2;
  items: Item[];
  strokes: Stroke[];
  rosters: Record<Team, string[]>;
  us: Team;
}

/** Version 1, saved before world coordinates: map units (0..1), facing in degrees clockwise from up, strokes in the 1000 box. */
interface LegacyItem {
  id: number;
  kind: "agent" | "ability";
  team: Team;
  agent: string;
  ability?: string;
  u: number;
  v: number;
  rot: number;
  vision: boolean;
}

export type Armed = Pick<Item, "kind" | "team" | "agent" | "ability">;

/**
 * Sets a team's lineup. Agents left out of it come off the board too, with every ability they had
 * placed; the other team, even when it plays the same agent, and the drawings stay as they are.
 */
export function withLineup(s: BoardState, team: Team, agents: string[]): BoardState {
  return { ...s, rosters: { ...s.rosters, [team]: agents }, items: s.items.filter((i) => i.team !== team || agents.includes(i.agent)) };
}

export const US_C = "#38BDF8";
export const THEM_C = "#FB7185";
export const EMPTY: BoardState = { v: 2, items: [], strokes: [], rosters: { atk: [], def: [] }, us: "def" };
export const boardKey = (map: string) => `scout.board.${map}`;
/** Agent field of view in degrees (VALORANT's horizontal FOV at 16:9). */
export const AGENT_FOV = 103;

/**
 * Saved boards from before world coordinates are converted with the map's transform. The old copy
 * is kept under `<key>.v1` so nothing is lost if the conversion ever needs redoing.
 */
export function migrateBoard(raw: unknown, tf: MapTransform): BoardState {
  const s = (raw ?? {}) as Omit<Partial<BoardState>, "items" | "strokes" | "v"> & { v?: number; items?: (Item | LegacyItem)[]; strokes?: { c: string; pts: Vec2[] }[] };
  if (s.v === 2) return { ...EMPTY, ...(s as Partial<BoardState>), v: 2, rosters: rostersOf(s.rosters) };
  const items: Item[] = (s.items ?? []).map((i) => {
    if ("x" in i) return i as Item;
    const l = i as LegacyItem;
    const [x, y] = tf.mapToWorld([l.u, l.v]);
    return { id: l.id, kind: l.kind, team: l.team, agent: l.agent, ability: l.ability, vision: l.vision, x, y, yaw: tf.mapHeadingToYaw(l.rot ?? 0) };
  });
  const strokes: Stroke[] = (s.strokes ?? []).map((st) => ({ c: st.c, pts: st.pts.map((p) => tf.boxToWorld(p)) }));
  return { v: 2, items, strokes, rosters: rostersOf(s.rosters), us: s.us === "atk" ? "atk" : "def" };
}

/** Saved rosters can be partial or hand-edited: always hand back both teams as string lists. */
function rostersOf(r: unknown): Record<Team, string[]> {
  const o = (r ?? {}) as Partial<Record<Team, unknown>>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((a): a is string => typeof a === "string") : []);
  return { atk: list(o.atk), def: list(o.def) };
}

export function loadBoard(map: string, tf: MapTransform): BoardState {
  try {
    const raw = localStorage.getItem(boardKey(map));
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw);
    if (parsed?.v !== 2) localStorage.setItem(`${boardKey(map)}.v1`, raw);
    return migrateBoard(parsed, tf);
  } catch {
    return EMPTY;
  }
}
