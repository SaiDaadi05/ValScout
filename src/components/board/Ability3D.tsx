"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { AbilitySpec, Category, Zone } from "@/lib/abilityData";
import { abilityPrims, type Placement, type RayCast } from "@/lib/abilityGeometry";
import { UU_PER_METER, type Vec2 } from "@/lib/mapTransform";
import { floorAt, rayToSolid } from "@/lib/board3d/collision";
import { dirToHeading, type SceneFrame } from "@/lib/board3d/coordinates";
import type { MapModel } from "@/lib/board3d/types";
import { viewshed } from "@/lib/board3d/visibility";
import { ribbonGeometry, viewshedGeometry, wallStrip } from "./meshes";

export type Variant3D = "placed" | "ghost" | "invalid";

/**
 * Heights the ability table doesn't have (it is a top-down table). Used only to give walls and
 * smokes a body in 3D; the footprint on the ground is always the table's exact size. Labelled as
 * estimates in the 3D panel.
 */
export const ABILITY_HEIGHT_ESTIMATES = {
  wall: 4,
  smokeDome: "radius",
  lanes: 4,
  cross: 3,
  mapLine: 6,
} as const;

/** Wall-stopping ray on the 3D model, in world units, for abilities that stop at terrain. */
export function modelRay(model: MapModel, frame: SceneFrame): RayCast {
  return (from, yaw, max) => {
    const s = frame.worldToScene(from);
    const [dx, dz] = frame.yawToDir(yaw);
    return rayToSolid(model, s[0], s[2], dx, dz, max / UU_PER_METER, 1.2) * UU_PER_METER;
  };
}

/** A disc lying on the floor: its rim follows ramps and steps instead of floating flat. */
function drapedDisc(model: MapModel, x: number, z: number, r: number, lift: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, 64);
  g.rotateX(-Math.PI / 2);
  g.translate(x, 0, z);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, floorAt(model, p.getX(i), p.getZ(i)) + lift);
  return g;
}

function drapedRing(model: MapModel, x: number, z: number, r: number, lift: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const k = Math.max(48, Math.round(r * 6));
  for (let i = 0; i <= k; i++) {
    const a = (i / k) * Math.PI * 2;
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    pts.push(new THREE.Vector3(px, floorAt(model, px, pz) + lift, pz));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function subdivide(model: MapModel, pts: [number, number][], lift: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) {
      out.push([pts[0][0], floorAt(model, pts[0][0], pts[0][1]) + lift, pts[0][1]]);
      continue;
    }
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.75));
    for (let s = 1; s <= k; s++) {
      const x = ax + ((bx - ax) * s) / k;
      const z = az + ((bz - az) * s) / k;
      out.push([x, floorAt(model, x, z) + lift, z]);
    }
  }
  return out;
}

interface Part {
  key: string;
  geo: THREE.BufferGeometry;
  type: "mesh" | "line" | "dashed";
  opacity: number;
  color?: string;
}

const VOLUME: Partial<Record<Category, boolean>> = { smoke: true };
const GROUND: Partial<Record<Category, boolean>> = { molly: true, damage: true, debuff: true, heal: true, buff: true, trap: true };

