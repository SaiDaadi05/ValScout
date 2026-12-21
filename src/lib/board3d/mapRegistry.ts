/**
 * 3D settings per map. The layout (floors, walls, boxes) always comes from the map's minimap, so
 * every map the app can show in 2D also works in 3D. What this adds is what the minimap can't say:
 * floor heights per area, and hand-placed detail (platforms, stairs, walls with openings, crates,
 * doors, ropes, teleporters) from reference screenshots and the wiki's map markers, in maps/*.ts.
 *
 * Nothing here is measured in game: every height is an estimate with a confidence tag, and the 3D
 * board says so. To refine a map, edit its file in maps/.
 */
import type { MapConfig3D, MapRecon, Palette } from "./types.ts";
import { recon as abyss } from "./maps/abyss.ts";
import { recon as ascent } from "./maps/ascent.ts";
import { recon as bind } from "./maps/bind.ts";
import { recon as breeze } from "./maps/breeze.ts";
import { recon as corrode } from "./maps/corrode.ts";
import { recon as fracture } from "./maps/fracture.ts";
import { recon as haven } from "./maps/haven.ts";
import { recon as icebox } from "./maps/icebox.ts";
import { recon as lotus } from "./maps/lotus.ts";
import { recon as pearl } from "./maps/pearl.ts";
import { recon as split } from "./maps/split.ts";
import { recon as summit } from "./maps/summit.ts";
import { recon as sunset } from "./maps/sunset.ts";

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
  "Heights are estimates unless a feature says otherwise: walls 5 m, boxes 1.8 m, lines between two floors (steps, rails, ledges) 1 m.",
  "One floor per spot: bridges and rooms stacked over each other show only the upper floor.",
];

const MISSING = ["in-game height measurements (every floor and wall height is estimated)", "stacked floors (tunnels under bridges)", "exact stair positions on most maps"];

/** Reconstruction data per map: per-callout floor heights plus hand-placed detail (see maps/*.ts). */
const RECON: Record<string, MapRecon> = { abyss, ascent, bind, breeze, corrode, fracture, haven, icebox, lotus, pearl, split, summit, sunset };

export function mapConfig3D(key: string): MapConfig3D {
  const r = RECON[key];
  const elevations: Record<string, number> = {};
  for (const [k, v] of Object.entries(r?.elevations ?? {})) elevations[k] = v.y;
  const known = Object.keys(elevations).length > 0 || (r?.detail.zones?.length ?? 0) > 0;
  const confs = Object.entries(r?.elevations ?? {});
  return {
    key,
    palette: { ...DEFAULT_PALETTE, ...PALETTES[key] },
    wallHeight: WALL,
    coverHeight: COVER,
    ledgeHeight: LEDGE,
    elevations,
    elevationAccuracy: known ? "estimated" : "missing",
    rampMeters: 4,
    notes: [
      ...COMMON_NOTES,
      ...(confs.length
        ? [`Floor heights per area (${confs.map(([k, v]) => `${k} ${v.y > 0 ? "+" : ""}${v.y} m ${v.conf}`).join(", ")}). Neighbouring areas are blended into ramps about 4 m long, except areas 2 m or more above or below the base (heavens, towers, pits), which keep a hard edge; real stairs are only where the map detail places them.`]
        : ["No per-area floor heights: areas sit at the same level except where the map detail places platforms or stairs."]),
    ],
    references: { have: ["official minimap (valorant-api.com), the same picture as the 2D board", "callout names and positions (valorant-api.com)", ...(r?.detail.refs ?? [])], missing: [...MISSING, ...(r?.detail.open ?? [])] },
    detail: r?.detail,
  };
}

/** Maps with any height data beyond the flat default. */
export const MAPS_WITH_ELEVATION = Object.keys(RECON).filter((k) => Object.keys(RECON[k].elevations).length || RECON[k].detail.zones?.length);

/**
 * Callout anchors for the 3D board: the published point, or the corrected one where a map's data names it
 * (a few published points sit off their area, which would put that area's floor height on the wrong ground).
 */
export function anchoredCallouts<C extends { name: string; u: number; v: number }>(key: string, side: number, callouts: C[]): C[] {
  const fix = RECON[key]?.detail.anchors;
  if (!fix || !side) return callouts;
  return callouts.map((c) => (fix[c.name] ? { ...c, u: fix[c.name][0] / side, v: fix[c.name][1] / side } : c));
}
