"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Stroke } from "@/lib/board";
import type { SceneFrame } from "@/lib/board3d/coordinates";
import type { MapModel } from "@/lib/board3d/types";
import { viewshed } from "@/lib/board3d/visibility";
import { ribbonGeometry, viewshedGeometry } from "./meshes";

/** Pen strokes as ribbons lying on the floor, in their saved colours. Same world points as the 2D board. */
export function Drawing3D({ strokes, model, frame }: { strokes: Stroke[]; model: MapModel; frame: SceneFrame }) {
  return (
    <group>
      {strokes.map((s, i) => (
        <StrokeRibbon key={i} stroke={s} model={model} frame={frame} />
      ))}
    </group>
  );
}

function StrokeRibbon({ stroke, model, frame }: { stroke: Stroke; model: MapModel; frame: SceneFrame }) {
  const geo = useMemo(
    () =>
      ribbonGeometry(
        model,
        stroke.pts.map((p) => {
          const s = frame.worldToScene(p);
          return [s[0], s[2]] as [number, number];
        }),
        0.5,
        0.12,
      ),
    [stroke, model, frame],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} renderOrder={4}>
      <meshBasicMaterial color={stroke.c} transparent opacity={0.92} depthWrite={false} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-6} />
    </mesh>
  );
}

/** What an agent can see from where they stand, over walls, boxes and floor heights. */
export function Vision3D({ x, z, heading, fov, eyeY, color, model }: { x: number; z: number; heading: number; fov: number; eyeY?: number; color: string; model: MapModel }) {
  const geo = useMemo(() => viewshedGeometry(model, viewshed(model, x, z, { heading, fov, range: null, eyeY }), fov >= 360), [model, x, z, heading, fov, eyeY]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} renderOrder={3}>
      <meshBasicMaterial color={color} transparent opacity={0.17} depthWrite={false} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}
