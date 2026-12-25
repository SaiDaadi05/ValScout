/**
 * Every playable agent's abilities: the single source of truth for sizes, ranges, timings and
 * behaviour. The tactics board, the round replay, the debug overlay, the tests and the accuracy
 * report (docs/ability-accuracy-report.md) all read this file and nothing else.
 *
 * Units: meters, seconds, degrees, meters per second. Geometry is described in the world, around
 * where the ability lands (or the caster, for self-centred effects), facing along the cast
 * direction. It is converted to the map only when drawn (see mapTransform.ts / abilityGeometry.ts).
 *
 * Every number is a Figure that says where it comes from. `null` means nobody publishes it:
 * the drawing then shows the ability as "size unknown" rather than a made-up circle.
 *
 * Source tags (see docs/ability-data.md):
 *   game-files   wiki.playvalorant.com stats row tagged "Game files"            (verified)
 *   patch-notes  a Riot patch note, `ref` names it (wiki tags rows with it)    (verified)
 *   in-game      shown in the game's own UI or counted in-game                 (verified)
 *   estimated    wiki row tagged "estimated / manually tested", not confirmed  (community-tested)
 *   community    another community source (ValoReview's abilityfacts.py, fandom,
 *                or a size measured on ValoPlant's board where nobody publishes one) (community-tested)
 *   derived      computed from other figures here, the note says how          (derived)
 *   unverified   carried over from this app's previous tables; no source re-read this pass
 *
 * Patch: wiki.playvalorant.com as read on 2026-12-20 and checked again on 2026-12-25, v13.11 (2026-12-01).
 */

export const DATA_PATCH = "13.11";
export const DATA_READ_ON = "2026-12-25";
export const WIKI = "https://wiki.playvalorant.com/en-us/";

export type Status = "game-files" | "patch-notes" | "in-game" | "estimated" | "community" | "derived" | "unverified";
export type Tier = "verified" | "community-tested" | "derived" | "unverified" | "unknown";

export interface Figure {
  v: number;
  s: Status;
  /** patch for patch-notes, or the outside source for community */
  ref?: string;
  note?: string;
}

export const tierOf = (f: Figure | null | undefined): Tier =>
  !f ? "unknown" : f.s === "game-files" || f.s === "patch-notes" || f.s === "in-game" ? "verified" : f.s === "estimated" || f.s === "community" ? "community-tested" : f.s === "derived" ? "derived" : "unverified";

const gf = (v: number, note?: string): Figure => ({ v, s: "game-files", note });
const pn = (v: number, ref: string, note?: string): Figure => ({ v, s: "patch-notes", ref, note });
const ig = (v: number, note?: string): Figure => ({ v, s: "in-game", note });
const est = (v: number, note?: string): Figure => ({ v, s: "estimated", note });
const der = (v: number, note: string): Figure => ({ v, s: "derived", note });
const com = (v: number, ref: string, note?: string): Figure => ({ v, s: "community", ref, note });

const VALOREVIEW = "ValoReview abilityfacts.py (github.com/dhinakar-v/ValoReview), citing valorant.fandom.com";
/** Measured on valoplant.gg's board (Bind, 2026-12-20); see docs/valoplant-comparison.md for the method. */
const VALOPLANT = "ValoPlant board, measured on screen 2026-12-20 (docs/valoplant-comparison.md)";

/** Top-down shape of one zone, in meters, around the ability's anchor and facing. */
export type Geometry =
  /** footprint of a sphere or cylinder; body = how it stands up in 3D (cylinder = open-topped ring, dome = sphere sitting on the ground) */
  | { type: "circle"; r: Figure | null; body?: "cylinder" | "dome" }
  /** a strip along the facing, from `start` ahead of the anchor; body tube = a lying cylinder in 3D, as wide as the strip */
  | { type: "rect"; length: Figure | null; width: Figure | null; start?: Figure; body?: "tube" }
  /** a sector clipped by walls when it needs line of sight; r null = until a wall or the map edge */
  | { type: "cone"; r: Figure | null; angle: Figure | null; los: boolean }
  /** everything with line of sight to the anchor within r (null = unlimited) */
  | { type: "sight"; r: Figure | null }
  /** a straight wall; across = perpendicular to the facing, along = out along it; wire = a single line between two solids, not a barrier */
  | { type: "wall"; length: Figure | null; thickness: Figure | null; height?: Figure | null; align: "along" | "across"; anchor: "start" | "center"; segments?: number; stopsAtTerrain?: boolean; wire?: boolean }
  /** Neon's Fast Lane: two walls either side of a lane */
  | { type: "lanes"; front: Figure; back: Figure; gap: Figure; stopsAtTerrain: boolean }
  /** Deadlock's Barrier Mesh: walls from a centre out to four orbs */
  | { type: "cross"; span: Figure }
  /** a travel path along the facing (steerable or bouncing in game; drawn straight) */
  | { type: "path"; length: Figure | null; start?: Figure }
  /** Astra's Cosmic Divide: a line across the whole map */
  | { type: "mapLine" }
  /** affects or reveals the whole map */
  | { type: "global" };

export type ZoneRole = "area" | "inner" | "detect" | "vision" | "leash" | "travel" | "secondary";

export interface Zone {
  id: string;
  label: string;
  role: ZoneRole;
  geo: Geometry;
  /** null = not published */
  los?: boolean | null;
  throughWalls?: boolean | null;
  /** zone grows from nothing over this long once active */
  expand?: Figure;
}

export type CastMode =
  | "thrown" // grenade-like arc, lands where physics says
  | "fired" // straight projectile or bolt
  | "map-target" // picked on a map or with an indicator, from the caster's position (smokes)
  | "placed" // put down at a nearby aimed spot
  | "fixed-forward" // always travels the same distance forward
  | "self" // centred on the caster
  | "ally" // targets a teammate
  | "corpse" // targets a dead body
  | "global"; // whole map

export interface Cast {
  mode: CastMode;
  /** furthest the ability can be cast or placed from the caster */
  range?: Figure | null;
  rangeNote?: string;
  /** shortest placement distance, where one exists */
  minRange?: Figure;
  /** fixed distance for fixed-forward casts */
  fixed?: Figure;
  speed?: Figure | null;
  maxTravel?: Figure | null;
  bounces?: number | null;
  surface?: "horizontal" | "vertical" | "any" | null;
  maxHeight?: Figure;
  underhand?: boolean;
  /** stays active only while the caster is within this distance */
  leash?: Figure;
}

export interface Timing {
  windup?: Figure;
  /** delay after landing before it does anything */
  activation?: Figure;
  /** how long the effect lasts; null = not published */
  duration?: Figure | null;
  /** stays until destroyed, triggered or the round ends */
  persists?: boolean;
  destroyedOnDeath?: boolean;
  /** the duration is counted from the cast, windup included */
  total?: boolean;
}

export type Category = "smoke" | "molly" | "damage" | "wall" | "recon" | "flash" | "debuff" | "movement" | "trap" | "heal" | "buff" | "weapon" | "revive" | "teleport";

/** How faithfully the app can draw or play the ability on a flat map. */
export type Behaviour = "drawn" | "approximate" | "marker-only";

export interface AbilitySpec {
  agentId: string;
  agentName: string;
  abilityId: string;
  name: string;
  slot: "C" | "Q" | "E" | "X";
  category: Category;
  /** other names the match feed or valorant-api use */
  aliases?: string[];
  cast: Cast;
  timing: Timing;
  /** goes on a wall in game: which way it faces from it, and whether it can sit at any height or stands on the ground */
  mount?: { faces: "out" | "through"; height: "any" | "ground" };
  zones: Zone[];
  requiresLineOfSight: boolean | null;
  penetratesWalls: boolean | null;
  terrainCollision: string | null;
  placementRestrictions: string[];
  /** wiki page name (WIKI + page) or a full URL */
  page: string;
  /** wiki page could not be read this pass; figures come from elsewhere */
  pageUnread?: boolean;
  behaviour: Behaviour;
  /** what the flat map can't show */
  limitations: string[];
  /** disagreements between sources, and between this table and the app's old ones */
  conflicts?: string[];
  missing?: string[];
}

type Def = Omit<AbilitySpec, "agentId" | "agentName" | "abilityId" | "requiresLineOfSight" | "penetratesWalls" | "terrainCollision" | "placementRestrictions" | "limitations" | "zones" | "timing" | "cast"> & {
  cast?: Cast;
  timing?: Timing;
  zones?: Zone[];
  los?: boolean | null;
  walls?: boolean | null;
  terrain?: string | null;
  place?: string[];
  limits?: string[];
};

export const abilityKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const circle = (id: string, label: string, r: Figure | null, role: ZoneRole = "area", extra: Partial<Zone> = {}, body?: "cylinder" | "dome"): Zone => ({ id, label, role, geo: { type: "circle", r, ...(body ? { body } : {}) }, ...extra });
const NO_GEO_LIMIT = "Self or ally effect with no area on the map; shown as a marker only.";
const FLASH_LIMIT = "Blinds anyone with line of sight to the detonation, with no range limit; the drawn area is line of sight on the minimap's floor plan, which has no doors, boxes, heights or smokes.";
const HEIGHT_LIMIT = "The minimap is flat: height, ledges and elevation changes are not modelled.";

