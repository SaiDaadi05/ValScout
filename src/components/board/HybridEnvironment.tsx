"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { floorAt } from "@/lib/board3d/collision";
import { rotatingDoorSegment } from "@/lib/board3d/detail";
import { slopeCells, vectorize } from "@/lib/board3d/vector";
import { COVER, FLOOR, type DoorSpec, type LinkSpec, type MapModel, type MechState, type PanelSpec, type PropSpec } from "@/lib/board3d/types";
import { gridGeometry, type SiteTint } from "./meshes";
import { HYBRID, TriBuilder, floorShadeTexture, hybridMaterial, hybridUniforms, levelEdges, linesOf, roofGeometry, wallGeometry } from "./hybridMeshes";
import { CalloutLabel } from "./MapEnvironment";

export interface HybridSettings {
  /** section height for walls (m above their floor); null = full height */
  cut: number | null;
  roofs: "ghost" | "hidden" | "solid";
  xray: boolean;
  level: "all" | "upper" | "ground";
  grid: boolean;
  callouts: boolean;
  shadows: boolean;
  wallOpacity: number;
}

const col = (h: string) => new THREE.Color(h);

/**
 * The map in the Hybrid look. Meshes named floor / wall / cover / ledge are what the board picks
 * against; everything else (roofs, mechanics, outlines) is decoration. Built from the same MapModel
 * as collision and sight lines, so what you see is what blocks.
 */
