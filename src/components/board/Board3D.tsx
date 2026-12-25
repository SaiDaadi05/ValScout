"use client";

import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { abilitySpec, type AbilitySpec } from "@/lib/abilityData";
import type { Placement } from "@/lib/abilityGeometry";
import { AGENT_FOV, type Armed, type BoardState, type Item, type Team } from "@/lib/board";
import { cellOf, floorAt, lineOfSight, mountOnWall, snapToFloor, standable, wireThrough, type SightResult } from "@/lib/board3d/collision";
import { dirToHeading, sceneFrame, type SceneFrame } from "@/lib/board3d/coordinates";
import { MAPS_WITH_ELEVATION, anchoredCallouts } from "@/lib/board3d/mapRegistry";
import { COVER, FLOOR, type MapModel } from "@/lib/board3d/types";
import { EYE_HEIGHT_M } from "@/lib/board3d/visibility";
import { title } from "@/lib/format";
import { UU_PER_METER, type MapTransform, type Vec2 } from "@/lib/mapTransform";
import type { MapMeta } from "@/lib/types";
import { ABILITY_HEIGHT_ESTIMATES, AbilityFootprint3D, CastGuides, wireOf } from "./Ability3D";
import { ItemMarker } from "./Agent3D";
import { Board3DToolbar, loadSettings, saveSettings, type Board3DSettings, type CameraPreset } from "./Board3DToolbar";
import { CameraRig, orbitShot, type CameraShot, type RigApi } from "./CameraRig";
import { Drawing3D, Vision3D } from "./Drawing3D";
import { MapEnvironment } from "./MapEnvironment";
import { HybridEnvironment } from "./HybridEnvironment";
import { HYBRID } from "./hybridMeshes";
import { disposeSpriteCache } from "./sprites";
import { useMapModel } from "./useMapModel";

export type BoardTool = "move" | "pen" | "measure" | "sight";

export interface Board3DProps {
  map: string;
  tf: MapTransform;
  meta: MapMeta;
  state: BoardState;
  selected: number | null;
  armed: Armed | null;
  tool: BoardTool;
  /** Space is held: the left button turns and moves, whatever tool is picked or item is armed */
  hold: boolean;
  penColor: string;
  /** how far the 2D map is turned (degrees clockwise): the camera shots start from the same side */
  mapTurn: number;
  colorOf: (t: Team) => string;
  agentIcon: (agent: string) => string | null;
  abilityIcon: (ability: string | undefined) => string | null;
  /** where an armed item lands when dropped at a world point (cast from its agent, as in 2D) */
  resolve: (it: Armed, at: Vec2) => Placement;
  casterFor: (it: { team: Team; agent: string }) => Item | null;
  onSelect: (id: number | null) => void;
  /** yaw is given for things fixed to a wall: they face the way the wall does */
  onPlace: (it: Armed, at: Vec2, lift?: number, yaw?: number) => void;
  onMove: (id: number, at: Vec2, lift?: number, yaw?: number) => void;
  onYaw: (id: number, yaw: number) => void;
  onStrokeStart: (at: Vec2) => void;
  onStrokeAdd: (at: Vec2) => void;
  onDisarm: () => void;
  /** 3D can't run here (no WebGL, or the map failed): go back to the 2D board */
  onUnavailable: (reason: string) => void;
}

export interface SightReport {
  clear: boolean;
  distance: number;
  /** meters from the first point to the first obstacle */
  blockedAt: number | null;
}

/** Spot under the pointer: scene x, z plus how far above the floor (standing on a box, or up a wall). */
interface Hit {
  x: number;
  z: number;
  lift?: number;
  /** world yaw, for things fixed to a wall */
  yaw?: number;
}
type DropPick = (clientX: number, clientY: number, it: Armed) => { at: Vec2; lift?: number; yaw?: number } | null;

/** Default heights (m) for wall-mounted things when the floor beside a wall is clicked instead of the wall. */
const MOUNT_HEIGHT_M = 2.5;

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

