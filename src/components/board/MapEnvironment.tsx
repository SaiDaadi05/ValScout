"use client";

import { useEffect, useMemo } from "react";
import { floorAt } from "@/lib/board3d/collision";
import { COVER, LEDGE, WALL, type MapModel } from "@/lib/board3d/types";
import { solidGeometry, edgeGeometry, floorGeometry, gridGeometry, type SiteTint } from "./meshes";
import { labelTexture } from "./sprites";

export interface EnvSettings {
  /** full-height walls, or cut down to 1.2 m so the whole layout reads at once */
  walls: "full" | "cutaway";
  wallOpacity: number;
  grid: boolean;
  callouts: boolean;
  shadows: boolean;
}

const CUTAWAY_M = 1.2;

/** The map itself: floor, walls, boxes, ledges, outlines, grid and callout labels. Meshes are named floor / wall / cover / ledge so the board can pick them. */
export function MapEnvironment({ model, sites, callouts, settings }: { model: MapModel; sites: SiteTint[]; callouts: { name: string; x: number; z: number }[]; settings: EnvSettings }) {
  const p = model.config.palette;
  const cap = settings.walls === "cutaway" ? CUTAWAY_M : null;
  const floor = useMemo(() => floorGeometry(model, sites, p), [model, sites, p]);
  const walls = useMemo(() => solidGeometry(model, [WALL], p.wall, p.cap, cap), [model, p, cap]);
  const cover = useMemo(() => solidGeometry(model, [COVER], p.cover, p.cap, null), [model, p]);
  const ledges = useMemo(() => solidGeometry(model, [LEDGE], p.cover, p.cap, null), [model, p]);
  const edges = useMemo(() => edgeGeometry(model, cap), [model, cap]);
  const grid = useMemo(() => (settings.grid ? gridGeometry(model, 5) : null), [model, settings.grid]);
  useEffect(() => () => floor.dispose(), [floor]);
  useEffect(() => () => walls.dispose(), [walls]);
  useEffect(() => () => cover.dispose(), [cover]);
  useEffect(() => () => ledges.dispose(), [ledges]);
  useEffect(() => () => edges.dispose(), [edges]);
  useEffect(() => () => grid?.dispose(), [grid]);

  const seeThrough = settings.wallOpacity < 0.99;
  return (
    <group>
      <mesh geometry={floor} receiveShadow name="floor">
        <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
      </mesh>
      <mesh geometry={walls} castShadow={settings.shadows && !seeThrough} receiveShadow name="wall" renderOrder={seeThrough ? 2 : 0}>
        <meshStandardMaterial vertexColors roughness={0.88} metalness={0} transparent={seeThrough} opacity={settings.wallOpacity} depthWrite={!seeThrough} />
      </mesh>
      <mesh geometry={cover} castShadow={settings.shadows} receiveShadow name="cover">
        <meshStandardMaterial vertexColors roughness={0.8} metalness={0} />
      </mesh>
      <mesh geometry={ledges} castShadow={settings.shadows} receiveShadow name="ledge">
        <meshStandardMaterial vertexColors roughness={0.85} metalness={0} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={p.cap} transparent opacity={0.55 * Math.max(0.3, settings.wallOpacity)} />
      </lineSegments>
      {grid && (
        <lineSegments geometry={grid}>
          <lineBasicMaterial color="#94A3B8" transparent opacity={0.18} depthWrite={false} />
        </lineSegments>
      )}
      {settings.callouts && callouts.map((co) => <CalloutLabel key={co.name} name={co.name} x={co.x} z={co.z} y={floorAt(model, co.x, co.z) + 2.2} />)}
    </group>
  );
}

export function CalloutLabel({ name, x, y, z }: { name: string; x: number; y: number; z: number }) {
  const { tex, aspect } = useMemo(() => labelTexture(name, { color: "#CBD5E1", size: 30 }), [name]);
  const h = 0.028;
  return (
    <sprite position={[x, y, z]} scale={[h * aspect, h, 1]} renderOrder={5}>
      <spriteMaterial map={tex} sizeAttenuation={false} depthTest={false} transparent opacity={0.85} />
    </sprite>
  );
}