export function HybridEnvironment({ model, sites, callouts, settings }: { model: MapModel; sites: SiteTint[]; callouts: { name: string; x: number; z: number }[]; settings: HybridSettings }) {
  const vec = useMemo(() => vectorize(model), [model]);
  const detail = model.config.detail;
  const mech = model.mech ?? { doors: "closed", rotation: 0 };
  const cut = settings.cut;
  const invalidate = useThree((s) => s.invalidate);

  const shade = useMemo(() => floorShadeTexture(model, sites, model.config.palette.site), [model, sites]);
  const mats = useMemo(() => {
    const floor = hybridMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: shade }), { floorUv: true });
    const riser = hybridMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    const side = hybridMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { xray: true });
    const top = hybridMaterial(new THREE.MeshStandardMaterial({ color: HYBRID.massTop, roughness: 0.8 }), { xray: true });
    // solid masses: the cut top is the same flat colour as a wall top, the ground under a mass the wall colour
    // (no hatching or dark holes), so blocks read as solid
    const poche = hybridMaterial(new THREE.MeshStandardMaterial({ color: HYBRID.massTop, roughness: 0.8 }), { xray: true });
    const ground = hybridMaterial(new THREE.MeshStandardMaterial({ color: HYBRID.mass, roughness: 1 }));
    const box = hybridMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    return { floor, riser, side, top, poche, ground, box };
  }, [shade]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  useEffect(() => () => shade.dispose(), [shade]);
  useEffect(() => {
    hybridUniforms.uSide.value = model.side;
    hybridUniforms.uIso.value = settings.level === "upper" ? 1 : settings.level === "ground" ? 2 : 0;
    invalidate();
  }, [model.side, settings.level, invalidate]);

  // ---- floor: base slab + raised levels (stairs come out as treads)
  const floor = useMemo(() => {
    const b = new TriBuilder();
    const span = Math.max(1.5, ...vec.floor.map((p) => p.y1 - vec.base));
    const c = (y: number) => (y >= 0 ? col(HYBRID.floor).lerp(col(HYBRID.floorHi), Math.min(1, y / span)) : col(HYBRID.floor).lerp(col(HYBRID.floorLo), Math.min(1, -y / 2)));
    for (const p of vec.slab) b.cap(p, vec.base, c(vec.base), vec.base);
    for (const p of vec.floor) {
      // risers a little darker than the floor they lead up to, so ramps read as gentle terraces
      b.sidesOf(p.poly, p.y0, p.y1, c(p.y1).multiplyScalar(0.82), p.y1);
      b.cap(p.poly, p.y1, c(p.y1), p.y1);
    }
    // gentle ramps between areas: a smooth surface on the grid corners
    const slope = slopeCells(model);
    const n = model.n;
    const cs = model.cell;
    // simplified maps: the surface also runs under the walls beside a slope, so its corners count those cells
    const corner = model.config.detail?.simplify ? slopeCorners(model, slope) : model.corner;
    const V = (cx: number, cz: number) => new THREE.Vector3(cx * cs, corner[cz * (n + 1) + cx], cz * cs);
    for (let i = 0; i < n * n; i++) {
      if (!slope[i]) continue;
      const x = i % n;
      const z = (i / n) | 0;
      const p00 = V(x, z), p10 = V(x + 1, z), p01 = V(x, z + 1), p11 = V(x + 1, z + 1);
      const f = corner === model.corner ? model.floor[i] : (p00.y + p10.y + p01.y + p11.y) / 4;
      b.slopeTri(p00, p01, p11, c(f), f);
      b.slopeTri(p00, p11, p10, c(f), f);
    }
    return b.build();
  }, [vec, model]);
  const elev = useMemo(() => levelEdges(vec.floor, (x, z) => floorAt(model, x, z)), [vec, model]);

  // ---- walls: traced masses + authored walls with real openings
  const walls = useMemo(() => {
    const b = new TriBuilder();
    const side = col(HYBRID.wall);
    const top = col(HYBRID.massTop);
    for (const p of vec.wall) b.prism(p, side, top, { cut });
    for (const w of detail?.walls ?? []) {
      const y = floorAt(model, (w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2);
      const g = wallGeometry(w, Math.min(y, floorAt(model, w.a[0], w.a[1])), cut);
      b.addGeometry(g, side, y + (w.y0 ?? 0));
      g.dispose();
    }
    return b.build();
  }, [vec, detail, model, cut]);
  // poché: the inside of thick masses, filled at the section height (a plain roof when walls are full height)
  const simplify = !!model.config.detail?.simplify;
  const core = useMemo(() => {
    const b = new TriBuilder();
    for (const p of vec.core) {
      const y = cut !== null ? Math.min(p.y1, (p.cb ?? p.y0) + cut) : p.y1;
      b.cap(p.poly, y - 0.01, col(HYBRID.massTop), p.y0);
      // simplified maps draw no separate wall shells, so the mass carries its own sides
      if (simplify) b.sidesOf(p.poly, p.y0, y - 0.01, col(HYBRID.wall), p.y0);
    }
    return b.build();
  }, [vec, cut, simplify]);

  // the same fill at ground level: where the x-ray fades a mass, or two masses meet at different
  // heights, you look down on its footprint instead of a black hole
  const footprint = useMemo(() => {
    const b = new TriBuilder();
    for (const p of vec.footprint) b.cap(p, vec.base - 0.02, col(HYBRID.massTop), vec.base);
    return b.build();
  }, [vec]);
  useEffect(() => () => footprint.dispose(), [footprint]);

  // ---- cover and ledges
  const cover = useMemo(() => {
    const b = new TriBuilder();
    for (const p of vec.cover) b.prism(p, col(HYBRID.box), col(HYBRID.boxTop), { bottom: p.y0 > 0.2 });
    // shaped pieces (a truck with a tall back and a low hood): their side profile extruded across their depth
    for (const bx of detail?.boxes ?? []) {
      if (!bx.profile) continue;
      const pr = bx.profile;
      const shape = new THREE.Shape();
      shape.moveTo(-bx.w / 2, 0);
      shape.lineTo(bx.w / 2, 0);
      for (let k = pr.length - 1; k >= 0; k--) shape.lineTo((pr[k][0] - 0.5) * bx.w, pr[k][1]);
      const g = new THREE.ExtrudeGeometry(shape, { depth: bx.d, bevelEnabled: false });
      const y = floorAt(model, bx.c[0], bx.c[1]) + (bx.y0 ?? 0);
      g.translate(0, 0, -bx.d / 2);
      g.rotateY((-(bx.rot ?? 0) * Math.PI) / 180);
      g.translate(bx.c[0], y, bx.c[1]);
      b.addGeometry(g, col(HYBRID.box), y);
      g.dispose();
    }
    return b.build();
  }, [vec, detail, model]);
  const ledge = useMemo(() => {
    const b = new TriBuilder();
    for (const p of vec.ledge) b.prism(p, col(HYBRID.ledge), col(HYBRID.boxTop));
    return b.build();
  }, [vec]);
  const coverLines = useMemo(() => linesOf(cover), [cover]);
  const ledgeLines = useMemo(() => linesOf(ledge), [ledge]);

  // ---- decks: walkable slabs stacked over another floor, with real space underneath
  const decks = useMemo(() => {
    if (!detail?.decks?.length) return null;
    const b = new TriBuilder();
    for (const d of detail.decks) {
      const poly = d.poly ?? [
        [d.rect![0], d.rect![1]],
        [d.rect![2], d.rect![1]],
        [d.rect![2], d.rect![3]],
        [d.rect![0], d.rect![3]],
      ];
      const p = { poly: { outer: poly as [number, number][], holes: [] }, y0: d.y - (d.t ?? 0.4), y1: d.y };
      b.prism(p, col(HYBRID.riser), col(HYBRID.floor).lerp(col(HYBRID.floorHi), Math.min(1, d.y / 5)), { bottom: true, level: d.y });
    }
    return b.build();
  }, [detail]);
  const deckLines = useMemo(() => (decks ? linesOf(decks) : null), [decks]);
  useEffect(() => () => decks?.dispose(), [decks]);
  useEffect(() => () => deckLines?.dispose(), [deckLines]);

  // ---- roofs (ghost by default so interiors stay readable)
  const roofs = useMemo(() => {
    if (settings.roofs === "hidden" || !detail?.roofs?.length) return null;
    const b = new TriBuilder();
    for (const r of detail.roofs) for (const g of roofGeometry(r)) {
      b.addGeometry(g, col(HYBRID.massTop), r.y, true);
      g.dispose();
    }
    return b.build();
  }, [detail, settings.roofs]);
  const roofLines = useMemo(() => (roofs ? linesOf(roofs, 30) : null), [roofs]);

  const grid = useMemo(() => (settings.grid ? gridGeometry(model, 5) : null), [model, settings.grid]);
  useEffect(() => () => floor.dispose(), [floor]);
  useEffect(() => () => elev.dispose(), [elev]);
  useEffect(() => () => walls.dispose(), [walls]);
  useEffect(() => () => core.dispose(), [core]);
  useEffect(() => () => cover.dispose(), [cover]);
  useEffect(() => () => ledge.dispose(), [ledge]);
  useEffect(() => () => coverLines.dispose(), [coverLines]);
  useEffect(() => () => ledgeLines.dispose(), [ledgeLines]);
  useEffect(() => () => roofs?.dispose(), [roofs]);
  useEffect(() => () => roofLines?.dispose(), [roofLines]);
  useEffect(() => () => grid?.dispose(), [grid]);

  // x-ray: fade walls between the camera and the ground point at the centre of the view
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  useFrame(({ camera }) => {
    if (!settings.xray) {
      hybridUniforms.uR.value = 0;
      return;
    }
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, p)) {
      hybridUniforms.uR.value = 0;
      return;
    }
    p.y = floorAt(model, p.x, p.z) + 0.3;
    hybridUniforms.uFocus.value.copy(p);
    const d = camera.position.distanceTo(p);
    // looking straight down nothing is in the way; the fade only matters at an angle
    const tilt = 1 - Math.abs(camera.getWorldDirection(new THREE.Vector3()).y);
    hybridUniforms.uR.value = tilt > 0.15 ? Math.max(4, Math.min(16, d * 0.18)) : 0;
  });

  const seeThrough = settings.wallOpacity < 0.99;
  const wallMats = useMemo(() => {
    for (const m of [mats.side, mats.top, mats.poche]) {
      m.transparent = seeThrough;
      m.opacity = settings.wallOpacity;
      m.depthWrite = !seeThrough;
      m.needsUpdate = true;
    }
    return [mats.side, mats.top];
  }, [mats, seeThrough, settings.wallOpacity]);

  return (
    <group>
      <mesh geometry={floor} material={[mats.riser, mats.floor]} receiveShadow castShadow={settings.shadows} name="floor" />
      {/* simplified maps draw no outline along raised floors: the level change reads from the shading */}
      {!model.config.detail?.simplify && (
        <lineSegments geometry={elev} renderOrder={2}>
          <lineBasicMaterial color={HYBRID.elevEdges} transparent opacity={0.7} depthWrite={false} />
        </lineSegments>
      )}
      <mesh geometry={walls} material={wallMats} castShadow={settings.shadows && !seeThrough} receiveShadow name="wall" renderOrder={seeThrough ? 2 : 0} />
      <mesh geometry={core} material={[mats.side, cut !== null ? mats.poche : mats.top]} receiveShadow name="core" />
      <mesh geometry={footprint} material={[mats.ground, mats.ground]} />
      <mesh geometry={cover} material={[mats.box, mats.box]} castShadow={settings.shadows} receiveShadow name="cover" />
      <lineSegments geometry={coverLines} renderOrder={1}>
        <lineBasicMaterial color={HYBRID.edges} transparent opacity={0.35} depthWrite={false} />
      </lineSegments>
      <mesh geometry={ledge} material={[mats.box, mats.box]} castShadow={settings.shadows} receiveShadow name="ledge" />
      <lineSegments geometry={ledgeLines} renderOrder={1}>
        <lineBasicMaterial color={HYBRID.edges} transparent opacity={0.3} depthWrite={false} />
      </lineSegments>
      {decks && <mesh geometry={decks} material={[mats.side, mats.floor]} castShadow={settings.shadows} receiveShadow name="deck" />}
      {deckLines && (
        <lineSegments geometry={deckLines} renderOrder={2}>
          <lineBasicMaterial color={HYBRID.elevEdges} transparent opacity={0.7} depthWrite={false} />
        </lineSegments>
      )}
      {roofs && (
        <mesh geometry={roofs} renderOrder={3}>
          {settings.roofs === "ghost" ? <meshStandardMaterial color={HYBRID.massTop} transparent opacity={0.1} depthWrite={false} side={THREE.DoubleSide} /> : <meshStandardMaterial color="#7C8798" roughness={0.9} side={THREE.DoubleSide} />}
        </mesh>
      )}
      {roofLines && (
        <lineSegments geometry={roofLines} renderOrder={3}>
          <lineBasicMaterial color={HYBRID.edges} transparent opacity={settings.roofs === "ghost" ? 0.5 : 0.35} depthWrite={false} />
        </lineSegments>
      )}
      {detail && <Mechanics model={model} mech={mech} doors={model.doors ?? detail.doors ?? []} panels={model.panels ?? detail.panels ?? []} links={detail.links ?? []} props={detail.props ?? []} />}
      {grid && (
        <lineSegments geometry={grid}>
          <lineBasicMaterial color="#94A3B8" transparent opacity={0.18} depthWrite={false} />
        </lineSegments>
      )}
      {settings.callouts && callouts.map((co) => <CalloutLabel key={co.name} name={co.name} x={co.x} z={co.z} y={floorAt(model, co.x, co.z) + 2.2} />)}
    </group>
  );
}

