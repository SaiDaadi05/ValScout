/** Shared types for the 3D board. All lengths are scene meters (see coordinates.ts). */

/** How a figure is known. Only "confirmed" may be presented as fact. */
export type Accuracy = "confirmed" | "estimated" | "missing";

export interface Palette {
  /** walkable floor */
  floor: string;
  /** solid walls and building blocks */
  wall: string;
  /** wall tops, lighter so the layout reads from above */
  cap: string;
  /** small cover: boxes, crates, pillars */
  cover: string;
  /** tint for bomb sites */
  site: string;
  /** scene background */
  sky: string;
  /** key light colour */
  sun: string;
}

/** Per-map 3D description. Everything not marked confirmed is an estimate and says so in the UI. */
export interface MapConfig3D {
  key: string;
  palette: Palette;
  /** wall height above the floor next to it */
  wallHeight: { m: number; accuracy: Accuracy };
  /** height of small enclosed blocks on the minimap (boxes, crates) */
  coverHeight: { m: number; accuracy: Accuracy };
  /** height of free-standing minimap lines between two floors (steps, railings, ledges) */
  ledgeHeight: { m: number; accuracy: Accuracy };
  /**
   * Floor height per callout (as named on valorant-api), meters above the map's reference floor.
   * Unlisted callouts sit at `baseHeight`. Floors between callouts are blended into ramps.
   */
  elevations: Record<string, number>;
  elevationAccuracy: Accuracy;
  baseHeight?: number;
  /** length (m) of the ramp blended in where two areas of different height meet */
  rampMeters?: number;
  /** free-text notes shown in the 3D panel: what is known, what is a guess */
  notes: string[];
  /** reference material used, and what is still missing */
  references: { have: string[]; missing: string[] };
  /** hand-reconstructed detail from reference screenshots (floors, stairs, rooms, doors); optional */
  detail?: MapDetail;
}

/** How sure a reconstructed figure is. high = measured on the minimap or several agreeing references; medium = read off screenshots; low = inferred. */
export type Confidence = "high" | "medium" | "low";
/** [x0, z0, x1, z1] in scene meters */
export type Rect = [number, number, number, number];
export type XZ = [number, number];

/** A flat floor raised or sunk relative to the reference floor (0). */
export interface ZoneSpec { name: string; rect?: Rect; poly?: XZ[]; y: number; conf: Confidence; note?: string }
/** A flight of stairs inside rect, rising toward `up` from y0 to y1. Steps are drawn about 0.18 m high. */
/** Steps from y0 to y1 rising toward `up`; ramp = one smooth slope instead of treads. */
export interface StairSpec { rect: Rect; up: "n" | "s" | "e" | "w"; y0: number; y1: number; ramp?: boolean; conf: Confidence; note?: string }
/** An opening along a wall: s0..s1 meters from `a`. Doorways reach the floor; windows have a sill. */
export interface Opening { s0: number; s1: number; top: number; sill?: number; arch?: boolean }
export interface WallSpec { name: string; a: XZ; b: XZ; t: number; h: number; y0?: number; openings?: Opening[]; conf: Confidence; note?: string }
/**
 * Cover drawn and collided as its real (rotated) footprint. y0 = height above the floor it stands on (stacked crates).
 * profile = top height along the width (u 0..1 from the -w/2 end, h above its base), for shapes like a truck
 * with a tall back and a low hood; h is then the tallest point.
 */
export interface BoxSpec { name?: string; c: XZ; w: number; d: number; rot?: number; h: number; y0?: number; profile?: [number, number][]; kind?: "crate" | "box" | "machine" | "barrel" | "pillar"; conf: Confidence; note?: string }
export interface RoofSpec { name: string; rect: Rect; y: number; kind: "beams" | "planks" | "slab"; axis?: "x" | "z"; ridge?: number; conf: Confidence; note?: string }
/** Map mechanics. shutter = vertical rolling bomb door; rotating = panel turning about its middle; auto = door that only opens from inside. */
export interface DoorSpec { type: "shutter" | "rotating" | "auto"; name: string; a?: XZ; b?: XZ; pivot?: XZ; w?: number; t?: number; axis?: "x" | "z"; h: number; y0?: number; hp?: number; conf: Confidence; note?: string }
export interface PanelSpec { type: "panel" | "glass" | "breakable"; name: string; a: XZ; b: XZ; h: number; y0?: number; hp?: number; conf: Confidence; note?: string }
/** Traversal links: teleporter (one-way), rope (ascender, bottom to top), drop (one-way fall), zipline. */
export interface LinkSpec { type: "teleporter" | "rope" | "drop" | "zipline"; name: string; a: XZ; b?: XZ; h?: number; y0?: number; y1?: number; conf: Confidence; note?: string }
export interface PropSpec { type: "boat" | "table" | "bench" | "planter"; c: XZ; w?: number; d?: number; len?: number; rot?: number; h?: number; conf: Confidence; note?: string }

/**
 * A walkable surface stacked over another floor (bridge, heaven over hell, walkway): drawn as a slab
 * from y - t to y with real space underneath. Players on it carry a lift above the ground floor;
 * the slab blocks sight lines between the levels.
 */
