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
}

/** [x, y, z] in scene meters. */
export type Vec3Like = readonly [number, number, number] | [number, number, number];
