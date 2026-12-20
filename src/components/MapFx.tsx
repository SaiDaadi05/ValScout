"use client";

import { useMapMeta } from "@/lib/useData";
import { fxOf } from "@/lib/abilityFx";

/** Map units (0..1) per game unit, from the official minimap transform. */
export function useUnitScale(map: string | undefined) {
  const { data } = useMapMeta(map ?? null);
  return data?.api ? Math.abs(data.api.xm) : 1 / 11000;
}

/**
 * One ability on the map while it is active: smokes as soft discs, walls as a thick line along
 * the aim, damage areas as dashed rings, traps as a small icon. Fades out over its last second.
 */
export function FxMark({
  u,
  v,
  dir,
  name,
  age,
  color,
  icon,
  scale,
  title,
}: {
  u: number;
  v: number;
  dir: [number, number] | null;
  name: string;
  /** seconds since it was cast */
  age: number;
  color: string;
  icon?: string;
  scale: number;
  title?: string;
}) {
  const fx = fxOf(name);
  if (age < 0 || age > fx.dur) return null;
  const fade = Math.min(1, (fx.dur - age) / 1, age < 0.4 ? age / 0.4 + 0.2 : 1);
  const x = u * 1000;
  const y = v * 1000;
  const r = Math.max(14, fx.size * scale * 1000);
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
  if (fx.kind === "smoke") shape = <circle cx={x} cy={y} r={r} fill="#CBD5E1" fillOpacity={0.32} stroke={color} strokeOpacity={0.7} strokeWidth={2} />;
  else if (fx.kind === "area") shape = <circle cx={x} cy={y} r={r} fill={color} fillOpacity={0.12} stroke={color} strokeWidth={2.5} strokeDasharray="7 5" />;
  else if (fx.kind === "wall" && dir) {
    const len = Math.min(fx.size * scale * 1000, 900);
    const dl = Math.hypot(dir[0], dir[1]) || 1;
    shape = <line x1={x} y1={y} x2={x + (dir[0] / dl) * len} y2={y + (dir[1] / dl) * len} stroke={color} strokeWidth={9} strokeOpacity={0.55} strokeLinecap="round" />;
  } else if (fx.kind === "pulse") shape = <circle cx={x} cy={y} r={14 + age * 10} fill="none" stroke={color} strokeWidth={2} strokeOpacity={0.8 - age * 0.3} />;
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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-400">
      {item(undefined, 1, 2.2, "Recorded", "Within 3 seconds of a position the match feed recorded")}
      {item("3 2", 0.65, 2.2, "Estimated path", "Moving at running speed toward their next recorded position")}
      {item("1 2.5", 0.45, 1.6, "Last seen", "No position recorded yet: shown where they were last seen, until they have to move")}
    </div>
  );
}
