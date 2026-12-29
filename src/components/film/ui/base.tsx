"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { clamp } from "@/lib/playcall/math";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

/** Size of an element in design units. Not the size on screen: the stage scales a page as a whole. */
export function useSize<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const [size, set] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const f = () => set((p) => (p[0] === e.clientWidth && p[1] === e.clientHeight ? p : [e.clientWidth, e.clientHeight]));
    f();
    const o = new ResizeObserver(f);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  return [ref, size[0], size[1]] as const;
}

/** Fills the room its parent leaves (the parent has to be a flex or grid box, or have a height) and hands the size to its children. */
export function Fit({ children, style, className }: { children: (w: number, h: number) => ReactNode; style?: CSSProperties; className?: string }) {
  const [ref, w, h] = useSize();
  return (
    <div ref={ref} className={className} style={{ flex: "1 1 0", minWidth: 0, minHeight: 0, position: "relative", ...style }}>
      <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>{w > 4 && h > 4 && children(w, h)}</div>
    </div>
  );
}

/** Drag anywhere on an element: gives the position as a share of its width and height. */
export function useDrag(on: (x: number, y: number, kind: "down" | "move" | "up") => void) {
  const give = (e: PointerEvent<Element>, kind: "down" | "move" | "up") => {
    const b = e.currentTarget.getBoundingClientRect();
    on(clamp((e.clientX - b.left) / b.width, 0, 1), clamp((e.clientY - b.top) / b.height, 0, 1), kind);
  };
  return {
    onPointerDown: (e: PointerEvent<Element>) => {
      if (e.button) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      give(e, "down");
    },
    onPointerMove: (e: PointerEvent<Element>) => {
      if (e.buttons & 1) give(e, "move");
    },
    onPointerUp: (e: PointerEvent<Element>) => give(e, "up"),
  };
}

/** A clock for playing a round. Times are seconds since the barriers dropped. */
export function usePlay(max: number, start = 0, speed = 4) {
  const [t, setT] = useState(start);
  const [on, setOn] = useState(false);
  const [rate, setRate] = useState(speed);
  useEffect(() => {
    if (!on) return;
    let last = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const d = Math.min(0.1, (now - last) / 1000);
      last = now;
      setT((x) => Math.min(max, x + d * rate));
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [on, max, rate]);
  const now = Math.min(t, max);
  const done = now >= max - 0.05;
  const playing = on && !done;
  const set = useCallback((x: number) => setT(x), []);
  const stop = useCallback(() => setOn(false), []);
  return {
    t: now, set, stop, on: playing, rate, setRate, max,
    play: () => { if (done) setT(0); setOn(true); },
    toggle: () => {
      if (!playing && done) setT(0);
      setOn(!playing);
    },
  };
}
export type Play = ReturnType<typeof usePlay>;

/**
 * Keys for the design the pointer is over, so two designs next to each other do not both react. Keys typed into a field are left alone.
 * Put the ref on the design's outermost element.
 */
export function useKeys<T extends HTMLElement = HTMLDivElement>(on: (key: string, e: KeyboardEvent) => boolean | void) {
  const ref = useRef<T>(null);
  const act = useRef(on);
  useEffect(() => void (act.current = on));
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      const me = ref.current;
      if (!me || me.closest("[inert]")) return;
      const many = document.querySelectorAll("[data-design]").length > 1;
      if (many && !me.closest("[data-design]")?.matches(":hover")) return;
      if (act.current(e.key, e) === true) e.preventDefault();
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  return ref;
}

/** Remembers a value while the page is open, per design and matchup, so going back lands where you left. Give it `scope` from useFilm. */
const memory = new Map<string, unknown>();
export function useKept<T>(scope: string, key: string, first: T): [T, (v: T | ((p: T) => T)) => void] {
  const at = `${scope}|${key}`;
  const [, tick] = useState(0);
  const value = memory.has(at) ? (memory.get(at) as T) : first;
  const set = useCallback(
    (v: T | ((p: T) => T)) => {
      const old = memory.has(at) ? (memory.get(at) as T) : first;
      memory.set(at, typeof v === "function" ? (v as (p: T) => T)(old) : v);
      tick((n) => n + 1);
    },
    [at], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return [value, set];
}