function agent(agentId: string, agentName: string, defs: Def[]): AbilitySpec[] {
  return defs.map((d) => {
    const { los, walls, terrain, place, limits, ...rest } = d;
    return {
      ...rest,
      agentId,
      agentName,
      abilityId: abilityKey(d.name),
      cast: d.cast ?? { mode: "self" },
      timing: d.timing ?? {},
      zones: d.zones ?? [],
      requiresLineOfSight: los ?? null,
      penetratesWalls: walls ?? null,
      terrainCollision: terrain ?? null,
      placementRestrictions: place ?? [],
      limitations: [...(limits ?? []), ...(d.behaviour !== "marker-only" ? [HEIGHT_LIMIT] : [])],
    };
  });
}

export const ABILITIES: AbilitySpec[] = [
  ...agent("astra", "Astra", [
    {
      name: "Gravity Well", slot: "C", category: "debuff", page: "Gravity_Well", behaviour: "drawn",
      cast: { mode: "map-target", range: null, rangeNote: "Placed as a Star anywhere from Astral Form" },
      timing: { windup: pn(1.25, "v7.04"), duration: pn(2, "v7.04", "pull; then 2.5 s vulnerable (v11.08)") },
      zones: [circle("pull", "Pull, then vulnerable", pn(4.75, "v4.04"))],
    },
    {
      name: "Nova Pulse", slot: "Q", category: "debuff", page: "Nova_Pulse", behaviour: "drawn",
      cast: { mode: "map-target", range: null, rangeNote: "Placed as a Star anywhere from Astral Form" },
      timing: { windup: pn(1, "v7.04"), duration: pn(2.5, "v11.08", "concuss") },
      zones: [circle("concuss", "Concuss", pn(4.75, "v4.04", "the wiki infers it from the Astral Form change"))],
      place: ["Does not affect anyone fully underneath it (v4.04)"],
    },
    {
      name: "Nebula", slot: "E", category: "smoke", aliases: ["Nebula / Dissipate", "nebuladissipate", "Dissipate"], page: "Nebula_/_Dissipate", behaviour: "drawn",
      cast: { mode: "map-target", range: null, rangeNote: "Placed as a Star anywhere from Astral Form" },
      timing: { windup: gf(0.75), duration: est(14.25, "Dissipate fake smoke lasts 1 s (game files)") },
      zones: [circle("smoke", "Smoke", pn(4.75, "v4.04"))],
      los: true,
    },
    {
      name: "Cosmic Divide", slot: "X", category: "wall", aliases: ["Astral Form / Cosmic Divide", "astralformcosmicdivide"], page: "Cosmic_Divide", behaviour: "drawn",
      cast: { mode: "global", rangeNote: "Two points chosen anywhere from Astral Form" },
      timing: { windup: est(2.667), duration: est(21) },
      zones: [{ id: "wall", label: "Wall across the map: blocks bullets, sight and sound", role: "area", geo: { type: "mapLine" } }],
      walls: false,
      limits: ["Drawn as a straight line through the placed point along its facing, to the map edges."],
    },
  ]),
  ...agent("breach", "Breach", [
    {
      name: "Aftershock", slot: "C", category: "damage", page: "Aftershock", behaviour: "drawn",
      cast: { mode: "placed", range: gf(35), surface: "vertical" },
      timing: { windup: gf(2.2) },
      zones: [{ id: "blast", label: "Blast through the wall (2 hits of 80)", role: "area", geo: { type: "rect", length: gf(10, "cylinder length"), width: der(6, "2 x the 3 m cylinder radius (v3.0)"), body: "tube" }, throughWalls: true }],
      mount: { faces: "through", height: "any" },
      walls: true, place: ["Must be placed on a wall the charge can pass through"],
      limits: ["Place it on the wall and face it through the wall; the 10 m cylinder starts at the wall."],
    },
    {
      name: "Flashpoint", slot: "Q", category: "flash", page: "Flashpoint", behaviour: "approximate",
      cast: { mode: "placed", range: gf(35), surface: "vertical", maxTravel: gf(10, "max wall penetration depth") },
      timing: { windup: pn(0.5, "v1.07"), duration: pn(2.25, "v11.08", "max blind") },
      zones: [{ id: "flash", label: "Flash: anyone who can see it", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, walls: true, place: ["Must be placed on a wall the charge can pass through"],
      limits: [FLASH_LIMIT, "Place it where it pops (up to 10 m past the wall)."],
    },
    {
      name: "Fault Line", slot: "E", category: "debuff", page: "Fault_Line", behaviour: "drawn",
      cast: { mode: "fixed-forward" },
      timing: { windup: pn(1.1, "v11.08"), duration: pn(2.5, "v11.08", "concuss") },
      zones: [{ id: "quake", label: "Concuss strip (length set by charge)", role: "area", geo: { type: "rect", length: est(56, "8 to 56 m depending on charge (1 s to full, v3.0)"), width: pn(8, "v12.00"), start: pn(8, "v1.11", "distance between Breach and the area") }, throughWalls: true }],
      walls: true,
      limits: ["Drawn at full charge. It starts 8 m in front of Breach, like Rolling Thunder; the wiki does not say outright that the 56 m is counted from there."],
    },
    {
      name: "Rolling Thunder", slot: "X", category: "debuff", page: "Rolling_Thunder", behaviour: "drawn",
      cast: { mode: "fixed-forward" },
      timing: { windup: gf(0.6, "channel"), duration: pn(4, "v11.08", "concuss") },
      zones: [{ id: "quake", label: "Concuss, knock up", role: "area", geo: { type: "rect", length: est(32), width: pn(18, "v11.08"), start: pn(8, "v1.11", "distance between Breach and the area") }, throughWalls: true }],
      walls: true,
    },
  ]),
  ...agent("brimstone", "Brimstone", [
    {
      name: "Stim Beacon", slot: "C", category: "buff", page: "Stim_Beacon", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { duration: gf(12, "beacon"), },
      zones: [circle("field", "Fire-rate and speed buff", gf(6))],
    },
    {
      name: "Incendiary", slot: "Q", category: "molly", page: "Incendiary", behaviour: "drawn",
      cast: { mode: "thrown", bounces: 2, surface: "horizontal" },
      timing: { duration: gf(8, "0.25 s explosion, 0.75 s spread, 7 s at full size") },
      zones: [circle("fire", "Molly (60 dps)", gf(4.5), "area", { expand: gf(0.75, "spread time") })],
      terrain: "Bounces up to twice off horizontal terrain, detonates only on horizontal terrain",
    },
    {
      name: "Sky Smoke", slot: "E", category: "smoke", page: "Sky_Smoke", behaviour: "drawn",
      cast: { mode: "map-target", range: pn(55, "v4.04") },
      timing: { windup: pn(1, "v4.04", "deploy"), duration: pn(19.25, "v2.0") },
      zones: [circle("smoke", "Smoke", pn(4.15, "v8.09", "Riot: radius 410 >>> 415"))],
      los: true,
      conflicts: ["The replay's old table drew Sky Smoke at 4.6 m; the board used 4.15 m. 4.15 m is Riot's own figure."],
    },
    {
      name: "Orbital Strike", slot: "X", category: "damage", page: "Orbital_Strike", behaviour: "drawn",
      cast: { mode: "map-target", range: gf(60) },
      timing: { windup: gf(2), duration: der(3, "3 s at full size plus 0.75 s fade, inferred by the wiki from tick rate and damage") },
      zones: [circle("strike", "Strike (20 per tick, 6.67 ticks/s)", gf(9))],
    },
  ]),
  ...agent("chamber", "Chamber", [
    {
      name: "Trademark", slot: "C", category: "trap", page: "Trademark", behaviour: "drawn",
      cast: { mode: "placed", range: gf(12), surface: "horizontal" },
      timing: { activation: pn(2, "v6.11", "deploy"), duration: pn(4, "v5.12", "slow"), persists: true, destroyedOnDeath: true },
      zones: [
        circle("search", "Trigger: enemy in search radius", gf(10), "detect"),
        circle("slow", "Slow field", gf(6)),
      ],
      place: ["Horizontal terrain"],
      limits: ["Whether the trap needs line of sight to trigger is not published; the search radius is drawn as a plain circle."],
    },
    { name: "Headhunter", slot: "Q", category: "weapon", page: "Headhunter", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
    {
      name: "Rendezvous", slot: "E", category: "teleport", page: "Rendezvous", behaviour: "drawn",
      cast: { mode: "placed", range: gf(8.5), surface: "horizontal" },
      timing: { persists: true, destroyedOnDeath: true },
      zones: [circle("anchor", "Can teleport from inside (vertical cylinder)", pn(18, "v9.05"), "detect")],
      walls: true, terrain: "Recall works through terrain",
    },
    {
      name: "Tour De Force", slot: "X", category: "weapon", page: "Tour_De_Force", behaviour: "drawn",
      timing: { windup: gf(2.3), duration: pn(4, "v5.12", "slow") },
      zones: [circle("slow", "Slow field where an enemy dies", gf(6))],
      limits: ["Place it where the kill happens; the field is created at the victim."],
    },
  ]),
  ...agent("clove", "Clove", [
    { name: "Pick-me-up", slot: "C", category: "buff", page: "Pick-me-up", behaviour: "marker-only", timing: { duration: com(10, VALOREVIEW) }, limits: [NO_GEO_LIMIT] },
    {
      name: "Meddle", slot: "Q", category: "debuff", page: "Meddle", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { activation: pn(0.75, "v10.04", "after ground contact"), duration: gf(5, "decay incl. restoration") },
      zones: [circle("decay", "Decay (needs line of sight to the fragment)", pn(4, "v12.05"), "area", { los: true })],
      los: true,
    },
    {
      name: "Ruse", slot: "E", category: "smoke", page: "Ruse", behaviour: "drawn",
      cast: { mode: "map-target", range: gf(60, "while alive; 42.5 m after death") },
      timing: { windup: gf(1), duration: pn(14, "v12.05", "alive; 6 s after death") },
      zones: [circle("smoke", "Smoke", gf(4))],
      los: true,
      conflicts: ["The replay's old table drew Ruse at 4.1 m; the wiki gives 4.0 m (game files)."],
    },
    { name: "Not Dead Yet", slot: "X", category: "revive", page: "Not_Dead_Yet", behaviour: "marker-only", timing: { duration: com(10, VALOREVIEW) }, limits: [NO_GEO_LIMIT] },
  ]),
  ...agent("cypher", "Cypher", [
    {
      name: "Trapwire", slot: "C", category: "trap", page: "Trapwire", behaviour: "approximate",
      cast: { mode: "placed", range: gf(20), surface: "vertical" },
      timing: { activation: gf(1.5, "deploy"), windup: pn(0.7, "v13.00"), persists: true, destroyedOnDeath: true },
      zones: [{ id: "wire", label: "Tripwire to the opposite wall", role: "area", geo: { type: "wall", length: pn(15, "v5.10", "max wire length"), thickness: null, align: "along", anchor: "start", stopsAtTerrain: true, wire: true } }],
      mount: { faces: "out", height: "any" },
      place: ["Anchored on a wall, spans to the facing wall"],
      limits: ["Drawn from the placed point along its facing until a wall on the minimap or 15 m."],
    },
    {
      name: "Cyber Cage", slot: "Q", category: "smoke", page: "Cyber_Cage", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { duration: gf(7.25, "0.75 s forming, 6 s full, 0.5 s fading"), persists: true },
      zones: [circle("cage", "Smoke cage (open-topped cylinder)", gf(3.72), "area", { expand: gf(0.75, "formation") }, "cylinder")],
      los: true,
      conflicts: ["The replay's old table drew Cyber Cage at 3.3 m; the wiki gives 3.72 m (game files)."],
      limits: ["Thrown hidden and activated later: the replay can't tell when it was triggered."],
    },
    {
      name: "Spycam", slot: "E", category: "recon", page: "Spycam", behaviour: "approximate",
      cast: { mode: "placed", range: gf(20), surface: "vertical", maxHeight: gf(4.5) },
      timing: { persists: true, destroyedOnDeath: true },
      zones: [{ id: "view", label: "What the camera can see by turning (hemisphere)", role: "vision", geo: { type: "cone", r: null, angle: der(180, "the hemisphere the camera can turn within (wiki)"), los: true }, los: true }],
      mount: { faces: "out", height: "any" },
      los: true, place: ["On a wall with enough verticality, up to its top"],
      limits: ["The camera's own field of view is not published; the area shown is everything it can see by turning within its hemisphere, facing out from the wall."],
      missing: ["Camera field of view"],
    },
    {
      name: "Neural Theft", slot: "X", category: "recon", page: "Neural_Theft", behaviour: "drawn",
      cast: { mode: "corpse", range: pn(18, "v5.10") },
      timing: { windup: gf(2, "first reveal") },
      zones: [{ id: "reveal", label: "Reveals every living enemy, twice", role: "area", geo: { type: "global" } }],
    },
  ]),
  ...agent("deadlock", "Deadlock", [
    {
      name: "GravNet", slot: "E", category: "debuff", page: "GravNet", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal", underhand: true },
      timing: { windup: gf(0.4) },
      zones: [circle("net", "Forces crouch, 70% slow", pn(6.5, "v10.04"), "area", { throughWalls: true })],
      walls: true,
    },
    {
      name: "Sonic Sensor", slot: "Q", category: "trap", page: "Sonic_Sensor", behaviour: "approximate",
      cast: { mode: "placed", range: gf(14), surface: "vertical", maxHeight: gf(4.5) },
      timing: { activation: gf(1.75, "deploy"), windup: pn(0.5, "v8.0"), duration: pn(2.5, "v11.08", "concuss"), persists: true },
      zones: [{ id: "area", label: "Listens for footsteps, gunfire, ability sounds; concusses", role: "area", geo: { type: "rect", length: gf(9), width: gf(8) } }],
      mount: { faces: "out", height: "any" },
      place: ["Vertical terrain"],
      limits: ["The wiki gives 9 m length x 8 m width x 2 m depth without saying which way each runs; drawn 9 m out from the wall and 8 m across."],
    },
    {
      name: "Barrier Mesh", slot: "C", category: "wall", page: "Barrier_Mesh", behaviour: "approximate",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { windup: gf(3, "fortify"), duration: gf(30, "deploy included"), total: true },
      zones: [{ id: "mesh", label: "Movement-blocking walls (bullets pass)", role: "area", geo: { type: "cross", span: der(20, "a barrier runs 10 m from the centre orb to each outer orb (v8.0)") } }],
      los: false, terrain: "An orb is not created where it would not touch horizontal ground",
      limits: ["Drawn with all four barriers, 10 m from the centre each; in game an orb only forms where there is ground."],
    },
    {
      name: "Annihilation", slot: "X", category: "debuff", page: "Annihilation", behaviour: "approximate",
      cast: { mode: "fired", speed: gf(82.5), maxTravel: gf(40), bounces: 1 },
      timing: { windup: gf(0.5), duration: gf(7, "cocoon") },
      zones: [
        { id: "beam", label: "Nanowire pulse", role: "area", geo: { type: "rect", length: gf(40), width: der(6, "2 x the 3 m pulse radius (estimated)"), body: "tube" } },
        { id: "end", label: "Sphere at the end of its path", role: "secondary", geo: { type: "circle", r: gf(6.5) } },
      ],
      limits: ["Drawn straight; in game it can ricochet once off terrain."],
    },
  ]),
  ...agent("fade", "Fade", [
    {
      name: "Prowler", slot: "C", category: "recon", page: "Prowler", behaviour: "approximate",
      cast: { mode: "fired", speed: gf(10, "12 m/s once it detects an agent, 15 m/s on a trail") },
      timing: { windup: pn(0.6, "v5.10"), duration: pn(2.5, "v5.10", "search") },
      zones: [
        { id: "path", label: "Path while searching", role: "travel", geo: { type: "path", length: der(25, "10 m/s x 2.5 s search") } },
        { id: "detect", label: "Detects agents within 15 m in its frontal cone", role: "detect", geo: { type: "cone", r: gf(15), angle: null, los: true }, los: true },
      ],
      los: true,
      limits: ["The detection cone's angle is not published; only its 15 m reach is drawn, as a full sector of unknown width."],
      missing: ["Detection cone angle"],
    },
    {
      name: "Seize", slot: "Q", category: "debuff", page: "Seize", behaviour: "drawn",
      cast: { mode: "thrown" },
      timing: { windup: gf(0.7), duration: gf(4.5, "zone") },
      zones: [circle("tether", "Tether, deafen, decay", gf(6.58))],
    },
    {
      name: "Haunt", slot: "E", category: "recon", page: "Haunt", behaviour: "approximate",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { windup: gf(0.825), duration: pn(1.5, "v11.08", "eye") },
      zones: [{ id: "reveal", label: "Reveals enemies in line of sight", role: "area", geo: { type: "sight", r: gf(30) }, los: true }],
      los: true,
    },
    {
      name: "Nightfall", slot: "X", category: "debuff", page: "Nightfall", behaviour: "drawn",
      cast: { mode: "fixed-forward" },
      timing: { windup: est(0.6), duration: pn(8, "v11.08", "deafen and decay") },
      zones: [{ id: "wave", label: "Wave: mark, deafen, decay", role: "area", geo: { type: "rect", length: gf(40), width: pn(20, "v11.08") }, throughWalls: true }],
      walls: true,
      conflicts: ["The replay's old table drew Nightfall as a 15 m circle; it is a 40 x 20 m wave."],
      limits: ["The distance between Fade and the start of the wave is not published; drawn from Fade."],
    },
  ]),
  ...agent("gekko", "Gekko", [
    {
      name: "Mosh Pit", slot: "C", category: "molly", page: "Mosh_Pit", behaviour: "drawn",
      cast: { mode: "thrown" },
      timing: { duration: gf(3, "windup before the explosion; the wiki lists no separate duration") },
      zones: [circle("outer", "Molly, then explosion (75 at the edge)", gf(6.2)), circle("inner", "Full explosion (150)", gf(5.5), "inner")],
      conflicts: ["The replay's old table drew Mosh Pit at 5 m; the wiki gives 6.2 m outer and 5.5 m inner (game files), as does ValoReview."],
    },
    {
      name: "Wingman", slot: "Q", category: "debuff", page: "Wingman", behaviour: "approximate",
      cast: { mode: "fired", speed: gf(6.3) },
      timing: { duration: gf(5, "search"), windup: gf(0.6, "blast") },
      zones: [
        { id: "path", label: "Path while searching", role: "travel", geo: { type: "path", length: der(31.5, "6.3 m/s x 5 s search") } },
        { id: "detect", label: "Looks for enemies within 15 m ahead", role: "detect", geo: { type: "cone", r: gf(15), angle: null, los: true }, los: true },
      ],
      los: true, terrain: "Bounces off walls",
      missing: ["Detection cone angle"],
    },
    {
      name: "Dizzy", slot: "E", category: "flash", page: "Dizzy", behaviour: "approximate",
      cast: { mode: "thrown" },
      timing: { windup: est(0.65), duration: gf(2, "blind") },
      zones: [{ id: "blind", label: "Plasma at every enemy in line of sight", role: "area", geo: { type: "sight", r: gf(45) }, los: true }],
      los: true,
      conflicts: ["The board's old table drew Dizzy out to an arbitrary 60 m; its detection distance is 45 m (game files)."],
    },
    {
      name: "Thrash", slot: "X", category: "debuff", page: "Thrash", behaviour: "approximate",
      cast: { mode: "fired", speed: gf(11.22) },
      timing: { duration: gf(6, "detain") },
      zones: [
        { id: "path", label: "Furthest it can glide", role: "travel", geo: { type: "path", length: der(67.3, "11.22 m/s x 6 s search") } },
        { id: "lunge", label: "Detain where it lunges", role: "area", geo: { type: "circle", r: gf(5) } },
      ],
      limits: ["Steerable in game; drawn as the lunge circle where it is placed and a straight path back toward Gekko."],
    },
  ]),
  ...agent("harbor", "Harbor", [
    {
      name: "Storm Surge", slot: "C", category: "debuff", aliases: ["Cascade"], page: "Storm_Surge", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { windup: pn(0.6, "v12.00"), duration: gf(2, "nearsight") },
      zones: [circle("burst", "Nearsight and slow", gf(6), "area", { los: false })],
      los: false,
    },
    {
      name: "High Tide", slot: "Q", category: "wall", page: "High_Tide", behaviour: "approximate",
      cast: { mode: "fired", speed: gf(25), maxTravel: pn(60, "v12.02") },
      timing: { duration: pn(15, "v5.12") },
      zones: [{ id: "wall", label: "Water wall (8 m tall), slows", role: "area", geo: { type: "wall", length: pn(60, "v12.02"), thickness: null, height: pn(8, "v12.02"), align: "along", anchor: "start" }, throughWalls: true }],
      walls: true, los: true,
      limits: ["Steerable in game (bends up to 180 degrees per second); drawn straight at full length.", "Wall thickness is not published; drawn as a line."],
    },
    {
      name: "Cove", slot: "E", category: "smoke", page: "Cove", behaviour: "drawn",
      cast: { mode: "map-target", range: gf(80), speed: gf(64) },
      timing: { windup: gf(1, "deploy"), duration: pn(19.25, "v12.02") },
      zones: [circle("smoke", "Smoke; shield blocks bullets", gf(4.6))],
      los: true,
      conflicts: ["The board's old table used 4.5 m; the wiki gives 4.6 m (game files), as does ValoReview."],
    },
    {
      name: "Reckoning", slot: "X", category: "debuff", page: "Reckoning", behaviour: "approximate",
      cast: { mode: "fixed-forward", speed: gf(8) },
      timing: { duration: gf(3, "nearsight") },
      zones: [{ id: "wave", label: "Wave: nearsight and slow", role: "area", geo: { type: "rect", length: est(34, "travel distance"), width: est(21), start: est(8) }, throughWalls: true }],
      walls: true,
      limits: ["A moving wave of five 5.6 m chunks; drawn as the whole strip it sweeps."],
    },
  ]),
  ...agent("hush", "Hush", [
    {
      name: "Flow", slot: "C", category: "movement", page: "Flow", behaviour: "drawn",
      cast: { mode: "fixed-forward", fixed: est(17, "anchor distance, shorter if it hits terrain"), speed: gf(22.5) },
      timing: { windup: gf(0.75) },
      zones: [{ id: "path", label: "Pull toward the anchor", role: "travel", geo: { type: "path", length: est(17) } }],
    },
    {
      name: "Flashbulb", slot: "Q", category: "flash", page: "Flashbulb", behaviour: "approximate",
      cast: { mode: "thrown" },
      timing: { windup: est(0.5), duration: est(1.5, "max blind") },
      zones: [{ id: "flash", label: "Flash: anyone who can see it", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, limits: [FLASH_LIMIT],
    },
    {
      name: "Displacement", slot: "E", category: "debuff", page: "Displacement", behaviour: "approximate",
      cast: { mode: "thrown" },
      timing: { windup: est(0.8), duration: est(1.4, "concuss") },
      zones: [circle("pull", "Pull to centre, concuss on collision", com(5, VALOPLANT, "ValoPlant draws 5.05 m; the wiki publishes no radius"))],
      los: true, missing: ["Pull radius is not published by Riot or the wiki; the drawn 5 m is ValoPlant's"],
    },
    {
      name: "Suspension", slot: "X", category: "debuff", page: "Suspension", behaviour: "approximate",
      cast: { mode: "fired" },
      timing: { duration: gf(4, "levitate") },
      zones: [{ id: "lift", label: "Levitates players in line of sight", role: "area", geo: { type: "sight", r: est(7) }, los: true }],
      los: true, missing: ["Projectile speed"],
    },
  ]),
  ...agent("iso", "Iso", [
    {
      name: "Contingency", slot: "C", category: "wall", page: "Contingency", behaviour: "approximate",
      cast: { mode: "fixed-forward", maxTravel: gf(27.5, "13.75 m with alt fire") },
      timing: { duration: gf(5.4) },
      zones: [{ id: "path", label: "Moving bulletproof wall", role: "travel", geo: { type: "path", length: gf(27.5), start: gf(5) }, throughWalls: true }],
      walls: true,
      limits: ["The wall's width is not published; only the path it sweeps is drawn."],
      missing: ["Wall width"],
    },
    {
      name: "Undercut", slot: "Q", category: "debuff", page: "Undercut", behaviour: "drawn",
      cast: { mode: "fired", speed: gf(22.5) },
      zones: [{ id: "bolt", label: "Bolt: vulnerable, suppress", role: "area", geo: { type: "rect", length: der(34.875, "22.5 m/s x 1.55 s (wiki)"), width: der(6, "2 x the 3 m radius"), body: "tube" }, throughWalls: true }],
      timing: { duration: gf(4, "vulnerable") },
      walls: true,
    },
    { name: "Double Tap", slot: "E", category: "buff", page: "Double_Tap", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
    {
      name: "Kill Contract", slot: "X", category: "debuff", page: "Kill_Contract", behaviour: "drawn",
      cast: { mode: "fixed-forward" },
      timing: { duration: gf(13, "max duel") },
      zones: [{ id: "column", label: "Pulls the first enemy into a duel", role: "area", geo: { type: "rect", length: gf(36), width: pn(15, "v11.08") }, throughWalls: true }],
      walls: true,
    },
  ]),
  ...agent("jett", "Jett", [
    {
      name: "Cloudburst", slot: "C", category: "smoke", page: "Cloudburst", behaviour: "drawn",
      cast: { mode: "thrown" },
      timing: { duration: pn(2.5, "v7.04", "includes 0.6 s deployment") },
      zones: [circle("smoke", "Short smoke", gf(3.35))],
      los: true,
      conflicts: ["The replay's old table drew Cloudburst at 3.3 m; the wiki gives 3.35 m."],
    },
    {
      name: "Updraft", slot: "Q", category: "movement", page: "Updraft", behaviour: "marker-only",
      timing: { duration: gf(0.6) },
      zones: [],
      limits: ["A 5 m (estimated) vertical boost: nothing to draw on a flat map."],
    },
    {
      name: "Tailwind", slot: "E", category: "movement", page: "Tailwind", behaviour: "drawn",
      cast: { mode: "self" },
      timing: { windup: pn(1, "v7.04"), duration: gf(0.45, "dash") },
      zones: [{ id: "dash", label: "Dash", role: "travel", geo: { type: "path", length: est(11) } }],
      terrain: "Stops at walls",
    },
    { name: "Blade Storm", slot: "X", category: "weapon", page: "Blade_Storm", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
  ]),
  ...agent("kay/o", "KAY/O", [
    {
      name: "FRAG/ment", slot: "C", category: "molly", aliases: ["Fragment"], page: "FRAG-ment", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { windup: gf(0.5), duration: der(4, "4 ticks, 1 per second") },
      zones: [circle("outer", "Damage, falls off to the edge", pn(4, "v5.01", "diameter 10 m >>> 8 m")), circle("inner", "Full damage", gf(1), "inner")],
      los: false,
    },
    {
      name: "FLASH/drive", slot: "Q", category: "flash", aliases: ["Flashdrive"], page: "FLASH-drive", behaviour: "approximate",
      cast: { mode: "thrown", underhand: true },
      timing: { windup: ig(1.6, "max windup, primary fire (media reveal)"), duration: pn(2.25, "v11.08", "max blind") },
      zones: [{ id: "flash", label: "Flash: anyone who can see it", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, limits: [FLASH_LIMIT],
    },
    {
      name: "ZERO/point", slot: "E", category: "recon", aliases: ["Zeropoint"], page: "ZERO-point", behaviour: "drawn",
      cast: { mode: "thrown" },
      timing: { windup: gf(1), duration: ig(8, "suppression") },
      zones: [circle("suppress", "Suppress and reveal (pierces terrain)", gf(15), "area", { throughWalls: true })],
      walls: true,
      conflicts: ["The previous table drew it as line of sight only; the wiki says the pulse pierces terrain, so it is now a full circle."],
    },
    {
      name: "NULL/cmd", slot: "X", category: "debuff", aliases: ["Nullcmd"], page: "NULL-cmd", behaviour: "drawn",
      cast: { mode: "self" },
      timing: { windup: gf(1), duration: gf(12, "overload") },
      zones: [circle("pulse", "Suppressing pulses (5, every 3 s)", gf(42.5), "area", { throughWalls: true })],
      walls: true,
      limits: ["Centred on KAY/O, who moves; place it where KAY/O stands."],
    },
  ]),
  ...agent("killjoy", "Killjoy", [
    {
      name: "Nanoswarm", slot: "C", category: "molly", page: "Nanoswarm", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { duration: pn(5, "v13.00"), persists: true },
      zones: [circle("swarm", "Hidden molly", gf(4.5, "wiki marks it confirmed; same as the Turret's max deploy distance"))],
      conflicts: ["The replay's old table drew Nanoswarm at 3.5 m; the wiki gives 4.5 m.", "ValoReview (fandom) gives a 4 s duration; the wiki gives 5 s since v13.00."],
    },
    {
      name: "Alarmbot", slot: "Q", category: "trap", page: "Alarmbot", behaviour: "drawn",
      cast: { mode: "placed", range: gf(10), surface: "horizontal", leash: pn(40, "v1.11") },
      timing: { activation: est(1.85, "deploy"), duration: est(4, "vulnerable"), persists: true },
      zones: [circle("detect", "Chases enemies it detects", gf(5.5), "detect")],
    },
    {
      name: "Turret", slot: "E", category: "recon", page: "Turret", behaviour: "approximate",
      cast: { mode: "placed", range: gf(4.5), surface: "horizontal", leash: pn(40, "v1.11") },
      timing: { activation: gf(2.7, "deploy"), persists: true },
      zones: [
        { id: "view", label: "Shoots enemies in line of sight (100 degree cone)", role: "vision", geo: { type: "cone", r: null, angle: pn(100, "v8.0"), los: true }, los: true },
        { id: "near", label: "Full damage (8 per shot) within 20 m", role: "inner", geo: { type: "cone", r: ig(20, "media reveal damage band"), angle: pn(100, "v8.0"), los: true }, los: true },
      ],
      los: true,
      conflicts: ["The board's old table stopped the turret's view at an unsourced 30 m; the turret has no published range limit, only damage falloff at 20 and 35 m."],
    },
    {
      name: "Lockdown", slot: "X", category: "debuff", page: "Lockdown", behaviour: "drawn",
      cast: { mode: "placed", range: gf(0.5) },
      timing: { windup: ig(13), duration: gf(8, "detain") },
      zones: [circle("detain", "Detain (sphere)", gf(32.5), "area", { throughWalls: true }, "dome")],
      walls: true,
    },
  ]),
  ...agent("miks", "Miks", [
    {
      name: "M-pulse", slot: "C", category: "debuff", page: "M-pulse", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { windup: gf(1), duration: der(4, "3 pulses, one every 2 s, the first 1 s after landing: the last at 5 s") },
      zones: [circle("pulse", "Concuss enemies or heal allies (sphere)", gf(5.5), "area", {}, "dome")],
    },
    { name: "Harmonize", slot: "Q", category: "buff", page: "Harmonize", behaviour: "marker-only", cast: { mode: "ally" }, limits: [NO_GEO_LIMIT] },
    {
      name: "Waveform", slot: "E", category: "smoke", page: "Waveform", behaviour: "drawn",
      cast: { mode: "map-target", range: est(55.5) },
      timing: { windup: gf(1), duration: est(16.75) },
      zones: [circle("smoke", "Smoke", est(4.72))],
      los: true,
    },
    {
      name: "Bassquake", slot: "X", category: "debuff", page: "Bassquake", behaviour: "drawn",
      cast: { mode: "self" },
      timing: { windup: gf(1.6, "channel"), duration: gf(8, "debuff") },
      zones: [{ id: "cone", label: "Knock back, deafen, slow", role: "area", geo: { type: "cone", r: gf(40), angle: gf(60), los: false }, throughWalls: null }],
      limits: ["Whether it passes through walls is not published; drawn as the full 40 m, 60 degree cone."],
    },
  ]),
  ...agent("neon", "Neon", [
    {
      name: "Fast Lane", slot: "C", category: "wall", page: "Fast_Lane", behaviour: "drawn",
      cast: { mode: "fired" },
      timing: { windup: gf(0.4, "deploy"), duration: pn(4, "v8.11") },
      zones: [{ id: "lanes", label: "Two sight-blocking walls", role: "area", geo: { type: "lanes", front: gf(45), back: gf(1.5), gap: gf(3.5), stopsAtTerrain: true } }],
      los: true, terrain: "The missile stops at terrain, and the walls stop there too",
      conflicts: ["The replay's old table drew Fast Lane 25 m long; the wiki gives 45 m ahead plus 1.5 m behind (game files)."],
    },
    {
      name: "Relay Bolt", slot: "Q", category: "debuff", page: "Relay_Bolt", behaviour: "drawn",
      cast: { mode: "thrown", bounces: 1 },
      timing: { windup: pn(1, "v11.00"), duration: pn(2.5, "v11.08", "concuss") },
      zones: [circle("burst", "Concuss", gf(5), "area", { throughWalls: true })],
      walls: true, terrain: "Bounces once, then drops through terrain to the first floor below",
    },
    { name: "High Gear", slot: "E", category: "movement", page: "High_Gear", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
    { name: "Overdrive", slot: "X", category: "weapon", page: "Overdrive", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
  ]),
  ...agent("omen", "Omen", [
    {
      name: "Shrouded Step", slot: "C", category: "teleport", page: "Shrouded_Step", behaviour: "drawn",
      cast: { mode: "placed", range: gf(15) },
      timing: { windup: pn(0.7, "v4.04") },
      zones: [],
    },
    {
      name: "Paranoia", slot: "Q", category: "debuff", page: "Paranoia", behaviour: "drawn",
      cast: { mode: "fired", speed: pn(20, "v11.08"), maxTravel: pn(25, "v11.08") },
      timing: { duration: gf(2, "nearsight") },
      zones: [{ id: "strip", label: "Nearsight strip", role: "area", geo: { type: "rect", length: pn(25, "v11.08", "travel length"), width: der(8.6, "2 x the 4.3 m orb radius (game files)"), body: "tube" }, throughWalls: true }],
      walls: true,
    },
    {
      name: "Dark Cover", slot: "E", category: "smoke", page: "Dark_Cover", behaviour: "drawn",
      cast: { mode: "map-target", range: gf(80), speed: pn(64, "v4.04") },
      timing: { windup: gf(1, "deploy"), duration: pn(15, "v0.50") },
      zones: [circle("smoke", "Smoke", gf(4.1))],
      los: true, place: ["Any position in range; sinks to the floor below"],
    },
    { name: "From the Shadows", slot: "X", category: "teleport", page: "From_the_Shadows", behaviour: "marker-only", cast: { mode: "global" }, timing: { windup: com(4, VALOREVIEW, "channel") }, limits: ["Teleports anywhere on the map: shown as a marker at the destination."] },
  ]),
  ...agent("phoenix", "Phoenix", [
    {
      name: "Blaze", slot: "C", category: "wall", page: "Blaze", behaviour: "approximate",
      cast: { mode: "fired" },
      timing: { duration: pn(8, "v1.0") },
      zones: [{ id: "wall", label: "Fire wall: blocks sight, burns", role: "area", geo: { type: "wall", length: est(21, "1 to 21 m"), thickness: null, align: "along", anchor: "start" } }],
      los: true,
      limits: ["Steerable in game; drawn straight at its longest. Wall thickness is not published; drawn as a line."],
      conflicts: ["The replay's old table drew Blaze 18 m long; the wiki gives up to 21 m (estimated)."],
    },
    {
      name: "Curveball", slot: "E", category: "flash", page: "Curveball", behaviour: "approximate",
      cast: { mode: "fired" },
      timing: { windup: pn(0.6, "v11.00"), duration: pn(1.5, "v5.01", "max blind") },
      zones: [{ id: "flash", label: "Flash: anyone who can see it", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, limits: [FLASH_LIMIT, "Curves left or right in game; place it where it pops."],
    },
    {
      name: "Hot Hands", slot: "Q", category: "molly", page: "Hot_Hands", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal", underhand: true },
      timing: { duration: gf(4) },
      zones: [circle("fire", "Molly (heals Phoenix)", est(4.5), "area", { expand: est(0.75, "spread") })],
      conflicts: ["The replay's old table drew Hot Hands at 4 m; the wiki gives 4.5 m (estimated)."],
    },
    { name: "Run it Back", slot: "X", category: "revive", page: "Run_it_Back", behaviour: "marker-only", timing: { duration: com(10, VALOREVIEW) }, limits: [NO_GEO_LIMIT] },
  ]),
  ...agent("raze", "Raze", [
    {
      name: "Boom Bot", slot: "C", category: "damage", page: "Boom_Bot", behaviour: "approximate",
      cast: { mode: "fired" },
      timing: { duration: pn(5, "v6.03") },
      zones: [
        { id: "detect", label: "Locks on to enemies within 15 m ahead", role: "detect", geo: { type: "cone", r: gf(15), angle: null, los: true }, los: true },
        { id: "outer", label: "Blast, falls off to the edge", role: "secondary", geo: { type: "circle", r: gf(6) } },
        { id: "inner", label: "Full blast damage", role: "inner", geo: { type: "circle", r: gf(2) } },
      ],
      terrain: "Bounces off walls", missing: ["Travel speed; detection cone angle"],
    },
    {
      name: "Blast Pack", slot: "Q", category: "damage", page: "Blast_Pack", behaviour: "drawn",
      cast: { mode: "thrown" },
      timing: { duration: gf(5, "max"), activation: pn(1.5, "v7.09", "arming before it can damage") },
      zones: [circle("outer", "Satchel blast, falls off", gf(5)), circle("inner", "Full damage (50)", gf(2), "inner")],
    },
    {
      name: "Paint Shells", slot: "E", category: "damage", page: "Paint_Shells", behaviour: "drawn",
      cast: { mode: "thrown", underhand: true },
      timing: { windup: est(2.25) },
      zones: [circle("outer", "Cluster damage, falls off", pn(5.5, "v7.09", "5.25 m for each sub-munition")), circle("inner", "Full damage", gf(2.5), "inner")],
    },
    {
      name: "Showstopper", slot: "X", category: "damage", page: "Showstopper", behaviour: "drawn",
      cast: { mode: "fired" },
      zones: [circle("outer", "Rocket blast, falls off", gf(7)), circle("inner", "Full damage (150)", gf(4), "inner")],
    },
  ]),
  ...agent("reyna", "Reyna", [
    {
      name: "Leer", slot: "C", category: "flash", page: "Leer", behaviour: "approximate",
      cast: { mode: "fixed-forward", fixed: gf(10, "shorter if cast into terrain") },
      timing: { windup: pn(0.4, "v5.07", "on arrival"), duration: der(1.6, "eye duration minus arrival windup (wiki)") },
      zones: [{ id: "nearsight", label: "Nearsight: anyone who can see the eye", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, walls: true, limits: [FLASH_LIMIT],
    },
    { name: "Devour", slot: "Q", category: "heal", page: "Devour", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
    { name: "Dismiss", slot: "E", category: "movement", page: "Dismiss", behaviour: "marker-only", timing: { duration: pn(1.5, "v8.11") }, limits: [NO_GEO_LIMIT] },
    { name: "Empress", slot: "X", category: "buff", page: "Empress", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
  ]),
  ...agent("sage", "Sage", [
    {
      name: "Barrier Orb", slot: "C", category: "wall", page: "Barrier_Orb", behaviour: "drawn",
      cast: { mode: "placed", range: pn(15, "v11.04"), surface: "horizontal" },
      timing: { windup: pn(2, "v11.08", "fortify"), duration: gf(40, "deploy included"), total: true },
      zones: [{ id: "wall", label: "Solid wall, 4 segments", role: "area", geo: { type: "wall", length: gf(10.4, "4 x 2.6 m"), thickness: gf(1.5), height: { v: 2, s: "unverified", note: "not published; set by eye" }, align: "across", anchor: "center", segments: 4 } }],
      los: true, place: ["A segment only forms where it touches horizontal ground"],
      limits: ["Turn it with the facing control; in game it rotates freely before placing."],
      conflicts: ["The replay's old table used 10 m; the wiki gives 4 x 2.6 = 10.4 m x 1.5 m (game files)."],
    },
    {
      name: "Slow Orb", slot: "Q", category: "debuff", page: "Slow_Orb", behaviour: "approximate",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { duration: pn(7, "v0.50") },
      zones: [circle("slow", "Slow field", com(6.3, VALOPLANT, "ValoPlant draws 6.32 m; the wiki publishes no radius (only 'size reduced 30%' in v1.07)"))],
      missing: ["Radius is not published by Riot or the wiki; the drawn 6.3 m is ValoPlant's. The old board drew a guessed 5 m."],
    },
    { name: "Healing Orb", slot: "E", category: "heal", page: "Healing_Orb", behaviour: "marker-only", cast: { mode: "ally" }, timing: { duration: pn(5, "v9.10") }, limits: [NO_GEO_LIMIT] },
    { name: "Resurrection", slot: "X", category: "revive", page: "Resurrection", behaviour: "drawn", cast: { mode: "corpse", range: pn(12, "v11.04") }, timing: { windup: gf(2) }, zones: [] },
  ]),
  ...agent("skye", "Skye", [
    {
      name: "Regrowth", slot: "C", category: "heal", page: "Regrowth", behaviour: "approximate",
      cast: { mode: "self" },
      zones: [{ id: "heal", label: "Heals allies in line of sight", role: "area", geo: { type: "sight", r: gf(18) }, los: true }],
      los: true,
    },
    {
      name: "Trailblazer", slot: "Q", category: "recon", page: "Trailblazer", behaviour: "approximate",
      cast: { mode: "fired" },
      timing: { duration: gf(6) },
      zones: [
        { id: "vision", label: "Tiger's vision", role: "vision", geo: { type: "sight", r: pn(22.5, "v3.0") }, los: true },
        { id: "leap", label: "Leap blast: concuss, 30 damage", role: "area", geo: { type: "circle", r: gf(3.5) } },
      ],
    },
    {
      name: "Guiding Light", slot: "E", category: "flash", page: "Guiding_Light", behaviour: "approximate",
      cast: { mode: "fired", speed: gf(18), maxTravel: der(36, "18 m/s x 2 s duration") },
      timing: { windup: pn(0.3, "v3.06", "activation"), duration: pn(2.25, "v5.07", "max blind") },
      zones: [{ id: "flash", label: "Flash: anyone who can see it", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, limits: [FLASH_LIMIT, "Steerable in game; place it where it pops."],
    },
    { name: "Seekers", slot: "X", category: "debuff", page: "Seekers", behaviour: "marker-only", cast: { mode: "global" }, timing: { duration: gf(15, "max lifespan") }, limits: ["Seek the three closest enemies anywhere on the map."] },
  ]),
  ...agent("sova", "Sova", [
    {
      name: "Owl Drone", slot: "C", category: "recon", page: "Owl_Drone", behaviour: "approximate",
      cast: { mode: "fired" },
      timing: { duration: pn(7, "v4.08") },
      zones: [{ id: "view", label: "What the drone can see", role: "vision", geo: { type: "cone", r: null, angle: null, los: true }, los: true }],
      los: true, missing: ["Drone field of view and speed"],
      conflicts: ["The board's old table used an unsourced 25 m, 100 degree view."],
    },
    {
      name: "Shock Bolt", slot: "Q", category: "damage", page: "Shock_Bolt", behaviour: "drawn",
      cast: { mode: "fired", bounces: 2 },
      timing: { windup: gf(0.4) },
      zones: [circle("outer", "Shock, falls off to 1 at the edge", gf(4)), circle("inner", "Full damage (75)", gf(1.5), "inner")],
    },
    {
      name: "Recon Bolt", slot: "E", category: "recon", page: "Recon_Bolt", behaviour: "approximate",
      cast: { mode: "fired", bounces: 2 },
      timing: { windup: est(0.667), duration: der(3.2, "2 pulses (v7.04), 1 every 1.6 s (game files)") },
      zones: [{ id: "scan", label: "Reveals enemies in range and line of sight", role: "area", geo: { type: "sight", r: gf(30) }, los: true }],
      los: true,
    },
    {
      name: "Hunter's Fury", slot: "X", category: "damage", page: "Hunter%27s_Fury", behaviour: "drawn",
      cast: { mode: "fired" },
      timing: { duration: gf(6, "cast window") },
      zones: [{ id: "beam", label: "Three wall-piercing blasts (80 each)", role: "area", geo: { type: "rect", length: gf(66), width: der(3.52, "2 x the 1.76 m cylinder radius"), body: "tube" }, throughWalls: true }],
      walls: true,
    },
  ]),
  ...agent("tejo", "Tejo", [
    {
      name: "Stealth Drone", slot: "C", category: "recon", page: "Stealth_Drone", behaviour: "approximate",
      cast: { mode: "fired", range: est(6, "deploy length") },
      timing: { duration: gf(6), windup: gf(0.4) },
      zones: [
        { id: "vision", label: "Drone vision", role: "vision", geo: { type: "sight", r: gf(18) }, los: true },
        { id: "pulse", label: "Detonation pulse: suppress, reveal", role: "area", geo: { type: "circle", r: pn(16, "v12.00") } },
      ],
    },
    {
      name: "Special Delivery", slot: "Q", category: "debuff", page: "Special_Delivery", behaviour: "drawn",
      cast: { mode: "thrown", bounces: 1 },
      timing: { windup: gf(0.9), duration: pn(2.5, "v12.00", "concuss") },
      terrain: "Sticks where it lands; bounces once with alt fire",
      zones: [circle("outer", "Concuss, falls off", gf(5.25), "area", { throughWalls: true }), circle("inner", "Full damage", gf(1.25), "inner")],
      walls: true,
    },
    {
      name: "Guided Salvo", slot: "E", category: "damage", page: "Guided_Salvo", behaviour: "drawn",
      cast: { mode: "map-target", range: pn(45, "v10.09") },
      timing: { windup: gf(1.25) },
      zones: [circle("outer", "Missile blast (50 per tick)", gf(4.5)), circle("inner", "Inner blast (65 per tick)", gf(2.5), "inner")],
      limits: ["Two missiles in game; place one item per missile."],
    },
    {
      name: "Armageddon", slot: "X", category: "damage", page: "Armageddon", behaviour: "drawn",
      cast: { mode: "map-target", range: gf(52.5, "the strike can be directed beyond it") },
      timing: { windup: der(3.08, "0.33 s (game files) + 2.75 s (estimated)") },
      zones: [{ id: "strip", label: "Strike path, 16 segments", role: "area", geo: { type: "rect", length: gf(32), width: gf(12) } }],
    },
  ]),
  ...agent("veto", "Veto", [
    {
      name: "Crosscut", slot: "C", category: "teleport", page: "Crosscut", behaviour: "drawn",
      cast: { mode: "placed", range: est(20), surface: "horizontal" },
      timing: { windup: pn(0.75, "v13.00", "deploy"), persists: true },
      zones: [circle("vortex", "Teleport back to the vortex from within", pn(30, "v13.00"), "leash")],
      limits: ["Teleport takes 1 s windup plus 0.8 s arrival (game files)."],
    },
    {
      name: "Chokehold", slot: "Q", category: "trap", page: "Chokehold", behaviour: "approximate",
      cast: { mode: "thrown", surface: "horizontal", underhand: true },
      timing: { activation: gf(1.5, "deploy"), duration: gf(4.5, "zone"), persists: true },
      zones: [{ id: "tether", label: "Tethers enemies in range and in line of sight", role: "area", geo: { type: "sight", r: gf(6.58) }, los: true }],
      los: true,
    },
    {
      name: "Interceptor", slot: "E", category: "recon", page: "Interceptor", behaviour: "approximate",
      cast: { mode: "fixed-forward", fixed: gf(7, "shorter if cast into terrain") },
      timing: { windup: gf(0.5), duration: gf(9) },
      zones: [{ id: "zap", label: "Destroys enemy utility in line of sight", role: "area", geo: { type: "sight", r: gf(18) }, los: true }],
      los: true,
    },
    { name: "Evolution", slot: "X", category: "buff", page: "Evolution", behaviour: "marker-only", limits: [NO_GEO_LIMIT] },
  ]),
  ...agent("viper", "Viper", [
    {
      name: "Snake Bite", slot: "C", category: "molly", page: "Snake_Bite", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { duration: pn(6.5, "v8.08") },
      zones: [circle("acid", "Acid: damage and vulnerable", pn(4.5, "v0.50"))],
    },
    {
      name: "Poison Cloud", slot: "Q", category: "smoke", page: "Poison_Cloud", behaviour: "drawn",
      cast: { mode: "thrown", underhand: true },
      timing: { windup: est(0.75), duration: null },
      zones: [circle("smoke", "Toxic smoke (on while she has fuel)", pn(4.5, "v0.50", "same size as Snake Bite"), "area", { expand: est(1, "time to fully form") })],
      los: true,
      limits: ["Lasts as long as Viper keeps it on; the replay can't see toggles."],
    },
    {
      name: "Toxic Screen", slot: "E", category: "wall", page: "Toxic_Screen", behaviour: "drawn",
      cast: { mode: "fired" },
      timing: { windup: gf(0.5), duration: null },
      zones: [{ id: "wall", label: "Toxic wall (emitters every 2 m)", role: "area", geo: { type: "wall", length: est(60), thickness: null, height: est(4), align: "along", anchor: "start" }, throughWalls: true }],
      walls: true, los: true,
      conflicts: ["The replay's old table drew Toxic Screen 50 m long; the wiki gives 60 m (estimated)."],
    },
    {
      name: "Viper's Pit", slot: "X", category: "smoke", page: "Viper%27s_Pit", behaviour: "approximate",
      cast: { mode: "placed", range: gf(7.25, "for the cloud's centre") },
      timing: { windup: gf(1, "channel"), duration: null },
      zones: [
        circle("cloud", "Toxic cloud", est(9, "maximum radius"), "area", { expand: gf(5, "expansion") }),
        circle("vision", "Viper's vision inside", gf(8.1), "vision"),
      ],
      los: true,
      limits: ["Spreads around map geometry in game; drawn as its maximum circle."],
    },
  ]),
  ...agent("vyse", "Vyse", [
    {
      name: "Razorvine", slot: "C", category: "trap", page: "Razorvine", behaviour: "drawn",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { windup: gf(0.2), duration: pn(6, "v10.06"), persists: true },
      zones: [circle("vines", "Slow and damage field", gf(6.25), "area", { throughWalls: true }), circle("trigger", "Enemies closer than this can see it", gf(3.5), "detect")],
    },
    {
      name: "Shear", slot: "Q", category: "wall", page: "Shear", behaviour: "drawn",
      cast: { mode: "placed", range: gf(15), surface: "vertical" },
      timing: { activation: gf(2, "deploy"), duration: pn(6, "v10.06"), persists: true },
      zones: [
        { id: "wall", label: "Wall that rises when an enemy passes", role: "area", geo: { type: "wall", length: gf(12, "1 to 12 m"), thickness: est(1), height: est(2.5), align: "along", anchor: "start", stopsAtTerrain: true } },
        circle("trigger", "Enemies closer than this can see it", gf(3.5), "detect"),
      ],
      mount: { faces: "out", height: "ground" },
      place: ["A wall perpendicular to the ground"],
    },
    {
      name: "Arc Rose", slot: "E", category: "flash", page: "Arc_Rose", behaviour: "approximate",
      cast: { mode: "placed", range: gf(20), surface: "any", maxHeight: gf(4.5) },
      timing: { windup: gf(0.5), duration: pn(2, "v11.08", "max blind"), persists: true },
      zones: [{ id: "flash", label: "Flash: anyone who can see it", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, walls: true, limits: [FLASH_LIMIT, "Can be placed through a wall up to 10 m thick."],
    },
    {
      name: "Steel Garden", slot: "X", category: "debuff", page: "Steel_Garden", behaviour: "drawn",
      cast: { mode: "self" },
      timing: { windup: pn(4.4, "v11.08"), duration: gf(8, "jam") },
      zones: [circle("jam", "Jams primary weapons", pn(28, "v12.00", "26 m >>> 28 m"), "area", { throughWalls: true })],
      walls: true,
    },
  ]),
  ...agent("waylay", "Waylay", [
    {
      name: "Saturate", slot: "C", category: "debuff", page: "Saturate", behaviour: "approximate",
      cast: { mode: "thrown", surface: "horizontal" },
      timing: { windup: pn(0.6, "v11.00"), duration: pn(3, "v11.08", "hinder") },
      zones: [{ id: "hinder", label: "Hinders anyone in range and line of sight", role: "area", geo: { type: "sight", r: pn(6, "v11.00") }, los: true }],
      los: true,
    },
    {
      name: "Lightspeed", slot: "Q", category: "movement", page: "Lightspeed", behaviour: "drawn",
      cast: { mode: "self" },
      timing: { duration: gf(0.45, "per dash") },
      zones: [{ id: "dash", label: "First dash (a second one can follow)", role: "travel", geo: { type: "path", length: est(9) } }],
    },
    { name: "Refract", slot: "E", category: "teleport", page: "Refract", behaviour: "marker-only", timing: { duration: gf(8, "empowered") }, limits: ["Returns Waylay to where she cast it: shown as a marker."] },
    {
      name: "Convergent Paths", slot: "X", category: "debuff", page: "Convergent_Paths", behaviour: "drawn",
      cast: { mode: "fixed-forward" },
      timing: { windup: pn(1, "v11.08"), duration: pn(6, "v11.08", "hinder") },
      zones: [{ id: "beam", label: "Hinder beam", role: "area", geo: { type: "rect", length: gf(36), width: pn(13.5, "v11.08", "18 m >>> 13.5 m"), start: gf(3) }, throughWalls: true }],
      walls: true,
    },
  ]),
  ...agent("yoru", "Yoru", [
    {
      name: "Fakeout", slot: "C", category: "flash", page: "Fakeout", behaviour: "marker-only",
      cast: { mode: "fired" },
      timing: { duration: gf(10, "echo lifetime") },
      zones: [],
      missing: ["Echo speed; size of the flash cone"],
    },
    {
      name: "Blindside", slot: "Q", category: "flash", page: "Blindside", behaviour: "approximate",
      cast: { mode: "thrown" },
      timing: { windup: pn(0.6, "v2.06"), duration: pn(1.5, "v11.08", "max blind") },
      zones: [{ id: "flash", label: "Flash: anyone who can see it", role: "area", geo: { type: "sight", r: null }, los: true }],
      los: true, limits: [FLASH_LIMIT, "Bounces once off a wall before popping; place it where it pops."],
    },
    {
      name: "Gatecrash", slot: "E", category: "teleport", page: "Gatecrash", behaviour: "marker-only",
      cast: { mode: "fired", rangeNote: "Alt fire places a stationary tether up to 3 m away (game files)" },
      timing: { duration: pn(20, "v13.01", "tether"), windup: gf(0.5, "teleport windup; 0.7 s arrival") },
      missing: ["Tether travel speed and distance"],
    },
    { name: "Dimensional Drift", slot: "X", category: "movement", page: "Dimensional_Drift", behaviour: "marker-only", timing: { windup: gf(0.4), duration: pn(10, "v10.08") }, limits: [NO_GEO_LIMIT] },
  ]),
];

const BY_KEY = new Map<string, AbilitySpec>();
for (const a of ABILITIES) {
  BY_KEY.set(a.abilityId, a);
  for (const al of a.aliases ?? []) BY_KEY.set(abilityKey(al), a);
}

/** An ability by its display name, valorant-api name or match-feed name; null if unknown. */
export function abilitySpec(name: string | null | undefined): AbilitySpec | null {
  return (name && BY_KEY.get(abilityKey(name))) || null;
}

export const AGENT_IDS = [...new Set(ABILITIES.map((a) => a.agentId))];

export const val = (f: Figure | null | undefined): number | null => (f ? f.v : null);

/** The area that matters most: the first zone with role "area", else the first zone. */
export function mainZone(a: AbilitySpec): Zone | null {
  return a.zones.find((z) => z.role === "area") ?? a.zones[0] ?? null;
}

/** Radius in meters of a circular, sight or cone zone; null when unknown or not round. */
export function zoneRadius(z: Zone | null): Figure | null {
  if (!z) return null;
  const g = z.geo;
  return g.type === "circle" || g.type === "sight" || g.type === "cone" ? g.r : null;
}

/** Lifetime on the map in seconds for the replay: devices stay, otherwise windup + duration. */
export function lifetime(a: AbilitySpec | null): { seconds: number; persists: boolean; known: boolean } {
  if (!a) return { seconds: 2, persists: false, known: false };
  if (a.timing.persists) return { seconds: 120, persists: true, known: true };
  const d = a.timing.duration?.v;
  const w = a.timing.total ? 0 : (a.timing.windup?.v ?? 0) + (a.timing.activation?.v ?? 0);
  return d != null ? { seconds: w + d, persists: false, known: true } : { seconds: 15, persists: false, known: false };
}

/** Every figure of an ability, labelled, for reports and the debug panel. */
export function figures(a: AbilitySpec): { what: string; f: Figure | null }[] {
  const out: { what: string; f: Figure | null }[] = [];
  const push = (what: string, f: Figure | null | undefined) => {
    if (f !== undefined) out.push({ what, f });
  };
  push("cast range", a.cast.range);
  push("fixed distance", a.cast.fixed);
  push("min range", a.cast.minRange);
  push("speed", a.cast.speed);
  push("max travel", a.cast.maxTravel);
  push("max height", a.cast.maxHeight);
  push("leash", a.cast.leash);
  push("windup", a.timing.windup);
  push("activation", a.timing.activation);
  push("duration", a.timing.duration);
  for (const z of a.zones) {
    const g = z.geo;
    const p = `${z.id}`;
    if (g.type === "circle" || g.type === "sight") push(`${p} radius`, g.r);
    if (g.type === "cone") {
      push(`${p} radius`, g.r);
      push(`${p} angle`, g.angle);
    }
    if (g.type === "rect") {
      push(`${p} length`, g.length);
      push(`${p} width`, g.width);
      push(`${p} start`, g.start);
    }
    if (g.type === "wall") {
      push(`${p} length`, g.length);
      push(`${p} thickness`, g.thickness);
      push(`${p} height`, g.height);
    }
    if (g.type === "lanes") {
      push(`${p} length ahead`, g.front);
      push(`${p} length behind`, g.back);
      push(`${p} gap`, g.gap);
    }
    if (g.type === "cross") push(`${p} span`, g.span);
    if (g.type === "path") {
      push(`${p} length`, g.length);
      push(`${p} start`, g.start);
    }
    push(`${p} expansion`, z.expand);
  }
  return out;
}

/** Overall verification of an ability's geometry: the weakest of its main zone's figures. */
export function geometryTier(a: AbilitySpec): Tier {
  const order: Tier[] = ["verified", "community-tested", "derived", "unverified", "unknown"];
  const z = mainZone(a);
  if (!z) return "unknown";
  const fs = figures({ ...a, cast: { mode: a.cast.mode }, timing: {}, zones: [z] }).filter((x) => !x.what.endsWith("start") && !x.what.endsWith("expansion") && !x.what.endsWith("height"));
  if (z.geo.type === "global" || z.geo.type === "mapLine") return "verified";
  if (!fs.length) return "unknown";
  return fs.map((x) => tierOf(x.f)).reduce((w, t) => (order.indexOf(t) > order.indexOf(w) ? t : w), "verified" as Tier);
}

export const wikiUrl = (a: AbilitySpec) => (a.page.startsWith("http") ? a.page : WIKI + a.page);

/**
 * The flat record the task brief asks for (radiusMeters, castRangeMeters, ...), for export and
 * reports. Null means unknown; nothing is filled with zero.
 */
export function flatRecord(a: AbilitySpec) {
  const z = mainZone(a);
  const g = z?.geo;
  const r = zoneRadius(z);
  const detect = a.zones.find((x) => x.role === "detect");
  return {
    agentId: a.agentId,
    abilityId: a.abilityId,
    abilityName: a.name,
    abilitySlot: a.slot,
    category: a.category,
    geometry: g?.type ?? null,
    radiusMeters: val(r),
    diameterMeters: r ? r.v * 2 : null,
    widthMeters: g?.type === "rect" ? val(g.width) : g?.type === "wall" ? val(g.thickness) : null,
    lengthMeters: g?.type === "rect" || g?.type === "wall" || g?.type === "path" ? val(g.length) : g?.type === "lanes" ? g.front.v + g.back.v : null,
    heightMeters: g?.type === "wall" ? val(g.height) : null,
    castRangeMeters: val(a.cast.range),
    placementRangeMeters: val(a.cast.fixed ?? a.cast.range),
    detectionRadiusMeters: detect ? val(zoneRadius(detect)) : null,
    activationRadiusMeters: null as number | null,
    angleDegrees: g?.type === "cone" ? val(g.angle) : null,
    durationSeconds: val(a.timing.duration),
    activationDelaySeconds: val(a.timing.activation ?? a.timing.windup),
    projectileSpeedMetersPerSecond: val(a.cast.speed),
    requiresLineOfSight: a.requiresLineOfSight,
    penetratesWalls: a.penetratesWalls,
    terrainCollision: a.terrainCollision,
    placementRestrictions: a.placementRestrictions,
    abilityPhases: a.zones.map((x) => x.id),
    source: wikiUrl(a),
    patchVersion: DATA_PATCH,
    confidence: geometryTier(a),
    verificationStatus: a.pageUnread ? "source page not read this pass" : "read on " + DATA_READ_ON,
  };
}