/** Doors, breakable panels, glass, ropes, drops and teleporters, drawn in the mechanics colour and in their current state. */
function Mechanics({ model, mech, doors, panels, links, props }: { model: MapModel; mech: MechState; doors: DoorSpec[]; panels: PanelSpec[]; links: LinkSpec[]; props: PropSpec[] }) {
  const group = useMemo(() => {
    const g = new THREE.Group();
    const acc = HYBRID.mech;
    const accent = new THREE.MeshStandardMaterial({ color: acc, emissive: acc, emissiveIntensity: 0.25, roughness: 0.5 });
    const metal = new THREE.MeshStandardMaterial({ color: "#5B6472", metalness: 0.3, roughness: 0.55 });
    const basic = (o: number) => new THREE.MeshBasicMaterial({ color: acc, transparent: o < 1, opacity: o, side: THREE.DoubleSide, depthWrite: o >= 1 });
    const at = (x: number, z: number) => floorAt(model, x, z);
    for (const dr of doors) {
      if ((dr.type === "shutter" || dr.type === "auto") && dr.a && dr.b) {
        const dx = dr.b[0] - dr.a[0];
        const dz = dr.b[1] - dr.a[1];
        const L = Math.hypot(dx, dz);
        const grp = new THREE.Group();
        const cx = (dr.a[0] + dr.b[0]) / 2;
        const cz = (dr.a[1] + dr.b[1]) / 2;
        grp.position.set(cx, (dr.y0 ?? 0) + Math.min(at(dr.a[0], dr.a[1]), at(dr.b[0], dr.b[1])), cz);
        grp.rotation.y = -Math.atan2(dz, dx);
        const state = dr.type === "auto" ? "closed" : mech.doors;
        const housing = new THREE.Mesh(new THREE.BoxGeometry(L + 0.4, 0.45, 0.7), metal);
        housing.position.y = dr.h + 0.22;
        grp.add(housing);
        if (state === "closed") {
          const p = new THREE.Mesh(new THREE.BoxGeometry(L, dr.h, 0.18), metal);
          p.position.y = dr.h / 2;
          p.castShadow = true;
          grp.add(p);
          for (let i = 1; i <= 4; i++) {
            const s = new THREE.Mesh(new THREE.BoxGeometry(L * 0.55, 0.07, 0.22), accent);
            s.position.y = (dr.h * i) / 5;
            grp.add(s);
          }
        } else {
          const th = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.9), basic(0.35));
          th.rotation.x = -Math.PI / 2;
          th.position.y = 0.03;
          grp.add(th);
          if (state === "destroyed") {
            const dash = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, dr.h, 0.2)), new THREE.LineDashedMaterial({ color: acc, dashSize: 0.3, gapSize: 0.2 }));
            dash.position.y = dr.h / 2;
            dash.computeLineDistances();
            grp.add(dash);
          }
        }
        g.add(grp);
      } else if (dr.type === "rotating" && dr.pivot && dr.w) {
        const y = at(dr.pivot[0], dr.pivot[1]);
        const r = dr.w / 2;
        const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r + 0.06, 96), basic(0.55));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(dr.pivot[0], y + 0.04, dr.pivot[1]);
        g.add(ring);
        const [a, b] = rotatingDoorSegment(dr.pivot, dr.w, dr.axis, mech.rotation);
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const body = new THREE.Mesh(new THREE.BoxGeometry(L, dr.h, dr.t ?? 0.5), new THREE.MeshStandardMaterial({ color: "#5E6B7A", roughness: 0.7 }));
        body.position.set(dr.pivot[0], y + dr.h / 2, dr.pivot[1]);
        body.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
        body.castShadow = true;
        g.add(body);
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: acc }));
        e.position.copy(body.position);
        e.rotation.copy(body.rotation);
        g.add(e);
        const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, dr.h + 1.2, 8), accent);
        axis.position.set(dr.pivot[0], y + (dr.h + 1.2) / 2, dr.pivot[1]);
        g.add(axis);
      }
    }
    for (const p of panels) {
      const dx = p.b[0] - p.a[0];
      const dz = p.b[1] - p.a[1];
      const L = Math.hypot(dx, dz);
      const grp = new THREE.Group();
      grp.position.set((p.a[0] + p.b[0]) / 2, at(p.a[0], p.a[1]) + (p.y0 ?? 0), (p.a[1] + p.b[1]) / 2);
      grp.rotation.y = -Math.atan2(dz, dx);
      if (p.type === "glass") {
        const m = new THREE.Mesh(new THREE.BoxGeometry(L, p.h, 0.06), new THREE.MeshStandardMaterial({ color: "#BFE6FF", transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false }));
        m.position.y = p.h / 2;
        grp.add(m);
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: acc }));
        e.position.y = p.h / 2;
        grp.add(e);
      } else if (mech.doors !== "destroyed") {
        const m = new THREE.Mesh(new THREE.BoxGeometry(L, p.h, 0.5), new THREE.MeshStandardMaterial({ color: "#7D8796", roughness: 0.8 }));
        m.position.y = p.h / 2;
        grp.add(m);
        const band = new THREE.Mesh(new THREE.BoxGeometry(L + 0.04, 0.12, 0.54), accent);
        band.position.y = p.h - 0.2;
        grp.add(band);
      } else {
        const dash = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, p.h, 0.5)), new THREE.LineDashedMaterial({ color: acc, dashSize: 0.3, gapSize: 0.2 }));
        dash.position.y = p.h / 2;
        dash.computeLineDistances();
        grp.add(dash);
      }
      g.add(grp);
    }
    const lm = new THREE.LineBasicMaterial({ color: acc, transparent: true, opacity: 0.9 });
    for (const l of links) {
      const y = at(l.a[0], l.a[1]);
      if (l.type === "rope") {
        const H = l.h ?? 5;
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(l.a[0], y, l.a[1]), new THREE.Vector3(l.a[0], y + H, l.a[1])]), lm));
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.6, 12), basic(1));
        cap.position.set(l.a[0], y + H, l.a[1]);
        g.add(cap);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 24), basic(1));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(l.a[0], y + 0.04, l.a[1]);
        g.add(ring);
      } else if (l.type === "drop") {
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.6, 40), basic(1));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(l.a[0], y + 0.05, l.a[1]);
        g.add(ring);
        const ar = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 12), basic(1));
        ar.rotation.x = Math.PI;
        ar.position.set(l.a[0], y + 2, l.a[1]);
        g.add(ar);
        if (l.b) {
          // an edge you can drop (or fall) off, drawn along the floor from a to b
          const yb = at(l.b[0], l.b[1]);
          const edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(l.a[0], y + 0.08, l.a[1]), new THREE.Vector3(l.b[0], yb + 0.08, l.b[1])]), new THREE.LineDashedMaterial({ color: acc, dashSize: 0.6, gapSize: 0.4 }));
          edge.computeLineDistances();
          g.add(edge);
        }
      } else if (l.type === "teleporter") {
        const portal = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.16, 10, 40), basic(1));
        portal.position.set(l.a[0], y + 1.6, l.a[1]);
        g.add(portal);
      } else if (l.type === "zipline" && l.b) {
        const yb = at(l.b[0], l.b[1]);
        const a = new THREE.Vector3(l.a[0], l.y0 ?? y + 3.2, l.a[1]);
        const b = new THREE.Vector3(l.b[0], l.y1 ?? yb + 3.2, l.b[1]);
        // a negative h on a zipline is the cable's sag below its lower end (it runs under a floor)
        const sag = (l.h ?? 0) < 0 ? -(l.h ?? 0) : 0;
        const pts = sag ? new THREE.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).setY(Math.min(a.y, b.y) - 2 * sag), b).getPoints(40) : [a, b];
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: acc, dashSize: 1.2, gapSize: 0.8 }));
        line.computeLineDistances();
        g.add(line);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 12), basic(1));
        const p0 = pts[Math.max(0, pts.length - 3)];
        tip.position.copy(pts[pts.length - 1]);
        tip.lookAt(p0);
        tip.rotateX(-Math.PI / 2);
        g.add(tip);
      }
    }
    const wood = new THREE.MeshStandardMaterial({ color: HYBRID.box, roughness: 0.8 });
    for (const p of props) {
      const y = at(p.c[0], p.c[1]);
      if (p.type === "boat") {
        const L = p.len ?? 6;
        const s = new THREE.Shape();
        s.moveTo(-L / 2, 0);
        s.quadraticCurveTo(-L / 4, 0.75, 0, 0.75);
        s.quadraticCurveTo(L / 4, 0.75, L / 2, 0);
        s.quadraticCurveTo(L / 4, -0.75, 0, -0.75);
        s.quadraticCurveTo(-L / 4, -0.75, -L / 2, 0);
        const geo = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 2 });
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, wood);
        m.position.set(p.c[0], y + (p.h ?? 0.15), p.c[1]);
        m.rotation.y = (-(p.rot ?? 0) * Math.PI) / 180;
        g.add(m);
      } else if (p.type === "table") {
        const h = p.h ?? 0.9;
        const t = new THREE.Mesh(new THREE.BoxGeometry(p.w ?? 1, 0.08, p.d ?? 2), wood);
        t.position.set(p.c[0], y + h, p.c[1]);
        g.add(t);
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.3), basic(1));
        sw.position.set(p.c[0], y + h + 0.1, p.c[1]);
        g.add(sw);
      }
    }
    return g;
  }, [model, mech, doors, panels, links, props]);
  useEffect(
    () => () =>
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
        else mm?.dispose();
      }),
    [group],
  );
  return <primitive object={group} />;
}