class GLBoundary extends Component<{ onError: (m: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: Error) {
    this.props.onError(e.message || "3D view failed");
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The 3D view of the tactics board. It owns nothing of the plan: every agent, ability, stroke and
 * selection comes from the board's shared state and every edit goes back through the callbacks,
 * in world coordinates, so the 2D view shows the same plan the moment you switch.
 */
export default function Board3D(props: Board3DProps) {
  const { map, tf, meta, mapTurn, onUnavailable } = props;
  const frame = useMemo(() => sceneFrame(tf), [tf]);
  const callouts = useMemo(() => (meta.callouts ? anchoredCallouts(map, frame.side, meta.callouts) : meta.callouts), [map, frame.side, meta.callouts]);
  const [settings, setSettings] = useState<Board3DSettings>(loadSettings);
  const mech = useMemo(() => ({ doors: settings.doors, rotation: settings.rotation }), [settings.doors, settings.rotation]);
  const { model, error } = useMapModel(map, frame.side, callouts, mech);
  const [sightReport, setSightReport] = useState<SightReport | null>(null);
  /** item whose eyes the camera is looking through: its own marker is hidden so it doesn't fill the view */
  const [eyeOf, setEyeOf] = useState<number | null>(null);
  const rig = useRef<RigApi | null>(null);
  const dropPick = useRef<DropPick | null>(null);
  const setDropPick = useCallback((f: DropPick | null) => {
    dropPick.current = f;
  }, []);
  const setRig = useCallback((r: RigApi | null) => {
    rig.current = r;
  }, []);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGl(webglAvailable());
  }, []);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => () => disposeSpriteCache(), []);
  useEffect(() => {
    if (gl === false) onUnavailable("This browser or device has no WebGL, so the 3D view can't run here.");
  }, [gl, onUnavailable]);
  useEffect(() => {
    if (error) onUnavailable(`The 3D map could not be built: ${error}`);
  }, [error, onUnavailable]);

  const sites = useMemo(() => meta.sites.map((s) => ({ name: s.name, x: s.u * frame.side, z: s.v * frame.side, r: s.r * frame.side * 1.6 })), [meta, frame]);
  const shots = useMemo(() => {
    const c = frame.side / 2;
    const mid: [number, number, number] = [c, 0, c];
    const sel = props.state.items.find((i) => i.id === props.selected) ?? null;
    return { mid, sel };
  }, [frame, props.state.items, props.selected]);

  const shot = useCallback(
    (p: CameraPreset): CameraShot | null => {
      const side = frame.side;
      const { mid, sel } = shots;
      if (p === "top") return orbitShot(mid, side * 1.12, 0.005, mapTurn);
      if (p === "iso") return orbitShot(mid, side * 1.12, 52, 35 + mapTurn);
      if (p === "perspective" || p === "reset") return orbitShot(mid, side * 1.08, 44, mapTurn);
      if (p.startsWith("site:")) {
        const s = sites.find((x) => x.name === p.slice(5));
        if (!s || !model) return null;
        return orbitShot([s.x, floorAt(model, s.x, s.z), s.z], 34, 50, mapTurn);
      }
      if (!sel || !model) return null;
      const s = frame.worldToScene([sel.x, sel.y]);
      const y = floorAt(model, s[0], s[2]) + (sel.lift ?? 0);
      if (p === "focus") return orbitShot([s[0], y, s[2]], 22, 45, mapTurn);
      if (p === "agent") {
        const [dx, dz] = frame.yawToDir(sel.yaw);
        const eye = y + (sel.lift && abilitySpec(sel.ability)?.mount ? 0 : EYE_HEIGHT_M);
        return { pos: [s[0] - dx * 0.4, eye, s[2] - dz * 0.4], target: [s[0] + dx * 6, eye, s[2] + dz * 6] };
      }
      return null;
    },
    [frame, shots, sites, model, mapTurn],
  );
  const go = useCallback(
    (p: CameraPreset) => {
      const s = shot(p);
      if (!s) return;
      setEyeOf(p === "agent" ? props.selected : null);
      rig.current?.goTo(s);
    },
    [shot, props.selected],
  );

  // keys: F focus, R reset, T top-down, Esc deselect / disarm
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "f") go("focus");
      else if (k === "r") go("reset");
      else if (k === "t") go("top");
      else if (k === "escape") {
        props.onSelect(null);
        props.onDisarm();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, props]);

  const ready = gl && model;
  const elevationKnown = MAPS_WITH_ELEVATION.includes(map);
  return (
    <div
      className="relative h-full w-full"
      style={{ background: model?.config.palette.sky ?? "#0B1120" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        // agents and abilities dragged from the lineup on the left
        e.preventDefault();
        try {
          const it = JSON.parse(e.dataTransfer.getData("text/plain")) as Armed;
          const d = it?.kind ? dropPick.current?.(e.clientX, e.clientY, it) : null;
          if (d) props.onPlace(it, d.at, d.lift, d.yaw);
        } catch {}
      }}
    >
      {ready ? (
        <GLBoundary onError={(m) => onUnavailable(`The 3D view stopped: ${m}`)}>
          <Canvas
            frameloop="demand"
            // the Hybrid palette is tuned without tone mapping (ACES crushes its dark slate floors)
            flat={settings.look === "hybrid"}
            shadows={settings.quality === "high"}
            dpr={settings.quality === "high" ? [1, 2] : 1}
            gl={{ antialias: settings.quality === "high", powerPreference: "high-performance", preserveDrawingBuffer: true }}
            camera={{ fov: 50, near: 0.1, far: frame.side * 6 }}
            onContextMenu={(e) => e.preventDefault()}
            className={`!touch-none ${props.hold || (props.tool === "move" && !props.armed) ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
            data-testid="board-3d-canvas"
          >
            <Scene {...props} model={model} frame={frame} settings={settings} setRig={setRig} initial={shot("reset")!} sites={sites} setDropPick={setDropPick} onSight={setSightReport} hideId={eyeOf !== null && eyeOf === props.selected ? eyeOf : null} />
          </Canvas>
        </GLBoundary>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[0.8125rem] text-[#94A3B8]">{gl === false ? "No WebGL in this browser" : "Building the 3D map…"}</div>
      )}
      {model && <Board3DToolbar sight={props.tool === "sight" ? sightReport : null} settings={settings} setSettings={setSettings} go={go} sites={sites.map((s) => s.name)} hasSelection={props.selected !== null} model={model} elevationKnown={elevationKnown} tool={props.tool} />}
    </div>
  );
}

function Scene({
  model,
  frame,
  settings,
  setRig,
  initial,
  sites,
  setDropPick,
  onSight,
  hideId,
  ...p
}: Board3DProps & {
  model: MapModel;
  frame: SceneFrame;
  settings: Board3DSettings;
  setRig: (r: RigApi | null) => void;
  initial: CameraShot;
  sites: { name: string; x: number; z: number; r: number }[];
  setDropPick: (f: DropPick | null) => void;
  onSight: (r: SightReport | null) => void;
  hideId: number | null;
}) {
  const { camera, gl, invalidate } = useThree();
  const env = useRef<THREE.Group>(null);
  const markers = useRef<THREE.Group>(null);
  const [hover, setHover] = useState<Hit | null>(null);
  const [sight, setSight] = useState<{ a: [number, number, number]; b: [number, number, number] | null } | null>(null);
  const drag = useRef<{ mode: "move" | "rotate" | "draw" | "click"; id?: number; sx: number; sy: number; last?: [number, number] } | null>(null);
  const live = useRef(p);
  useEffect(() => {
    live.current = p;
  });

  const ray = useMemo(() => new THREE.Raycaster(), []);
  const ndc = (e: PointerEvent) => {
    const r = gl.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };

  /** Marker under the pointer (tokens, rings, the turn handle). */
  const pickMarker = useCallback(
    (e: PointerEvent): { id: number; handle?: string } | null => {
      if (!markers.current) return null;
      ray.setFromCamera(ndc(e), camera);
      const hits = ray.intersectObjects(markers.current.children, true);
      // the turn handle wins over the token it sits next to
      const withPick = hits.filter((h) => h.object.userData.pick);
      const handle = withPick.find((h) => h.object.userData.pick.handle);
      const h = handle ?? withPick[0];
      return h ? h.object.userData.pick : null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [camera, ray],
  );

  /**
   * Floor spot under the pointer. A box top counts (you can stand on boxes); a wall or ledge
   * snaps to the nearest floor beside it, so nothing ends up inside a wall.
   */
  const pickGround = useCallback(
    (e: PointerEvent): Hit | null => {
      ray.setFromCamera(ndc(e), camera);
      const g = env.current;
      const targets = g ? (["floor", "cover", "deck", "wall", "ledge"].map((n) => g.getObjectByName(n)).filter(Boolean) as THREE.Object3D[]) : [];
      const hit = ray.intersectObjects(targets, false)[0];
      let x: number;
      let z: number;
      if (hit) {
        x = hit.point.x;
        z = hit.point.z;
        // box tops and stacked floors (bridges, heaven) are places to stand: keep the height as a lift
        if ((hit.object.name === "cover" || hit.object.name === "deck") && hit.face && hit.face.normal.y > 0.7) {
          const lift = hit.point.y - floorAt(model, x, z);
          return { x, z, lift: lift > 0.3 ? Math.round(lift * 100) / 100 : undefined };
        }
      } else {
        // off the model: use the reference floor plane
        const pt = new THREE.Vector3();
        if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt)) return null;
        x = pt.x;
        z = pt.z;
      }
      const s = snapToFloor(model, x, z, 4);
      return s ? { x: s[0], z: s[1] } : null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [camera, ray, model],
  );

  /**
   * Spot for something that goes on a wall (camera, sensor, tripwire). Clicking a wall puts it there
   * at the height clicked, clicking the top of a wall puts it at the top edge, and clicking the
   * floor puts it on the closest wall. With no wall near it falls back to the floor spot.
   */
  const pickMount = useCallback(
    (e: PointerEvent, spec: AbilitySpec): Hit | null => {
      const mount = spec.mount!;
      ray.setFromCamera(ndc(e), camera);
      const g = env.current;
      const targets = g ? (["floor", "cover", "deck", "wall", "ledge", "core"].map((n) => g.getObjectByName(n)).filter(Boolean) as THREE.Object3D[]) : [];
      const hit = ray.intersectObjects(targets, false)[0];
      if (!hit) return pickGround(e);
      const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
      if (n.dot(ray.ray.direction) > 0) n.negate();
      const flat = Math.hypot(n.x, n.z);
      const onFloor = hit.object.name === "floor" || hit.object.name === "deck";
      const side = !onFloor && flat > 0.7;
      const wire = spec.zones.map((z) => z.geo).find((g) => g.type === "wall" && g.wire);
      if (onFloor && wire?.type === "wall" && wire.length) {
        // a wire clicked on open floor runs across that spot, wall to wall
        const w = wireThrough(model, hit.point.x, floorAt(model, hit.point.x, hit.point.z) + ABILITY_HEIGHT_ESTIMATES.wire, hit.point.z, wire.length.v);
        if (w) return { x: w.x, z: w.z, lift: ABILITY_HEIGHT_ESTIMATES.wire, yaw: frame.dirToYaw(w.dir[0], w.dir[1]) };
      }
      const at = mountOnWall(model, hit.point.x, hit.point.z, side ? [n.x / flat, n.z / flat] : null);
      if (!at) return pickGround(e);
      const ground = floorAt(model, at.x, at.z);
      let y = onFloor ? ground + (wire ? ABILITY_HEIGHT_ESTIMATES.wire : MOUNT_HEIGHT_M) : hit.point.y;
      // a wire has to touch the wall, so it stays just under the top; everything else may sit on it
      y = Math.min(y, wire ? at.top - 0.15 : at.top);
      const lift = mount.height === "ground" ? undefined : Math.max(0.1, Math.round((y - ground) * 100) / 100);
      const s = mount.faces === "out" ? 1 : -1;
      return { x: at.x, z: at.z, lift, yaw: frame.dirToYaw(at.out[0] * s, at.out[1] * s) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [camera, ray, model, frame, pickGround],
  );
  /** Where an item would go at the pointer: on a wall for what goes on walls, else on the floor or a box. */
  const pickFor = useCallback(
    (e: PointerEvent, it: Pick<Item, "kind" | "ability"> | undefined): Hit | null => {
      const spec = it?.kind === "ability" ? abilitySpec(it.ability) : null;
      return spec?.mount ? pickMount(e, spec) : pickGround(e);
    },
    [pickMount, pickGround],
  );

  /** A left press turns the view unless the board needs it: a token under it, or a tool or something to place over the map. */
  const canOrbit = useCallback(
    (e: PointerEvent) => {
      const q = live.current;
      return q.hold || (q.tool === "move" && !q.armed) ? !pickMarker(e) : !pickGround(e);
    },
    [pickMarker, pickGround],
  );

  const world = (h: Hit): Vec2 => frame.sceneToWorld({ x: h.x, z: h.z });

  // test hook for the browser tests (development builds only): world point -> client pixels
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as unknown as { __board3d?: unknown };
    w.__board3d = {
      toScreen(x: number, y: number, above = 0) {
        const s = frame.worldToScene([x, y]);
        const v = new THREE.Vector3(s[0], floorAt(model, s[0], s[2]) + above, s[2]).project(camera);
        const r = gl.domElement.getBoundingClientRect();
        return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
      },
      memory: () => ({ ...gl.info.memory }),
      floorAt: (x: number, y: number) => {
        const s = frame.worldToScene([x, y]);
        return floorAt(model, s[0], s[2]);
      },
    };
    return () => {
      delete w.__board3d;
    };
  }, [frame, model, camera, gl]);
  useEffect(() => {
    setDropPick((clientX, clientY, it) => {
      const h = pickFor({ clientX, clientY } as PointerEvent, it);
      return h ? { at: frame.sceneToWorld({ x: h.x, z: h.z }), lift: h.lift, yaw: h.yaw } : null;
    });
    return () => setDropPick(null);
  }, [setDropPick, pickFor, frame]);

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => {
      const q = live.current;
      if (e.button !== 0 || e.shiftKey) return;
      const tool = q.hold ? "move" : q.tool;
      if (q.armed && !q.hold) {
        const h = pickFor(e, q.armed);
        if (!h) return; // off the map: the camera turns, the item stays in hand
        q.onPlace(q.armed, world(h), h.lift, h.yaw);
        q.onDisarm();
        setHover(null);
        return;
      }
      if (tool === "sight") {
        const m = pickMarker(e);
        const it = m ? q.state.items.find((i) => i.id === m.id) : null;
        let pt: [number, number, number] | null = null;
        if (it) {
          const s = frame.worldToScene([it.x, it.y]);
          pt = [s[0], floorAt(model, s[0], s[2]) + (it.lift ?? 0) + EYE_HEIGHT_M, s[2]];
        } else {
          const h = pickGround(e);
          if (h) pt = [h.x, floorAt(model, h.x, h.z) + (h.lift ?? 0) + EYE_HEIGHT_M, h.z];
        }
        if (pt) setSight((s) => (!s || s.b ? { a: pt!, b: null } : { a: s.a, b: pt }));
        return;
      }
      if (tool === "pen") {
        const h = pickGround(e);
        if (!h) return;
        el.setPointerCapture(e.pointerId);
        q.onStrokeStart(world(h));
        drag.current = { mode: "draw", sx: e.clientX, sy: e.clientY, last: [h.x, h.z] };
        return;
      }
      const m = pickMarker(e);
      if (m) {
        el.setPointerCapture(e.pointerId);
        q.onSelect(m.id);
        drag.current = { mode: m.handle === "rotate" ? "rotate" : "move", id: m.id, sx: e.clientX, sy: e.clientY };
        return;
      }
      drag.current = { mode: "click", sx: e.clientX, sy: e.clientY };
    };
    const move = (e: PointerEvent) => {
      const q = live.current;
      const d = drag.current;
      if (!d) {
        // off the map a drag turns the view with any tool: show it on the cursor
        const busy = !q.hold && (q.armed || q.tool !== "move");
        const h = busy && !e.buttons ? pickFor(e, q.armed ?? undefined) : null;
        el.style.cursor = busy && !e.buttons && !h ? "grab" : "";
        if (q.armed && !e.buttons) setHover(h);
        return;
      }
      if (d.mode === "draw") {
        const h = pickGround(e);
        if (!h || !d.last) return;
        // a point every 0.3 m keeps strokes light
        if (Math.hypot(h.x - d.last[0], h.z - d.last[1]) < 0.3) return;
        d.last = [h.x, h.z];
        q.onStrokeAdd(world(h));
      } else if (d.mode === "move" && d.id !== undefined) {
        if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
        const h = pickFor(e, q.state.items.find((i) => i.id === d.id));
        if (h) q.onMove(d.id, world(h), h.lift, h.yaw);
      } else if (d.mode === "rotate" && d.id !== undefined) {
        const it = q.state.items.find((i) => i.id === d.id);
        const h = pickGround(e);
        if (!it || !h) return;
        const s = frame.worldToScene([it.x, it.y]);
        const dx = h.x - s[0];
        const dz = h.z - s[2];
        if (Math.hypot(dx, dz) < 0.3) return;
        q.onYaw(d.id, frame.dirToYaw(dx, dz));
      }
    };
    const up = (e: PointerEvent) => {
      const d = drag.current;
      drag.current = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (d?.mode === "click" && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) live.current.onSelect(null);
    };
    const leave = () => setHover(null);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointerleave", leave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, pickGround, pickFor, pickMarker, frame, model]);

  // any change to the plan or the view settings redraws once
  useEffect(() => invalidate(), [p.state, p.selected, p.armed, hover, sight, settings, invalidate]);

  const items = p.state.items;
  const color = p.colorOf;
  const groundY = (it: Item) => {
    const s = frame.worldToScene([it.x, it.y]);
    return { x: s[0], z: s[2], y: floorAt(model, s[0], s[2]) + (it.lift ?? 0) };
  };

  // ghost of what the armed item would do at the pointer
  let ghost: ReactNode = null;
  if (p.armed && hover && !p.hold) {
    const at = world(hover);
    const cast = p.resolve(p.armed, at);
    const place = { ...cast, yaw: hover.yaw ?? cast.yaw, lift: cast.x === at[0] && cast.y === at[1] ? hover.lift : undefined };
    const spec = p.armed.kind === "ability" ? abilitySpec(p.armed.ability) : null;
    const caster = p.casterFor(p.armed);
    const bad = spec ? issues3D(spec, place, caster, model, frame).length > 0 : !standable(model, hover.x, hover.z) && !hover.lift;
    const s = frame.worldToScene([place.x, place.y]);
    ghost = (
      <group>
        {spec && settings.abilities && <AbilityFootprint3D spec={spec} place={place} model={model} frame={frame} color={color(p.armed.team)} variant={bad ? "invalid" : "ghost"} />}
        {spec && caster && <CastGuides spec={spec} caster={caster} place={place} model={model} frame={frame} />}
        <mesh position={[s[0], floorAt(model, s[0], s[2]) + (hover.lift ?? 0) + 0.08, s[2]]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.45, 0.7, 32]} />
          <meshBasicMaterial color={bad ? "#F87171" : color(p.armed.team)} transparent opacity={0.8} depthWrite={false} />
        </mesh>
      </group>
    );
  }

  const selItem = items.find((i) => i.id === p.selected) ?? null;
  const selSpec = selItem?.kind === "ability" ? abilitySpec(selItem.ability) : null;
  const selCaster = selItem && selSpec ? p.casterFor(selItem) : null;
  const shownSight = p.tool === "sight" ? sight : null;
  const hybrid = settings.look === "hybrid";
  const calloutsAt = useMemo(() => (settings.callouts ? anchoredCallouts(p.map, frame.side, p.meta.callouts ?? []) : []).map((c) => ({ name: c.name, x: c.u * frame.side, z: c.v * frame.side })), [settings.callouts, p.map, p.meta.callouts, frame.side]);
  const sightRes: SightResult | null = useMemo(() => (shownSight?.b ? lineOfSight(model, shownSight.a, shownSight.b) : null), [model, shownSight]);
  useEffect(() => onSight(sightRes ? { clear: sightRes.clear, distance: sightRes.distance, blockedAt: sightRes.clear ? null : sightRes.t * sightRes.distance } : null), [sightRes, onSight]);

  return (
    <>
      <color attach="background" args={[hybrid ? HYBRID.bg : model.config.palette.sky]} />
      <fog attach="fog" args={[hybrid ? HYBRID.bg : model.config.palette.sky, model.side * 1.4, model.side * 3.2]} />
      <CameraRig onReady={setRig} initial={initial} side={model.side} canOrbit={canOrbit} />
      <hemisphereLight args={hybrid ? [HYBRID.hemi[0], HYBRID.hemi[1], HYBRID.hemi[2]] : ["#DCE6F5", "#3A342C", 1.35]} />
      <ambientLight intensity={0.18} />
      <directionalLight
        position={[model.side * -0.1, model.side * 0.75, model.side * 0.05]}
        target-position={[model.side / 2, 0, model.side / 2]}
        intensity={hybrid ? HYBRID.sun : 1.05}
        color={hybrid ? "#F1F5FF" : model.config.palette.sun}
        castShadow={settings.quality === "high"}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-model.side * 0.75}
        shadow-camera-right={model.side * 0.75}
        shadow-camera-top={model.side * 0.75}
        shadow-camera-bottom={-model.side * 0.75}
        shadow-camera-far={model.side * 3}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <group ref={env}>
        {hybrid ? (
          <HybridEnvironment
            model={model}
            sites={sites}
            callouts={calloutsAt}
            settings={{ cut: settings.walls === "cutaway" ? 2.6 : null, roofs: settings.roofs, xray: settings.xray, level: settings.level, grid: settings.grid, callouts: settings.callouts, shadows: settings.quality === "high", wallOpacity: settings.wallOpacity }}
          />
        ) : (
          <MapEnvironment
            model={model}
            sites={sites}
            callouts={calloutsAt}
            settings={{ walls: settings.walls, wallOpacity: settings.wallOpacity, grid: settings.grid, callouts: settings.callouts, shadows: settings.quality === "high" }}
          />
        )}
      </group>
      <Drawing3D strokes={p.state.strokes} model={model} frame={frame} />
      {settings.vision &&
        items
          .filter((i) => i.kind === "agent" && i.vision)
          .map((i) => {
            const g = groundY(i);
            const [dx, dz] = frame.yawToDir(i.yaw);
            return <Vision3D key={`v${i.id}`} x={g.x} z={g.z} heading={dirToHeading(dx, dz)} fov={AGENT_FOV} eyeY={g.y + EYE_HEIGHT_M} color={color(i.team)} model={model} />;
          })}
      {settings.abilities &&
        items
          .filter((i) => i.kind === "ability")
          .map((i) => {
            const spec = abilitySpec(i.ability);
            if (!spec) return null;
            const bad = issues3D(spec, i, p.casterFor(i), model, frame).length > 0;
            return <AbilityFootprint3D key={`a${i.id}`} spec={spec} place={i} model={model} frame={frame} color={color(i.team)} variant={bad ? "invalid" : "placed"} />;
          })}
      {selItem && selSpec && selCaster && <CastGuides spec={selSpec} caster={selCaster} place={selItem} model={model} frame={frame} />}
      <group ref={markers}>
        {items.map((it) => {
          if (it.id === hideId) return null;
          const g = groundY(it);
          const spec = it.kind === "ability" ? abilitySpec(it.ability) : null;
          const directional = it.kind === "agent" || (spec?.zones.some((z) => z.geo.type !== "circle" && z.geo.type !== "sight" && z.geo.type !== "global") ?? false);
          return (
            <ItemMarker
              key={it.id}
              id={it.id}
              x={g.x}
              y={g.y}
              z={g.z}
              rotY={frame.yawToRotY(it.yaw)}
              color={color(it.team)}
              src={it.kind === "agent" ? p.agentIcon(it.agent) : p.abilityIcon(it.ability)}
              kind={it.kind}
              selected={it.id === p.selected}
              mounted={!!spec?.mount && spec.mount.height === "any" && !!it.lift}
              invalid={spec ? issues3D(spec, it, p.casterFor(it), model, frame).length > 0 : false}
              directional={directional}
              label={settings.agentLabels && it.kind === "agent" ? title(it.agent) : null}
            />
          );
        })}
      </group>
      {ghost}
      {shownSight && <SightLine a={shownSight.a} b={shownSight.b} res={sightRes} />}
    </>
  );
}

function SightLine({ a, b, res }: { a: [number, number, number]; b: [number, number, number] | null; res: SightResult | null }) {
  const hit = b && res && !res.clear ? a.map((v, i) => v + (b[i] - v) * res.t) : null;
  // clear part of the line solid, the part behind the first obstacle faint
  const geos = useMemo(() => {
    if (!b) return [];
    const end = hit ?? b;
    const tube = (p: number[], q: number[]) => new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...p), new THREE.Vector3(...q)), 1, 0.09, 6, false);
    return hit ? [tube(a, end), tube(end, b)] : [tube(a, end)];
  }, [a, b, hit]);
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  const col = !res ? "#F8FAFC" : res.clear ? "#4ADE80" : "#F87171";
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} renderOrder={7}>
          <meshBasicMaterial color={i === 0 ? (res?.clear ? "#4ADE80" : "#F8FAFC") : "#F87171"} transparent opacity={i === 0 ? 0.95 : 0.45} depthTest={false} />
        </mesh>
      ))}
      {[a, b].filter(Boolean).map((q, i) => (
        <mesh key={i} position={q as [number, number, number]} renderOrder={7}>
          <sphereGeometry args={[0.22, 14, 10]} />
          <meshBasicMaterial color={col} depthTest={false} />
        </mesh>
      ))}
      {hit && (
        <mesh position={hit as [number, number, number]} renderOrder={7}>
          <octahedronGeometry args={[0.35]} />
          <meshBasicMaterial color="#F87171" depthTest={false} />
        </mesh>
      )}
    </group>
  );
}

/** Why a placement can't happen, on the 3D model (range from the caster, needs floor to land on). */
export function issues3D(spec: AbilitySpec, place: Placement & { lift?: number }, caster: Item | null, model: MapModel, frame: SceneFrame): string[] {
  const out: string[] = [];
  if (caster && spec.cast.range) {
    const d = Math.hypot(place.x - caster.x, place.y - caster.y) / UU_PER_METER;
    if (d > spec.cast.range.v + 1e-6) out.push(`${d.toFixed(1)} m from ${title(caster.agent)}, beyond its ${spec.cast.range.v} m range`);
  }
  const wire = wireOf(spec, place, model, frame);
  if (wire && !wire.ok) out.push("Needs something solid at both ends, close enough for the wire to reach");
  if (spec.cast.surface === "horizontal") {
    const s = frame.worldToScene([place.x, place.y]);
    const c = cellOf(model, s[0], s[2]);
    if (c === null || (model.kind[c] !== FLOOR && model.kind[c] !== COVER)) out.push("Needs floor to land on; this spot is a wall or off the map");
  }
  return out;
}
