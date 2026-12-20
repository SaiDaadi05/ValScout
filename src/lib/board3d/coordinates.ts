/**
 * Board <-> 3D scene coordinates.
 *
 * The tactics board stores everything in VALORANT world units (x, y in cm, yaw in degrees, see
 * mapTransform.ts). The 3D scene is laid out like the 2D board, so a top-down 3D camera shows
 * exactly the 2D picture:
 *
 *   scene X = u * side      (meters, right on the 2D map)
 *   scene Z = v * side      (meters, down on the 2D map)
 *   scene Y = height        (meters above the map's reference floor, 0)
 *
 * `side` is the width of the minimap image in meters (MapTransform.mapSideMeters()). Every
 * valorant-api map is a pure rotation plus one uniform scale, so one scene meter is one world
 * meter in every direction; `uniform` is false otherwise and lengths then follow the u axis.
 *
 * Facing: the board's map heading is degrees clockwise from up (0 = toward -Z). A three.js object
 * looking down -Z turned by rotation.y = theta looks along (-sin theta, 0, -cos theta), so
 * rotation.y = -heading.
 */
import { MapTransform, UU_PER_METER, norm360, type Vec2 } from "../mapTransform.ts";

export type Vec3 = [number, number, number];

export interface SceneFrame {
  /** meters across the map image */
  side: number;
  uniform: boolean;
  mapToScene(uv: Vec2, height?: number): Vec3;
  sceneToMap(p: { x: number; z: number } | Vec3): Vec2;
  worldToScene(w: Vec2, height?: number): Vec3;
  sceneToWorld(p: { x: number; z: number } | Vec3): Vec2;
  /** world yaw -> three.js rotation.y (radians) */
  yawToRotY(yaw: number): number;
  /** three.js rotation.y (radians) -> world yaw */
  rotYToYaw(rotY: number): number;
  /** world yaw -> unit direction in the scene's ground plane, [dx, dz] */
  yawToDir(yaw: number): [number, number];
  /** direction in the ground plane -> world yaw */
  dirToYaw(dx: number, dz: number): number;
  /** world units (cm) -> scene meters */
  uuToMeters(uu: number): number;
}

const xz = (p: { x: number; z: number } | Vec3): [number, number] => (Array.isArray(p) ? [p[0], p[2]] : [p.x, p.z]);

export function sceneFrame(tf: MapTransform): SceneFrame {
  const side = tf.mapSideMeters();
  const toHeading = (yaw: number) => tf.yawToMapHeading(yaw);
  return {
    side,
    uniform: tf.uniform,
    mapToScene: ([u, v], h = 0) => [u * side, h, v * side],
    sceneToMap: (p) => {
      const [x, z] = xz(p);
      return [x / side, z / side];
    },
    worldToScene(w, h = 0) {
      const [u, v] = tf.worldToMap(w);
      return [u * side, h, v * side];
    },
    sceneToWorld(p) {
      const [x, z] = xz(p);
      return tf.mapToWorld([x / side, z / side]);
    },
    yawToRotY: (yaw) => (-toHeading(yaw) * Math.PI) / 180,
    rotYToYaw: (r) => tf.mapHeadingToYaw(norm360((-r * 180) / Math.PI)),
    yawToDir(yaw) {
      const h = (toHeading(yaw) * Math.PI) / 180;
      return [Math.sin(h), -Math.cos(h)];
    },
    dirToYaw: (dx, dz) => tf.mapHeadingToYaw(norm360((Math.atan2(dx, -dz) * 180) / Math.PI)),
    uuToMeters: (uu) => uu / UU_PER_METER,
  };
}

/** Map heading (degrees clockwise from up) of a scene ground direction. */
export const dirToHeading = (dx: number, dz: number) => norm360((Math.atan2(dx, -dz) * 180) / Math.PI);
