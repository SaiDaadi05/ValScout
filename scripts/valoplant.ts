/**
 * Compares this app's ability sizes and map scales with the sizes measured on ValoPlant
 * (tests/valoplant_reference.json). Used by tests/valoplant.test.ts and by
 * scripts/valoplant-report.ts, which writes docs/valoplant-comparison.md.
 */
import { readFileSync } from "node:fs";
import { abilitySpec, mainZone, tierOf, type AbilitySpec, type Figure, type Tier } from "../src/lib/abilityData.ts";

export type Field = "radius" | "length" | "width" | "detection" | "leash" | "span" | "gap" | "front";

export interface RefEntry {
  agent: string;
  ability: string;
  measure: string;
  valoplant: number;
  method: "screen" | "table-formula";
  field: Field;
  oursBefore: number | null;
  note?: string;
}

export interface RefMap {
  map: string;
  valoplantFactor: number;
  officialXMultiplier: number;
  alignedScale?: number;
  valoplantPxPerMeter?: number;
}

export interface Reference {
  measuredOn: string;
  map: string;
  pxPerMeter: number;
  boardHeightPx: number;
  entries: RefEntry[];
  maps: RefMap[];
}

export const loadReference = (url = new URL("../tests/valoplant_reference.json", import.meta.url)): Reference => JSON.parse(readFileSync(url, "utf8"));

/** Our current figure for the measurement ValoPlant's drawing shows. */
export function ourFigure(a: AbilitySpec, field: Field): Figure | null {
  const g = mainZone(a)?.geo;
  switch (field) {
    case "leash":
      return a.cast.leash ?? null;
    case "span":
      return g?.type === "cross" ? g.span : null;
    case "gap":
      return g?.type === "lanes" ? g.gap : null;
    case "front":
      return g?.type === "lanes" ? g.front : null;
    case "detection": {
      const z = a.zones.find((x) => x.role === "detect");
      return z && (z.geo.type === "circle" || z.geo.type === "sight") ? z.geo.r : null;
    }
    case "radius":
      if (g && (g.type === "circle" || g.type === "sight" || g.type === "cone")) return g.r;
      return null;
    case "length":
      if (g && (g.type === "rect" || g.type === "wall" || g.type === "path")) return g.length;
      return null;
    case "width":
      if (g?.type === "rect") return g.width;
      if (g?.type === "wall") return g.thickness;
      return null;
  }
}

export type Verdict = "matches" | "kept: ours verified" | "kept: ours better sourced" | "adopted ValoPlant" | "ValoPlant only";

export interface Row {
  e: RefEntry;
  spec: AbilitySpec;
  now: Figure | null;
  tier: Tier;
  diff: number | null;
  pct: number | null;
  beforeDiff: number | null;
  beforePct: number | null;
  verdict: Verdict;
}

/** Within this, ValoPlant and the app agree: ValoPlant's own scale is only good to about 2% (3.5% on Corrode) and a screen pixel is 0.2 m. */
export const AGREE_PCT = 5;
export const AGREE_ABS_M = 0.3;

export const agrees = (a: number, b: number) => Math.abs(a - b) <= Math.max(AGREE_ABS_M, (AGREE_PCT / 100) * b);

const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

export function compare(ref: Reference = loadReference()): Row[] {
  return ref.entries.map((e) => {
    const spec = abilitySpec(e.ability);
    if (!spec || spec.agentId !== e.agent) throw new Error(`no ability ${e.agent}/${e.ability}`);
    const now = ourFigure(spec, e.field);
    const tier = tierOf(now);
    const diff = now ? round(now.v - e.valoplant) : null;
    const pct = now ? round(((now.v - e.valoplant) / e.valoplant) * 100, 1) : null;
    const beforeDiff = e.oursBefore === null ? null : round(e.oursBefore - e.valoplant);
    const beforePct = e.oursBefore === null ? null : round(((e.oursBefore - e.valoplant) / e.valoplant) * 100, 1);
    let verdict: Verdict;
    if (!now) verdict = "ValoPlant only";
    else if (now.ref?.startsWith("ValoPlant")) verdict = "adopted ValoPlant";
    else if (agrees(e.valoplant, now.v)) verdict = "matches";
    else if (tier === "verified") verdict = "kept: ours verified";
    else verdict = "kept: ours better sourced";
    return { e, spec, now, tier, diff, pct, beforeDiff, beforePct, verdict };
  });
}

/**
 * ValoPlant scales ability sizes per map with one hand-set factor (Bind = 1). The true factor is
 * how many more board pixels a meter covers on that map than on Bind, measured by overlaying the
 * official minimap (whose meters are known) on ValoPlant's drawing of the map.
 */
export function mapScaleCheck(ref: Reference = loadReference()) {
  const bind = ref.maps.find((m) => m.map === "bind");
  if (!bind) throw new Error("bind missing");
  return ref.maps.map((m) => {
    const measuredFactor = m.valoplantPxPerMeter && bind.valoplantPxPerMeter ? m.valoplantPxPerMeter / bind.valoplantPxPerMeter : null;
    return { ...m, measuredFactor: measuredFactor === null ? null : round(measuredFactor, 3), errorPct: measuredFactor === null ? null : round((m.valoplantFactor / measuredFactor - 1) * 100, 1) };
  });
}
