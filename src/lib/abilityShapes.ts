/**
 * What an ability covers when placed on the tactics board. Sizes are approximate game values in game
 * units (100 = 1 m), checked against the VALORANT wiki (wiki.playvalorant.com) for patch 13.x;
 * a few the wiki leaves unmeasured are estimates, and their labels say so.
 * Flashes and Leer have no range limit in the game: they hit anyone who can see them, so they are
 * drawn out to the same 60 m as an agent's view.
 *   circle: smokes, mollies, slows (radius)
 *   wall:   a line from the placed point along the facing (length, thickness)
 *   line:   a strip along the facing (length, width), e.g. Fault Line, Paranoia
 *   cone:   a view cone clipped by walls (radius, field of view), e.g. cameras, turrets
 *   sight:  everything in line of sight within a radius, e.g. flashes and reveals
 */
export type ShapeKind = "circle" | "wall" | "line" | "cone" | "sight" | "dot";

export interface Shape {
  kind: ShapeKind;
  size: number;
  width?: number;
  fov?: number;
  label: string;
}

const S = (kind: ShapeKind, size: number, label: string, extra: Partial<Shape> = {}): Shape => ({ kind, size, label, ...extra });

/** Flashes have no range limit; draw them as far as an agent can see on the board. */
const FLASH = 6000;

const T: Record<string, Shape> = {
  // smokes
  darkcover: S("circle", 410, "Smoke"),
  skysmoke: S("circle", 415, "Smoke"),
  nebula: S("circle", 475, "Smoke"),
  poisoncloud: S("circle", 450, "Toxic smoke"),
  cove: S("circle", 450, "Smoke, blocks bullets"),
  ruse: S("circle", 400, "Smoke"),
  cloudburst: S("circle", 335, "Short smoke"),
  cybercage: S("circle", 372, "Smoke cage"),
  viperspit: S("circle", 900, "Toxic cloud"),
  // walls
  toxicscreen: S("wall", 6000, "Toxic wall", { width: 120 }),
  hightide: S("wall", 6000, "Water wall", { width: 120 }),
  barrierorb: S("wall", 1040, "Solid wall", { width: 150 }),
  blaze: S("wall", 2100, "Fire wall", { width: 120 }),
  fastlane: S("wall", 4650, "Two side walls", { width: 350 }),
  barriermesh: S("wall", 1000, "Barrier", { width: 120 }),
  cosmicdivide: S("wall", 9000, "Map-wide wall", { width: 150 }),
  shear: S("wall", 1200, "Wall that rises", { width: 120 }),
  trapwire: S("wall", 1500, "Tripwire", { width: 40 }),
  // damage or slow areas
  snakebite: S("circle", 450, "Molly"),
  incendiary: S("circle", 450, "Molly"),
  hothands: S("circle", 450, "Molly"),
  nanoswarm: S("circle", 450, "Hidden molly"),
  moshpit: S("circle", 620, "Molly (full damage inside 5.5 m)"),
  sloworb: S("circle", 500, "Slow field (size estimated)"),
  gravitywell: S("circle", 475, "Pull, then vulnerable"),
  aftershock: S("circle", 300, "Damage through wall"),
  fragment: S("circle", 450, "Molly"),
  paintshells: S("circle", 550, "Cluster damage"),
  blastpack: S("circle", 500, "Satchel"),
  stimbeacon: S("circle", 600, "Fire-rate buff"),
  orbitalstrike: S("circle", 900, "Strike"),
  lockdown: S("circle", 3250, "Detain area"),
  steelgarden: S("circle", 2800, "Jams weapons"),
  seize: S("circle", 658, "Tether"),
  sonicsensor: S("circle", 500, "Concusses on noise"),
  alarmbot: S("circle", 550, "Alarm"),
  zeropoint: S("sight", 1500, "Suppress"),
  razorvine: S("circle", 625, "Slow damage field"),
  showstopper: S("circle", 700, "Rocket blast (full damage inside 4 m)"),
  specialdelivery: S("circle", 525, "Concuss"),
  gravnet: S("circle", 650, "Forces crouch"),
  meddle: S("circle", 400, "Decay"),
  saturate: S("circle", 600, "Hinder"),
  stealthdrone: S("sight", 1600, "Reveal pulse"),
  novapulse: S("circle", 475, "Concuss"),
  thrash: S("circle", 500, "Detain"),
  stormsurge: S("circle", 600, "Nearsight and slow"),
  chokehold: S("circle", 658, "Tether trap"),
  interceptor: S("sight", 1800, "Destroys enemy utility"),
  waveform: S("circle", 472, "Smoke"),
  mpulse: S("circle", 525, "Concuss or heal"),
  shockbolt: S("circle", 400, "Shock damage"),
  trademark: S("circle", 600, "Slow field trap"),
  // strips
  convergentpaths: S("line", 3600, "Hinder strip", { width: 1350 }),
  killcontract: S("line", 3600, "Duel column", { width: 1500 }),
  annihilation: S("line", 4000, "Cocoon pulse", { width: 600 }),
  armageddon: S("line", 3200, "Strike strip", { width: 1200 }),
  undercut: S("line", 3490, "Bolt: vulnerable and suppress", { width: 600 }),
  faultline: S("line", 5600, "Concuss strip (8 to 56 m, by charge)", { width: 800 }),
  paranoia: S("line", 2500, "Nearsight strip", { width: 860 }),
  prowler: S("line", 2500, "Seeks and nearsights", { width: 300 }),
  nightfall: S("line", 4000, "Wave: deafen and decay", { width: 2000 }),
  rollingthunder: S("line", 3200, "Wave: concuss", { width: 1800 }),
  huntersfury: S("line", 6600, "Three blasts through walls", { width: 352 }),
  guidedsalvo: S("circle", 450, "Missiles"),
  reckoning: S("line", 3400, "Water wave: concuss (size estimated)", { width: 2100 }),
  // cameras and turrets: what they can see
  bassquake: S("cone", 4000, "Knockback, deafen, slow (40 m, 60 degrees)", { fov: 60 }),
  spycam: S("cone", 3000, "Camera view", { fov: 100 }),
  turret: S("cone", 3000, "Turret view", { fov: 100 }),
  owldrone: S("cone", 2500, "Drone view", { fov: 100 }),
  // flashes and reveals: everything in line of sight
  curveball: S("sight", FLASH, "Flash: anyone who can see it"),
  flashpoint: S("sight", FLASH, "Flash: anyone who can see it"),
  guidinglight: S("sight", FLASH, "Flash: anyone who can see it"),
  flashdrive: S("sight", FLASH, "Flash: anyone who can see it"),
  blindside: S("sight", FLASH, "Flash: anyone who can see it"),
  leer: S("sight", FLASH, "Nearsight eye: anyone who can see it"),
  arcrose: S("sight", FLASH, "Flash: anyone who can see it"),
  dizzy: S("sight", FLASH, "Blind: anyone who can see it"),
  flashbulb: S("sight", FLASH, "Flash: anyone who can see it"),
  reconbolt: S("sight", 3000, "Reveal"),
  haunt: S("sight", 3000, "Reveal"),
  sonar: S("sight", 3000, "Reveal"),
  neuraltheft: S("sight", 0, "Reveal all"),
  wingman: S("dot", 0, "Plant or defuse"),
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function shapeOf(name: string | null | undefined): Shape {
  return (name && T[norm(name)]) || S("dot", 0, "");
}

/** Agent field of view in degrees. */
export const AGENT_FOV = 103;
