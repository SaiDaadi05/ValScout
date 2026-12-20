/**
 * How an ability looks on the map while it is active. The match feed gives where and when an
 * ability was cast and the aim direction, but not how long it lasted, so durations and sizes here
 * are approximate game values (in seconds and game units). The UI labels them "approximate".
 */
export type FxKind = "smoke" | "wall" | "area" | "device" | "pulse";

export interface Fx {
  kind: FxKind;
  /** seconds it stays up; devices stay until the round ends or the owner dies */
  dur: number;
  /** smoke / area radius, or wall length, in game units (100 units = 1 m) */
  size: number;
}

const T: Record<string, Fx> = {
  // smokes
  darkcover: { kind: "smoke", dur: 15, size: 410 },
  skysmoke: { kind: "smoke", dur: 19, size: 460 },
  nebula: { kind: "smoke", dur: 14, size: 475 },
  poisoncloud: { kind: "smoke", dur: 18, size: 450 },
  cove: { kind: "smoke", dur: 12, size: 450 },
  ruse: { kind: "smoke", dur: 14, size: 410 },
  cloudburst: { kind: "smoke", dur: 2.5, size: 330 },
  cybercage: { kind: "smoke", dur: 7, size: 330 },
  // walls (drawn along the aim direction)
  toxicscreen: { kind: "wall", dur: 15, size: 5000 },
  hightide: { kind: "wall", dur: 15, size: 4000 },
  barrierorb: { kind: "wall", dur: 30, size: 1000 },
  blaze: { kind: "wall", dur: 8, size: 1800 },
  fastlane: { kind: "wall", dur: 6, size: 2500 },
  barriermesh: { kind: "wall", dur: 30, size: 1000 },
  shear: { kind: "wall", dur: 6, size: 1200 },
  cosmicdivide: { kind: "wall", dur: 21, size: 9000 },
  // damage or slow areas
  snakebite: { kind: "area", dur: 6.5, size: 450 },
  incendiary: { kind: "area", dur: 8, size: 450 },
  hothands: { kind: "area", dur: 4, size: 400 },
  nanoswarm: { kind: "area", dur: 4, size: 350 },
  moshpit: { kind: "area", dur: 4, size: 500 },
  sloworb: { kind: "area", dur: 7, size: 500 },
  gravitywell: { kind: "area", dur: 3, size: 450 },
  aftershock: { kind: "area", dur: 2, size: 300 },
  fragment: { kind: "area", dur: 3, size: 450 },
  paintshells: { kind: "area", dur: 2, size: 500 },
  nightfall: { kind: "area", dur: 3, size: 1500 },
  viperspit: { kind: "smoke", dur: 30, size: 1500 },
  steelgarden: { kind: "area", dur: 6, size: 1500 },
  lockdown: { kind: "area", dur: 13, size: 3250 },
  orbitalstrike: { kind: "area", dur: 3, size: 900 },
  // devices that stay until destroyed or the round ends
  turret: { kind: "device", dur: 120, size: 0 },
  alarmbot: { kind: "device", dur: 120, size: 0 },
  trapwire: { kind: "device", dur: 120, size: 0 },
  spycam: { kind: "device", dur: 120, size: 0 },
  sonicsensor: { kind: "device", dur: 120, size: 0 },
  trademark: { kind: "device", dur: 120, size: 0 },
  rendezvous: { kind: "device", dur: 120, size: 0 },
  razorvine: { kind: "device", dur: 120, size: 0 },
  arcrose: { kind: "device", dur: 120, size: 0 },
  zeropoint: { kind: "device", dur: 120, size: 0 },
  stimbeacon: { kind: "area", dur: 12, size: 600 },
  regrowth: { kind: "pulse", dur: 3, size: 0 },
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Effect of an ability, or a short pulse for anything without a lasting effect (flashes, reveals, dashes). */
export function fxOf(name: string | null | undefined): Fx {
  return (name && T[norm(name)]) || { kind: "pulse", dur: 2, size: 0 };
}

export const FX_LABEL: Record<FxKind, string> = {
  smoke: "Smoke",
  wall: "Wall",
  area: "Damage or slow area",
  device: "Trap or device",
  pulse: "Flash, reveal or dash",
};
