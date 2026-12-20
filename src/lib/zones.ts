import type { MapMeta } from "./types";

/** Same zone naming as the pipeline (pipeline/aggregate.py MapGeo.zone). */
export function zoneOf(meta: MapMeta | undefined, u: number, v: number): string {
  if (meta?.callouts?.length) {
    let best = meta.callouts[0];
    for (const c of meta.callouts) if ((c.u - u) ** 2 + (c.v - v) ** 2 < (best.u - u) ** 2 + (best.v - v) ** 2) best = c;
    return best.name;
  }
  if (!meta || !meta.sites.length) return "Unknown";
  const ds = meta.sites.map((s) => ({ d: Math.hypot(u - s.u, v - s.v), s })).sort((a, b) => a.d - b.d);
  const { d: d0, s: s0 } = ds[0];
  if (d0 < s0.r * 1.15) return `${s0.name} Site`;
  const sp = meta.spawn;
  const da = Math.hypot(u - sp.attacker[0], v - sp.attacker[1]);
  const dd = Math.hypot(u - sp.defender[0], v - sp.defender[1]);
  if (dd < 0.1) return "Defender Spawn";
  if (da < 0.1) return "Attacker Spawn";
  if (ds.length > 1 && ds[1].d - d0 < 0.08 && Math.abs(u - (ds[0].s.u + ds[1].s.u) / 2) < 0.12) return "Mid";
  return v > s0.v ? `${s0.name} Main` : `${s0.name} Back`;
}