export interface DeckSpec { name: string; rect?: Rect; poly?: XZ[]; y: number; t?: number; conf: Confidence; note?: string }

export interface MapDetail {
  /** stacked walkable surfaces (the ground below keeps its own floor) */
  decks?: DeckSpec[];
  /** minimap drawings that are not floor (e.g. Bind's teleporter route lines): cleared to off-map */
  voids?: Rect[];
  /** Corrected callout anchors (scene meters) where the published callout point sits off its area. */
  anchors?: Record<string, XZ>;
  /** outer edge drawn as a low parapet of this height instead of full walls (cliff-edged maps) */
  rim?: { h: number; conf: Confidence; note?: string };
  /** draw the map simply: level rails, no tiny stubs, walls in whole runs (maps checked against footage) */
  simplify?: boolean;
  /** simplified maps: one flat top for every wall and filler mass (m); default the highest wall top */
  solidTop?: number;
  /**
   * measured wall heights (metres above the floor at the wall): each outline or block wall within `r` metres
   * (default 8) of a point takes the distance-weighted height of the points around it; other walls keep the default
   */
  wallTops?: { at: XZ; h: number; r?: number; conf: Confidence }[];
  /** solid on the minimap but walkable in game (ledges you can stand on): cleared to floor */
  walkable?: Rect[];
  /** areas drawn as floor on the minimap that are solid (a passage narrower than drawn) */
  solid?: Rect[];
  /** open drops (a chasm, a pit): transparent minimap inside these rects stays open instead of filled */
  pits?: Rect[];
  /** walkable pieces (connected) under these points are not floor either */
  voidAt?: XZ[];
  /** auto-detected boxes and ledges whose centre lies in one of these are replaced by authored geometry */
  remove?: Rect[];
  zones?: ZoneSpec[];
  stairs?: StairSpec[];
  walls?: WallSpec[];
  boxes?: BoxSpec[];
  /** height for an auto-detected box: the box under `at` */
  boxHeights?: { at: XZ; h: number; conf: Confidence }[];
  roofs?: RoofSpec[];
  doors?: DoorSpec[];
  panels?: PanelSpec[];
  links?: LinkSpec[];
  props?: PropSpec[];
  /** which reference images were used for this map, and what would settle the open questions */
  refs: string[];
  open: string[];
}

/** Everything reconstructed for one map (src/lib/board3d/maps/<map>.ts). */
export interface MapRecon {
  /** floor height per callout (m), blended into ramps where areas meet; detail zones and stairs override */
  elevations: Record<string, { y: number; conf: Confidence; note?: string }>;
  detail: MapDetail;
}

/** Map mechanics state shown on the board (affects collision and sight). */
export interface MechState {
  doors: "open" | "closed" | "destroyed";
  /** rotating doors, degrees from closed */
  rotation: number;
}

/** Cell kinds in MapModel.kind. */
export const VOID = 0;
export const FLOOR = 1;
export const WALL = 2;
export const COVER = 3;
/** a free-standing minimap line between two floors: a step, railing or ledge */
export const LEDGE = 4;

/** A merged solid block, axis-aligned in the scene. */
export interface Block {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** bottom and top heights */
  y0: number;
  y1: number;
  kind: "wall" | "cover" | "ledge";
}

/** The reconstructed map: a 2.5D height field plus merged solid blocks. */
export interface MapModel {
  key: string;
  /** cells per side */
  n: number;
  /** meters per cell */
  cell: number;
  /** meters per side (n * cell) */
  side: number;
  /** VOID / FLOOR / WALL / COVER / LEDGE per cell, row-major (z rows, x columns) */
  kind: Uint8Array;
  /** floor height under each cell (solids: the floor they stand on) */
  floor: Float32Array;
  /** top of whatever occupies the cell: the floor for floor cells, the block top for solids, +inf outside the map */
  top: Float32Array;
  /** floor height at the (n+1)^2 grid corners, for a smooth walkable surface */
  corner: Float32Array;
  /** nearest callout index per floor cell (-1 = none) */
  region: Int16Array;
  regions: string[];
  blocks: Block[];
  /** 0..1 how enclosed each floor cell is (baked ambient occlusion) */
  ao: Float32Array;
  config: MapConfig3D;
  /** mechanics state the collision grid was built for */
  mech?: MechState;
  /** per cell: the highest floor within ~6 m, which wall tops and section cuts are measured from (level beside ramps) */
  wallBase?: Float32Array;
  /** 1 per cell drawn from the map detail (authored walls and doors) rather than traced */
  authored?: Uint8Array;
  /** the minimap at full resolution, per pixel 0 transparent / 1 floor / 2 line: the renderer traces
   * wall outlines from it so they follow the drawn lines exactly (the cell grid stays for collision) */
  fine?: { w: number; cls: Uint8Array };
  /** doors and panels as built: their ends reach the walls beside them */
  doors?: DoorSpec[];
  panels?: PanelSpec[];
}

/** [x, y, z] in scene meters. */
export type Vec3Like = readonly [number, number, number] | [number, number, number];