function zoneParts(z: Zone, spec: AbilitySpec, place: Placement, model: MapModel, frame: SceneFrame, idx: number): Part[] {
  const ray = modelRay(model, frame);
  const [zp] = abilityPrims({ ...spec, zones: [z] }, place, { ray, mapSideUU: frame.side * UU_PER_METER });
  const out: Part[] = [];
  const S = (w: Vec2): [number, number] => {
    const s = frame.worldToScene(w);
    return [s[0], s[2]];
  };
  const role = z.role;
  zp.prims.forEach((p, k) => {
    const key = `${idx}-${k}`;
    if (p.kind === "circle") {
      const [cx, cz] = S(p.c);
      const r = p.r / UU_PER_METER;
      if (r <= 0) return;
      const g0 = floorAt(model, cx, cz);
      if (role === "area" && VOLUME[spec.category]) {
        // smoke: a dome whose base is exactly the table's footprint (shape above it is simplified)
        const dome = new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
        dome.translate(cx, g0, cz);
        out.push({ key: key + "v", geo: dome, type: "mesh", opacity: 0.42 });
        out.push({ key: key + "r", geo: drapedRing(model, cx, cz, r, 0.1), type: "line", opacity: 0.95 });
        return;
      }
      if (role === "area" || role === "inner") {
        out.push({ key: key + "d", geo: drapedDisc(model, cx, cz, r, role === "inner" ? 0.12 : 0.1), type: "mesh", opacity: role === "inner" ? 0.3 : GROUND[spec.category] ? 0.3 : 0.22 });
        out.push({ key: key + "r", geo: drapedRing(model, cx, cz, r, 0.13), type: "line", opacity: 0.95 });
        if (role === "area" && GROUND[spec.category]) {
          // a low skirt so ground effects read from a shallow camera angle
          const pts = subdivide(model, Array.from({ length: 49 }, (_, i) => [cx + Math.cos((i / 48) * Math.PI * 2) * r, cz + Math.sin((i / 48) * Math.PI * 2) * r] as [number, number]), 0.05);
          out.push({ key: key + "s", geo: wallStrip(pts, 0.45), type: "mesh", opacity: 0.18 });
        }
        return;
      }
      out.push({ key: key + "r", geo: drapedRing(model, cx, cz, r, 0.12), type: "dashed", opacity: 0.85 });
      if (role === "vision" || role === "secondary") out.push({ key: key + "d", geo: drapedDisc(model, cx, cz, r, 0.08), type: "mesh", opacity: 0.08 });
      return;
    }
    if (p.kind === "poly") {
      const pts = p.pts.map(S);
      const isWall = z.geo.type === "wall";
      if (isWall) {
        const h = (z.geo.type === "wall" && z.geo.height?.v) || ABILITY_HEIGHT_ESTIMATES.wall;
        const base = Math.min(...pts.map(([x, zz]) => floorAt(model, x, zz)));
        const shape = new THREE.Shape(pts.map(([x, zz]) => new THREE.Vector2(x, zz)));
        const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
        // extrude goes along +Z of the shape; turn it so it rises along +Y with x, z kept
        g.rotateX(Math.PI / 2);
        g.scale(1, -1, 1);
        g.translate(0, base, 0);
        out.push({ key: key + "w", geo: g, type: "mesh", opacity: 0.5 });
      } else {
        const g = new THREE.BufferGeometry();
        const v = subdivide(model, pts, 0.1);
        const tri: number[] = [];
        // fan: rect strips are convex
        for (let i = 1; i + 1 < pts.length; i++) {
          const a = pts[0];
          const b = pts[i];
          const c = pts[i + 1];
          for (const q of [a, b, c]) tri.push(q[0], floorAt(model, q[0], q[1]) + 0.1, q[1]);
        }
        g.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3));
        out.push({ key: key + "f", geo: g, type: "mesh", opacity: 0.25 });
        out.push({ key: key + "o", geo: new THREE.BufferGeometry().setFromPoints([...v, v[0]].map((q) => new THREE.Vector3(...q))), type: "line", opacity: 0.95 });
      }
      return;
    }
    if (p.kind === "line") {
      const pts = p.pts.map(S);
      const t = z.geo.type;
      if (t === "wall" || t === "lanes" || t === "cross" || t === "mapLine") {
        const h = t === "wall" ? (z.geo.type === "wall" && z.geo.height?.v) || ABILITY_HEIGHT_ESTIMATES.wall : ABILITY_HEIGHT_ESTIMATES[t];
        const v = subdivide(model, pts, 0);
        out.push({ key: key + "w", geo: wallStrip(v, h), type: "mesh", opacity: 0.38 });
        out.push({ key: key + "t", geo: new THREE.BufferGeometry().setFromPoints(v.map((q) => new THREE.Vector3(q[0], q[1] + h, q[2]))), type: "line", opacity: 0.95 });
      } else {
        out.push({ key: key + "p", geo: ribbonGeometry(model, pts, 0.3, 0.11), type: "mesh", opacity: 0.6 });
      }
      return;
    }
    if (p.kind === "sight") {
      const [cx, cz] = S(p.c);
      const [dx, dz] = frame.yawToDir(p.yaw);
      const v = viewshed(model, cx, cz, { heading: dirToHeading(dx, dz), fov: p.fov, range: p.r === null ? null : p.r / UU_PER_METER });
      out.push({ key: key + "s", geo: viewshedGeometry(model, v, p.fov >= 360), type: "mesh", opacity: role === "vision" ? 0.1 : 0.16 });
    }
  });
  return out;
}

