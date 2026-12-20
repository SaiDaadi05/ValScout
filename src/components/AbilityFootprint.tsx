"use client";

import type { ReactNode } from "react";
import { type AbilitySpec, type Figure, type Zone, tierOf } from "@/lib/abilityData";
import { abilityPrims, type Placement, type Prim, type RayCast } from "@/lib/abilityGeometry";
import { MAP_BOX, MapTransform, UU_PER_METER, applyVec, yawDir, type Vec2 } from "@/lib/mapTransform";
import { rayToWall, sight, type WalkGrid } from "@/lib/walk";

export type Variant = "placed" | "ghost" | "invalid" | "pending";

const NS = { vectorEffect: "non-scaling-stroke" as const, pointerEvents: "none" as const };

/** Ray against the minimap's walls, in world units, for abilities that stop at terrain. */
export function wallRay(tf: MapTransform, grid: WalkGrid | null): RayCast | undefined {
  if (!grid) return undefined;
  return (from, yaw, max) => {
    const [u, v] = tf.worldToMap(from);
    const d = applyVec(tf.toMap, yawDir(yaw));
    const perUU = Math.hypot(d[0], d[1]);
    const hit = rayToWall(grid, u, v, d[0], d[1], max * perUU);
    return hit / perUU;
  };
}

/** Map-unit radius along a map direction for a world radius, exact on any map. */
function radiusFn(tf: MapTransform, rUU: number) {
  if (tf.uniform) return rUU * tf.scaleX;
  return (dx: number, dy: number) => {
    const w = applyVec(tf.toWorld, [dx, dy]);
    return rUU / Math.hypot(w[0], w[1]);
  };
}

const fmt = (f: Figure | null | undefined) => (f ? `${+f.v.toFixed(2)} m` : "unknown");

/** Short "r 4.15 m (verified)" style label for a zone, for the debug overlay. */
export function zoneLabel(z: Zone): string {
  const g = z.geo;
  const t = (f: Figure | null | undefined) => (f ? ` ${tierOf(f)}` : "");
  switch (g.type) {
    case "circle":
      return g.r ? `r ${fmt(g.r)} · d ${+(g.r.v * 2).toFixed(2)} m ·${t(g.r)}` : "size unknown";
    case "sight":
      return g.r ? `line of sight ≤ ${fmt(g.r)} ·${t(g.r)}` : "line of sight, no range limit";
    case "cone":
      return `${g.angle ? `${g.angle.v}°` : "angle unknown"} · ${g.r ? fmt(g.r) : "no range limit"}`;
    case "rect":
      return `${fmt(g.length)} × ${fmt(g.width)}${g.start ? ` from ${fmt(g.start)}` : ""} ·${t(g.length)}`;
    case "wall":
      return `wall ${fmt(g.length)}${g.thickness ? ` × ${fmt(g.thickness)}` : ""} ·${t(g.length)}`;
    case "lanes":
      return `${g.front.v} + ${g.back.v} m, ${g.gap.v} m apart`;
    case "cross":
      return `${g.span.v} m span`;
    case "path":
      return `path ${fmt(g.length)} ·${t(g.length)}`;
    case "mapLine":
      return "across the map";
    case "global":
      return "whole map";
  }
}

/**
 * Everything an ability covers at a placement, drawn in the 1000-unit map box. World-space shapes
 * go through one SVG matrix (the map's own transform), so they keep their true size at any zoom
 * and on any map; strokes stay a constant screen width.
 */
