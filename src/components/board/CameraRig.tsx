"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export interface CameraShot {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface RigApi {
  controls: OrbitControls | null;
  /** fly to a shot over ~0.6 s (instant when `instant`) */
  goTo(shot: CameraShot, instant?: boolean): void;
}

/**
 * Orbit camera with smooth moves between shots. Mouse: dragging empty space orbits (as does Shift +
 * right drag anywhere), a right, middle or Shift + left drag slides over the map, the wheel zooms
 * toward the cursor. Trackpad: a two-finger swipe slides, a pinch zooms. `canOrbit` says whether
 * a left press is free for the camera; when the board needs it (select, drag, draw) it stays out. The scene only renders when something changes.
 */
export function CameraRig({ onReady, initial, side, canOrbit }: { onReady: (api: RigApi | null) => void; initial: CameraShot; side: number; canOrbit: (e: PointerEvent) => boolean }) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const tween = useRef<{ from: CameraShot; to: CameraShot; t0: number; dur: number } | null>(null);
  const ctl = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const { camera, gl } = get();
    const c = new OrbitControls(camera, gl.domElement);
    c.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    c.screenSpacePanning = false;
    c.maxPolarAngle = Math.PI * 0.49;
    c.minDistance = 3;
    c.maxDistance = side * 2.2;
    c.zoomSpeed = 1.2;
    c.zoomToCursor = true;
    // sliding stops a little past the map's corners, so the map can't get lost
    c.cursor.set(side / 2, 0, side / 2);
    c.maxTargetRadius = side * 0.75;
    const onChange = () => invalidate();
    c.addEventListener("change", onChange);
    ctl.current = c;
    camera.position.set(...initial.pos);
    c.target.set(...initial.target);
    c.update();
    // decide who gets a left press just before the controls see it (they pan by themselves on Shift + ROTATE)
    const down = (e: PointerEvent) => {
      tween.current = null;
      if (!e.isPrimary || e.button !== 0) return;
      const free = e.shiftKey || canOrbit(e);
      c.mouseButtons.LEFT = free ? THREE.MOUSE.ROTATE : null;
      c.touches.ONE = free ? THREE.TOUCH.ROTATE : null;
    };
    // two fingers on a trackpad slide the map; the rest (mouse wheel, pinch) is left to the controls to zoom
    let last = { t: -Infinity, swipe: false };
    const wheel = (e: WheelEvent) => {
      tween.current = null;
      const swipe = e.timeStamp - last.t < 200 ? last.swipe : isSwipe(e);
      last = { t: e.timeStamp, swipe };
      if (!swipe || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      c.pan(-e.deltaX, -e.deltaY);
    };
    gl.domElement.addEventListener("pointerdown", down, { capture: true });
    gl.domElement.addEventListener("wheel", wheel, { capture: true, passive: false });
    onReady({
      controls: c,
      goTo(to, instant) {
        const from: CameraShot = { pos: camera.position.toArray() as CameraShot["pos"], target: c.target.toArray() as CameraShot["target"] };
        if (instant) {
          camera.position.set(...to.pos);
          c.target.set(...to.target);
          c.update();
          invalidate();
          return;
        }
        tween.current = { from, to, t0: performance.now(), dur: 650 };
        invalidate();
      },
    });
    return () => {
      gl.domElement.removeEventListener("pointerdown", down, { capture: true });
      gl.domElement.removeEventListener("wheel", wheel, { capture: true });
      c.removeEventListener("change", onChange);
      c.dispose();
      ctl.current = null;
      onReady(null);
    };
    // initial is only used once; later moves go through goTo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [get, invalidate, side, onReady, canOrbit]);

  useFrame(({ camera }) => {
    const tw = tween.current;
    const c = ctl.current;
    if (!tw || !c) return;
    const k = Math.min(1, (performance.now() - tw.t0) / tw.dur);
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    const lerp = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * e) as [number, number, number];
    camera.position.set(...lerp(tw.from.pos, tw.to.pos));
    c.target.set(...lerp(tw.from.target, tw.to.target));
    c.update();
    if (k < 1) invalidate();
    else tween.current = null;
  });
  return null;
}

/**
 * Whether a wheel event is a two-finger swipe rather than a mouse wheel. Browsers don't say, but a
 * swipe reports pixels with the old wheelDelta at exactly -3 times them, or moves sideways too;
 * wheel notches come in lines or in steps of 120. A pinch arrives with ctrlKey set.
 */
export function isSwipe(e: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; wheelDeltaY?: number }): boolean {
  if (e.ctrlKey || e.deltaMode !== 0) return false;
  if (e.deltaX !== 0) return true;
  return e.wheelDeltaY !== undefined && Math.abs(e.wheelDeltaY + 3 * e.deltaY) <= 3;
}

/** Shot looking at `target` from `dist` meters away, `polar` degrees from straight down, `azimuth` degrees (0 = from the bottom of the 2D map). */
export function orbitShot(target: [number, number, number], dist: number, polarDeg: number, azimuthDeg: number): CameraShot {
  const p = (polarDeg * Math.PI) / 180;
  const a = (azimuthDeg * Math.PI) / 180;
  return { target, pos: [target[0] + Math.sin(p) * Math.sin(a) * dist, target[1] + Math.cos(p) * dist, target[2] + Math.sin(p) * Math.cos(a) * dist] };
}
