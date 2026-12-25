"use client";

import { abilitySpec, lifetime } from "@/lib/abilityData";
import { zoneProgress } from "@/lib/abilityGeometry";
import type { MapTransform } from "@/lib/mapTransform";
import type { WalkGrid } from "@/lib/walk";
import { AbilityFootprint } from "./AbilityFootprint";

/**
 * One ability on the map while it is active, at its true size from the ability table: smokes,
 * mollies, walls, strips and line-of-sight areas. Before its windup ends it shows as an outline,
 * growing zones (Viper's Pit, a molly's spread) grow, and it fades over its last second. The match
 * feed gives where, when and which way an ability was cast, not how long it lasted, so lifetimes
 * come from the table too.
 */
export function FxMark({
  u,
  v,
  dir,
  name,
  age,
  color,
  icon,
  tf,
  grid,
  title,
}: {
  u: number;
  v: number;
  /** aim direction in map space */
  dir: [number, number] | null;
  name: string;
  /** seconds since it was cast */
  age: number;
  color: string;
  icon?: string;
  tf: MapTransform | null;
  grid?: WalkGrid | null;
  title?: string;
}) {
  const spec = abilitySpec(name);
  const life = lifetime(spec);
  if (age < 0 || age > life.seconds) return null;
  const fade = Math.min(1, (life.seconds - age) / 1, age < 0.4 ? age / 0.4 + 0.2 : 1);
  const x = u * 1000;
  const y = v * 1000;
  const ic = 22;
  const iconEl = icon ? (
    <g>
      <circle cx={x} cy={y} r={ic * 0.62} fill="#0B1120" stroke={color} strokeWidth={2} />
      <image href={icon} x={x - ic / 2.6} y={y - ic / 2.6} width={ic / 1.3} height={ic / 1.3} style={{ pointerEvents: "none" }} />
    </g>
  ) : (
    <circle cx={x} cy={y} r={6} fill={color} />
  );
  let shape = null;
  if (spec && tf && spec.zones.length && spec.behaviour !== "marker-only") {
    const [wx, wy] = tf.mapToWorld([u, v]);
    const yaw = dir && (dir[0] || dir[1]) ? tf.mapHeadingToYaw((Math.atan2(dir[0], -dir[1]) * 180) / Math.PI) : 0;
    shape = <AbilityFootprint spec={spec} place={{ x: wx, y: wy, yaw }} tf={tf} grid={grid ?? null} color={color} progressFor={(z) => zoneProgress(spec, z, age)} />;
  } else if (!spec || spec.behaviour === "marker-only" || !spec.zones.length) {
    // a flash, dash or anything without an area: a short pulse marker (screen-size, not a footprint)
    shape = age < 2 ? <circle cx={x} cy={y} r={14 + age * 10} fill="none" stroke={color} strokeWidth={2} strokeOpacity={0.8 - age * 0.3} /> : null;
  }
  return (
    <g opacity={fade}>
      {title && <title>{title}</title>}
      {shape}
      {iconEl}
    </g>
  );
}

/** A player on the map: agent portrait in a team-colored ring, an X where they died. */
export function PlayerMarker({
  u,
  v,
  color,
  icon,
  label,
  dead,
  faded,
  ghost,
  size = 30,
  title,
}: {
  u: number;
  v: number;
  color: string;
  icon?: string | null;
  label?: string;
  dead?: boolean;
  /** position is reconstructed far from a real sample */
  faded?: boolean;
  /** no position for a while: drawn faintly at the last recorded spot */
  ghost?: boolean;
  size?: number;
  title?: string;
}) {
  const x = u * 1000;
  const y = v * 1000;
  if (dead) {
    const d = size * 0.3;
    return (
      <g opacity={0.85}>
        {title && <title>{title}</title>}
        <path d={`M${x - d} ${y - d}L${x + d} ${y + d}M${x + d} ${y - d}L${x - d} ${y + d}`} stroke={color} strokeWidth={5} strokeLinecap="round" />
      </g>
    );
  }
  const r = size / 2;
  return (
    <g opacity={ghost ? 0.38 : faded ? 0.65 : 1}>
      {title && <title>{title}</title>}
      <circle cx={x} cy={y} r={r + 2} fill="#0B1120" stroke={color} strokeWidth={ghost ? 2.5 : 4} strokeDasharray={ghost ? "2 5" : faded ? "7 4" : undefined} />
      {icon && <image href={icon} x={x - r} y={y - r} width={size} height={size} clipPath="circle()" style={{ pointerEvents: "none", filter: ghost ? "grayscale(1)" : undefined }} />}
      {label && (
        <text x={x} y={y + r + 17} textAnchor="middle" fontSize={15} fontWeight={700} fill="#F1F5F9" stroke="#0B1120" strokeWidth={4} paintOrder="stroke">
          {label}
        </text>
      )}
    </g>
  );
}

/** Key for the three marker styles used when movement is rebuilt from sparse samples. */
export function MarkerLegend({ color = "#38BDF8" }: { color?: string }) {
  const item = (dash: string | undefined, op: number, w: number, text: string, tip: string) => (
    <span className="flex items-center gap-1.5" title={tip}>
      <svg width={16} height={16} viewBox="0 0 16 16" opacity={op}>
        <circle cx={8} cy={8} r={6} fill="#0B1120" stroke={color} strokeWidth={w} strokeDasharray={dash} />
      </svg>
      {text}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.75rem] text-slate-400">
      {item(undefined, 1, 2.2, "Recorded", "Within 3 seconds of a position the match feed recorded")}
      {item("3 2", 0.65, 2.2, "Estimated path", "Moving at running speed toward their next recorded position")}
      {item("1 2.5", 0.45, 1.6, "Last seen", "No position recorded yet: shown where they were last seen, until they have to move")}
    </div>
  );
}
