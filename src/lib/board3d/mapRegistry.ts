/**
 * 3D settings per map. The layout (floors, walls, boxes) always comes from the map's minimap, so
 * every map the app can show in 2D also works in 3D. What this file adds is what the minimap
 * can't say: heights, and a colour scheme so each map has its own character.
 *
 * NOTHING here is measured in game. No reference screenshots, measurements or models were supplied
 * for any map (see docs/board-3d.md, "Missing reference material"). Every height is an estimate
 * and the 3D board labels it as one. To refine a map, edit its entry: elevations are keyed by the
 * callout names the 2D board shows.
 */
import type { MapConfig3D, Palette } from "./types.ts";

const DEFAULT_PALETTE: Palette = { floor: "#393D47", wall: "#464B56", cap: "#60656E", cover: "#6E7584", site: "#56657A", sky: "#0B1120", sun: "#F4EBDD" };

/**
 * Each map gets a desaturated scheme of its own: dark floors, mid walls and light roofs so the
 * layout reads from above, all well below the team colours (#38BDF8, #FB7185).
 */
const PALETTES: Record<string, Partial<Palette>> = {
  haven: { floor: "#3F3B35", wall: "#514A40", cap: "#6B6357", cover: "#857866", site: "#5E5A40", sun: "#FFE9C7" },
  ascent: { floor: "#393D44", wall: "#4A4F56", cap: "#63696F", cover: "#727982", site: "#55604F" },
  bind: { floor: "#403A32", wall: "#554B3D", cap: "#706550", cover: "#877760", site: "#665A3D", sun: "#FFE2B8" },
  split: { floor: "#343C42", wall: "#444F56", cap: "#5D666D", cover: "#66737B", site: "#44585F" },
  icebox: { floor: "#36414A", wall: "#475661", cap: "#66737D", cover: "#6E8290", site: "#4A6177", sun: "#E6F1FF" },
  breeze: { floor: "#403F35", wall: "#545241", cap: "#706D5A", cover: "#7E7A63", site: "#46605B", sun: "#FFF1D6" },
  fracture: { floor: "#3D3536", wall: "#514241", cap: "#6A5856", cover: "#7A6463", site: "#5E4747" },
  pearl: { floor: "#323C3C", wall: "#3F4F4E", cap: "#586866", cover: "#617574", site: "#405C5A" },
  lotus: { floor: "#373D35", wall: "#495142", cap: "#626A5B", cover: "#6F7966", site: "#52613F" },
  sunset: { floor: "#423733", wall: "#57453E", cap: "#725D53", cover: "#84685D", site: "#6A4F40", sun: "#FFDCC2" },
  abyss: { floor: "#353341", wall: "#444152", cap: "#5E5B6E", cover: "#6A6680", site: "#4E4968", sky: "#080A14" },
  summit: { floor: "#373C41", wall: "#495057", cap: "#656D73", cover: "#707A83", site: "#4F6273", sun: "#EEF4FF" },
  corrode: { floor: "#3A3C32", wall: "#4B4E3C", cap: "#656753", cover: "#73765E", site: "#5C5C3B" },
};

const WALL = { m: 5, accuracy: "estimated" as const };
const COVER = { m: 1.8, accuracy: "estimated" as const };
const LEDGE = { m: 1, accuracy: "estimated" as const };

const COMMON_NOTES = [
  "Layout (floors, walls, boxes) is traced from the official minimap, so positions match the 2D board exactly.",
  "Every height is an estimate: walls 5 m, boxes 1.8 m, lines between two floors (steps, rails, ledges) 1 m.",
  "One floor per spot: bridges, tunnels and rooms stacked over each other are not modelled.",
  "No doors, windows or openings in walls; a wall either blocks sight or isn't there.",
];

const MISSING = ["in-game screenshots per area", "floor heights per callout", "wall and box heights", "door and window openings", "stacked floors (tunnels, bridges)"];

/** Estimated floor heights. Haven is the first map with any: still unmeasured, from gameplay knowledge only. */
const ELEVATIONS: Record<string, { e: Record<string, number>; notes: string[] }> = {
  haven: {
    e: { "A Sewer": -1.5, "A Tower": 2.5, "C Garage": 1.5, "Defender Spawn": 1, "Mid Window": 1 },
    notes: [
      "Haven heights (estimated, not measured): A Sewer about 1.5 m below the A Lobby floor, A Tower and C Garage raised, Defender Spawn and Mid Window slightly raised. Everything else is level.",
      "Ramps between areas are blended over about 5 m and are not where the real stairs are.",
    ],
  },
};

export function mapConfig3D(key: string): MapConfig3D {
  const el = ELEVATIONS[key];
  return {
    key,
    palette: { ...DEFAULT_PALETTE, ...PALETTES[key] },
    wallHeight: WALL,
    coverHeight: COVER,
    ledgeHeight: LEDGE,
    elevations: el?.e ?? {},
    elevationAccuracy: el ? "estimated" : "missing",
    rampMeters: 4,
    notes: [...COMMON_NOTES, ...(el?.notes ?? ["No floor heights yet: every area sits at the same level."])],
    references: { have: ["official minimap (valorant-api.com), the same picture as the 2D board", "callout names and positions (valorant-api.com)"], missing: MISSING },
  };
}

/** Maps with any height data beyond the flat default. */
export const MAPS_WITH_ELEVATION = Object.keys(ELEVATIONS);
