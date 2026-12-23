"use client";

import { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { labelTexture, tokenTexture } from "./sprites";

/**
 * A board item in 3D: a team-coloured ring on the ground, a facing wedge, a thin stem and a
 * camera-facing token with the agent portrait (or ability icon). Tokens keep their screen size and
 * draw over walls, so a plan stays readable from any angle; the ring and wedge sit in the world.
 *
 * userData.pick on the token and ring = { id }, on the turn handle = { id, handle: "rotate" }.
 */
export function ItemMarker({
  id,
  x,
  y,
  z,
  rotY,
  color,
  src,
  kind,
  selected,
  invalid,
  directional,
  mounted = false,
  label,
}: {
  id: number;
  x: number;
  /** ground height under the item, plus any lift */
  y: number;
  z: number;
  rotY: number;
  color: string;
  src: string | null;
  kind: "agent" | "ability";
  selected: boolean;
  invalid?: boolean;
  directional: boolean;
  /** fixed to a wall: a small body there instead of a ring on the ground */
  mounted?: boolean;
  label?: string | null;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const agent = kind === "agent";
  const tex = useMemo(() => tokenTexture(src, color, { selected, ability: !agent, invalid }, () => invalidate()), [src, color, selected, agent, invalid, invalidate]);
  const lbl = useMemo(() => (label ? labelTexture(label, { color: "#F1F5F9", size: 28, weight: 700 }) : null), [label]);
  const stemH = agent ? 2.3 : 1.2;
  const tokenSize = agent ? 0.031 : 0.025;
  const ringR = agent ? 0.55 : 0.4;
  const col = invalid ? "#F87171" : color;
  return (
    <group position={[x, y, z]}>
      {mounted && (
        <mesh userData={{ pick: { id } }} renderOrder={6}>
          <sphereGeometry args={[selected ? 0.26 : 0.2, 18, 14]} />
          <meshBasicMaterial color={selected ? "#F8FAFC" : col} />
        </mesh>
      )}
      {/* ground ring */}
      {!mounted && (
        <>
          <mesh rotation-x={-Math.PI / 2} position-y={0.06} userData={{ pick: { id } }} renderOrder={3}>
            <ringGeometry args={[ringR, ringR + (selected ? 0.24 : 0.16), 40]} />
            <meshBasicMaterial color={selected ? "#F8FAFC" : col} transparent opacity={0.95} depthWrite={false} polygonOffset polygonOffsetFactor={-4} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position-y={0.05} renderOrder={2}>
            <circleGeometry args={[ringR, 32]} />
            <meshBasicMaterial color={col} transparent opacity={0.28} depthWrite={false} polygonOffset polygonOffsetFactor={-3} />
          </mesh>
        </>
      )}
      {directional && (
        <group rotation-y={rotY}>
          {/* facing wedge on the ground, pointing along -Z of this group = the facing */}
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} renderOrder={3}>
            <shapeGeometry args={[wedge(ringR + 0.15, ringR + (agent ? 1.25 : 0.9), agent ? 0.42 : 0.34)]} />
            <meshBasicMaterial color={selected ? "#F8FAFC" : col} transparent opacity={0.95} depthWrite={false} polygonOffset polygonOffsetFactor={-4} side={THREE.DoubleSide} />
          </mesh>
          {/* turn handle: drag it to change the facing */}
          {selected && (
            <mesh position={[0, 0.35, -(ringR + 1.9)]} userData={{ pick: { id, handle: "rotate" } }} renderOrder={6}>
              <sphereGeometry args={[0.32, 16, 12]} />
              <meshBasicMaterial color="#F8FAFC" depthTest={false} transparent opacity={0.95} />
            </mesh>
          )}
        </group>
      )}
      {/* stem from the ground to the token */}
      <mesh position-y={stemH / 2}>
        <cylinderGeometry args={[0.035, 0.035, stemH, 6]} />
        <meshBasicMaterial color={col} transparent opacity={0.8} />
      </mesh>
      <sprite position-y={stemH + 0.2} scale={[tokenSize, tokenSize, 1]} userData={{ pick: { id } }} renderOrder={8}>
        <spriteMaterial map={tex} sizeAttenuation={false} depthTest={false} transparent />
      </sprite>
      {lbl && (
        <sprite position-y={stemH + 0.2} center={new THREE.Vector2(0.5, -0.75)} scale={[0.022 * lbl.aspect, 0.022, 1]} renderOrder={9}>
          <spriteMaterial map={lbl.tex} sizeAttenuation={false} depthTest={false} transparent />
        </sprite>
      )}
    </group>
  );
}

/** Chevron from r0 to r1 ahead (toward -Z once laid flat with rotation-x = -90deg, which maps shape +y to -Z). */
function wedge(r0: number, r1: number, half: number) {
  const s = new THREE.Shape();
  s.moveTo(-half, r0);
  s.lineTo(0, r1);
  s.lineTo(half, r0);
  s.lineTo(0, r0 + (r1 - r0) * 0.35);
  s.closePath();
  return s;
}