/** grid-corner heights of the smooth surface, averaged over the walkable and sloped cells around each corner */
function slopeCorners(m: MapModel, slope: Uint8Array): Float32Array {
  const n = m.n;
  const out = new Float32Array((n + 1) * (n + 1));
  // a wall cell under the surface takes the height of the walkable cells next to it (its own floor value
  // belongs to the mass and can be far off)
  const f = new Float32Array(m.floor);
  const known = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) if (m.kind[i] === FLOOR || m.kind[i] === COVER) known[i] = 1;
  for (let pass = 0; pass < 3; pass++) {
    const set: [number, number][] = [];
    for (let i = 0; i < n * n; i++) {
      if (known[i] || !slope[i]) continue;
      const x = i % n;
      let s = 0;
      let c = 0;
      for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n])
        if (j >= 0 && j < n * n && known[j]) {
          s += f[j];
          c++;
        }
      if (c) set.push([i, s / c]);
    }
    for (const [i, v] of set) {
      f[i] = v;
      known[i] = 1;
    }
  }
  for (let cy = 0; cy <= n; cy++)
    for (let cx = 0; cx <= n; cx++) {
      let s = 0;
      let c = 0;
      for (const [x, y] of [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]) {
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const i = y * n + x;
        if (known[i]) {
          s += f[i];
          c++;
        }
      }
      out[cy * (n + 1) + cx] = c ? s / c : m.corner[cy * (n + 1) + cx];
    }
  return out;
}