export function AbilityFootprint({
  spec,
  place,
  tf,
  grid,
  color,
  variant = "placed",
  progressFor,
  labels = false,
  textScale = 1,
}: {
  spec: AbilitySpec;
  place: Placement;
  tf: MapTransform;
  grid: WalkGrid | null;
  color: string;
  variant?: Variant;
  /** per-zone growth 0..1 and whether it has gone off yet (replay) */
  progressFor?: (z: Zone) => { k: number; armed: boolean };
  labels?: boolean;
  /** size of markers and text relative to normal, e.g. 1/zoom so they keep their screen size */
  textScale?: number;
}) {
  const t = textScale;
  const ray = wallRay(tf, grid);
  const mapSideUU = tf.mapSideMeters() * UU_PER_METER;
  const stroke = variant === "invalid" ? "#F87171" : color;
  const op = variant === "ghost" ? 0.55 : variant === "pending" ? 0.6 : 1;
  const world: ReactNode[] = [];
  const box: ReactNode[] = [];
  const [cx, cy] = tf.worldToBox([place.x, place.y]);
  let labelY = cy + 26 * t;

  spec.zones.forEach((z, zi) => {
    const pr = progressFor?.(z) ?? { k: 1, armed: true };
    const k = pr.armed ? pr.k : 1;
    const [zp] = abilityPrims({ ...spec, zones: [z] }, place, { ray, mapSideUU, progress: k });
    const outlineOnly = !pr.armed || variant === "pending";
    const role = z.role;
    const fillOp = outlineOnly ? 0 : role === "inner" ? 0.2 : role === "area" ? 0.22 : role === "vision" ? 0.1 : role === "secondary" ? 0.12 : 0;
    const dash = role === "detect" ? "6 5" : role === "travel" ? "10 6" : role === "vision" ? "2 5" : role === "secondary" ? "8 5" : outlineOnly ? "4 4" : undefined;
    const sw = role === "inner" ? 1.5 : 2;
    const key = `${spec.abilityId}-${zi}`;
    if (zp.unknown) {
      box.push(
        <g key={key} opacity={op} style={{ pointerEvents: "none" }}>
          <circle cx={cx} cy={cy} r={26 * t} fill="none" stroke={stroke} strokeWidth={2} strokeDasharray="3 4" />
          <text x={cx} y={cy - 30 * t} textAnchor="middle" fontSize={13 * t} fontWeight={700} fill="#F1F5F9" stroke="#0B1120" strokeWidth={4 * t} paintOrder="stroke">
            size unknown
          </text>
        </g>,
      );
      return;
    }
    zp.prims.forEach((p: Prim, pi) => {
      const pk = `${key}-${pi}`;
      if (p.kind === "circle") world.push(<circle key={pk} cx={p.c[0]} cy={p.c[1]} r={p.r} fill={color} fillOpacity={fillOp} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} style={NS} />);
      else if (p.kind === "poly")
        world.push(<polygon key={pk} points={p.pts.map((q) => q.join(",")).join(" ")} fill={color} fillOpacity={fillOp} stroke={stroke} strokeWidth={sw} strokeDasharray={dash ?? (role === "area" && z.geo.type === "rect" ? "8 5" : undefined)} style={NS} />);
      else if (p.kind === "line") {
        const isWall = z.geo.type === "wall" || z.geo.type === "lanes" || z.geo.type === "cross" || z.geo.type === "mapLine";
        world.push(<polyline key={pk} points={p.pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={stroke} strokeOpacity={isWall ? 0.85 : 0.9} strokeWidth={isWall ? 5 : 2.5} strokeLinecap="round" strokeDasharray={isWall ? (outlineOnly ? "4 4" : undefined) : dash ?? "10 6"} style={NS} />);
      } else if (p.kind === "sight") {
        const [u, v] = tf.worldToMap(p.c);
        const heading = tf.yawToMapHeading(p.yaw);
        let pts: Vec2[];
        if (grid) pts = sight(grid, u, v, heading, p.fov, p.r === null ? null : radiusFn(tf, p.r));
        else {
          // no floor plan yet: the plain sector, no walls
          const rr = p.r === null ? 2 : p.r * tf.scaleX;
          const n = Math.max(24, Math.round(p.fov / 4));
          pts = p.fov >= 360 ? [] : [[u, v]];
          for (let i = 0; i <= n; i++) {
            const a = ((heading - p.fov / 2 + (p.fov * i) / n) * Math.PI) / 180;
            pts.push([u + Math.sin(a) * rr, v - Math.cos(a) * rr]);
          }
        }
        const unknownAngle = !p.angleKnown;
        box.push(
          <polygon
            key={pk}
            points={pts.map(([a, b]) => `${a * MAP_BOX},${b * MAP_BOX}`).join(" ")}
            fill={color}
            fillOpacity={unknownAngle ? 0 : role === "area" ? 0.16 : fillOp || 0.08}
            stroke={stroke}
            strokeOpacity={0.65}
            strokeWidth={1.5}
            strokeDasharray={unknownAngle ? "3 5" : dash ?? "6 4"}
            style={{ pointerEvents: "none" }}
          />,
        );
      } else if (p.kind === "global") {
        box.push(
          <text key={pk} x={cx} y={cy - 30 * t} textAnchor="middle" fontSize={13 * t} fontWeight={700} fill="#F1F5F9" stroke="#0B1120" strokeWidth={4 * t} paintOrder="stroke" style={{ pointerEvents: "none" }}>
            whole map
          </text>,
        );
      }
    });
    if (labels) {
      box.push(
        <text key={`${key}-l`} x={cx} y={labelY} textAnchor="middle" fontSize={12 * t} fontWeight={600} fill="#E2E8F0" stroke="#0B1120" strokeWidth={4 * t} paintOrder="stroke" style={{ pointerEvents: "none" }}>
          {z.id}: {zoneLabel(z)}
        </text>,
      );
      labelY += 15 * t;
    }
  });

  return (
    <g opacity={op}>
      <g transform={tf.svgMatrix()}>{world}</g>
      {box}
    </g>
  );
}