/** Everything one ability covers, in 3D, at the table's sizes. */
export function AbilityFootprint3D({ spec, place, model, frame, color, variant = "placed" }: { spec: AbilitySpec; place: Placement; model: MapModel; frame: SceneFrame; color: string; variant?: Variant3D }) {
  const parts = useMemo(() => spec.zones.flatMap((z, i) => zoneParts(z, spec, place, model, frame, i)), [spec, place, model, frame]);
  useEffect(() => () => parts.forEach((p) => p.geo.dispose()), [parts]);
  const col = variant === "invalid" ? "#F87171" : color;
  const k = variant === "ghost" ? 0.6 : 1;
  return (
    <group>
      {parts.map((p) =>
        p.type === "mesh" ? (
          <mesh key={p.key} geometry={p.geo} renderOrder={4}>
            <meshBasicMaterial color={p.color ?? col} transparent opacity={p.opacity * k} depthWrite={false} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
        ) : (
          <DashLine key={p.key} geo={p.geo} color={p.color ?? col} opacity={p.opacity * k} dashed={p.type === "dashed"} />
        ),
      )}
    </group>
  );
}

export function DashLine({ geo, color, opacity, dashed, onTop = false }: { geo: THREE.BufferGeometry; color: string; opacity: number; dashed: boolean; onTop?: boolean }) {
  const line = useMemo(() => {
    const mat = dashed ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.6, gapSize: 0.45, depthTest: !onTop }) : new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: !onTop });
    const l = new THREE.Line(geo, mat);
    if (dashed) l.computeLineDistances();
    l.renderOrder = onTop ? 7 : 5;
    return l;
  }, [geo, color, opacity, dashed, onTop]);
  useEffect(() => () => (line.material as THREE.Material).dispose(), [line]);
  return <primitive object={line} />;
}

/** Cast range ring around the caster and the path from caster to where the ability lands. */
export function CastGuides({ spec, caster, place, model, frame }: { spec: AbilitySpec; caster: { x: number; y: number }; place: Placement; model: MapModel; frame: SceneFrame }) {
  const geos = useMemo(() => {
    const c = frame.worldToScene([caster.x, caster.y]);
    const t = frame.worldToScene([place.x, place.y]);
    const out: { key: string; geo: THREE.BufferGeometry; color: string; dashed: boolean }[] = [];
    if (spec.cast.range) out.push({ key: "range", geo: drapedRing(model, c[0], c[2], spec.cast.range.v, 0.15), color: "#FACC15", dashed: true });
    if (spec.cast.leash) out.push({ key: "leash", geo: drapedRing(model, t[0], t[2], spec.cast.leash.v, 0.15), color: "#A78BFA", dashed: true });
    if (spec.cast.mode !== "self" && spec.cast.mode !== "global") {
      const y0 = floorAt(model, c[0], c[2]) + 1.5;
      const y1 = floorAt(model, t[0], t[2]) + 0.2;
      const d = Math.hypot(t[0] - c[0], t[2] - c[2]);
      // thrown utility arcs (apex is illustrative only); everything else is a straight line
      const apex = spec.cast.mode === "thrown" ? Math.min(8, 0.18 * d) : 0;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 32; i++) {
        const s = i / 32;
        pts.push(new THREE.Vector3(c[0] + (t[0] - c[0]) * s, y0 + (y1 - y0) * s + apex * 4 * s * (1 - s), c[2] + (t[2] - c[2]) * s));
      }
      out.push({ key: "path", geo: new THREE.BufferGeometry().setFromPoints(pts), color: "#FACC15", dashed: true });
    }
    return out;
  }, [spec, caster.x, caster.y, place.x, place.y, model, frame]);
  useEffect(() => () => geos.forEach((g) => g.geo.dispose()), [geos]);
  return (
    <group>
      {geos.map((g) => (
        <DashLine key={g.key} geo={g.geo} color={g.color} opacity={0.9} dashed={g.dashed} onTop={g.key === "path"} />
      ))}
    </group>
  );
}
