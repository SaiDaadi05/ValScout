"use client";

import { Component, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { browserZoom, onWindow } from "@/lib/browserZoom";
import { clamp } from "@/lib/playcall/math";
import { useSize } from "./kit";

/**
 * Map pages are laid out for a 1600 by 820 screen, bars included, and scaled as a whole to the one they are on, down to
 * SMALLEST. Below that they keep their size and the stage scrolls. Zooming in makes the window smaller, so a scale that
 * followed it would undo the zoom: it is taken from the size the window has without zoom.
 * No text on these pages is drawn smaller than 11.2 px, which is 10 px on screen at the smallest scale.
 */
const WIDTH = 1600;
const HEIGHT = 820;
export const HEADER = 60;
export const FOOTER = 54;
const PAGE = HEIGHT - HEADER - FOOTER;
const TALLEST = 1010;
const SMALLEST = 0.9;
/** The narrowest layout with every column next to the others: a window of 1260 px at the smallest scale. */
const NARROWEST = 1400;
/** The lowest window the frame fits without scrolling: 600 px at the smallest scale. */
const LOWEST = 667;
/** Narrower than that the last column goes below the others, and the page is two screens high. */
const STACKED = { width: 1000, height: 1400 };
const scaleFor = (w: number, h: number, height: number) => clamp(Math.min(w / WIDTH, h / height), SMALLEST, 1.7);

const read = () => `${window.innerWidth} ${window.innerHeight} ${browserZoom()}`;
/** How much the top and bottom bars are scaled, in a window of w by h. slim, low: it has less room than the bars and pages need at that scale. */
export function useFrameScale() {
  const [w, h, zoom] = useSyncExternalStore(onWindow, read, () => `${WIDTH} ${HEIGHT} 1`)
    .split(" ")
    .map(Number);
  const s = scaleFor(w * zoom, h * zoom, HEIGHT);
  return { s, w, h, zoom, slim: w < NARROWEST * s - 0.5, low: h < LOWEST * s };
}

/** A bar across the frame: drawn at its full size, then scaled. In a window too narrow for one line it takes the lines it needs. */
export function ScaledBar({ height, children, style }: { height: "header" | "footer"; children: (width: CSSProperties) => ReactNode; style?: CSSProperties }) {
  const { s, w, h, slim } = useFrameScale();
  const box = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(0);
  useLayoutEffect(() => {
    const bar = box.current?.firstElementChild;
    if (!(bar instanceof HTMLElement)) return;
    const o = new ResizeObserver(() => setDrawn(bar.offsetHeight));
    o.observe(bar);
    return () => o.disconnect();
  }, []);
  const tight = w / s < WIDTH - 1;
  const low = height === "header" ? HEADER : FOOTER;
  const tall = tight ? Math.max(low, drawn) : low;
  // what the window has left for a menu that opens from the bar
  const room = `${Math.max(200, Math.floor(h / s - tall - 24))}px`;
  return (
    <div ref={box} className={slim ? "scaled tight slim" : tight ? "scaled tight" : "scaled"} style={{ height: tall * s, zIndex: height === "header" ? 45 : 40, "--room": room, ...style } as CSSProperties}>
      {children({ width: w / s, transform: `scale(${s})` })}
    </div>
  );
}

/** The space of a map page. overlay is drawn over it at the same scale. A page that is `whole` never puts a column below the others. */
export function Stage({ children, overlay, whole }: { children: ReactNode; overlay?: ReactNode; whole?: boolean }) {
  const [ref, w, h] = useSize();
  const { s: frame, zoom } = useFrameScale();
  // before the first measurement the page is laid out at its full size, unseen. Zoomed in, the bars take more of the window
  // than without zoom, so the room says too little: with both bars the page has their scale, alone in the window a larger one
  const s = !w ? 1 : zoom > 1 ? Math.max(frame, scaleFor(w * zoom, h * zoom, PAGE)) : scaleFor(w, h, PAGE);
  const stacked = !whole && w > 0 && w / s < NARROWEST;
  const width = Math.max(w ? (stacked ? STACKED.width : NARROWEST) : WIDTH, w / s);
  const height = stacked ? Math.max(STACKED.height, h / s) : clamp(h / s, PAGE, TALLEST);
  // the overlay opens at the top right of the page, which can be scrolled out of sight
  const over = !!overlay;
  useEffect(() => {
    const room = ref.current;
    if (!over || !room) return;
    const [x, y] = [room.scrollLeft, room.scrollTop];
    room.scrollTo(room.scrollWidth, 0);
    return () => room.scrollTo(x, y);
  }, [over, ref]);
  return (
    <div ref={ref} className="app-scroll">
      <div
        className="scaled stage-box"
        style={
          {
            "--w": width,
            "--h": height,
            width: Math.floor(width * s),
            height: Math.floor(height * s),
            overflow: "hidden",
            visibility: w ? undefined : "hidden",
          } as CSSProperties
        }
      >
        <div className={stacked ? "pc stage stacked" : "pc stage"} style={{ width, height, transform: `scale(${s})`, "--s": s } as CSSProperties}>
          <div className="stage-page">{children}</div>
          {overlay}
        </div>
      </div>
    </div>
  );
}

/** Keeps one broken page from taking the rest of the app down. */
export class Safe extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    if (this.state.error)
      return (
        <div className="message">
          This page could not be drawn from these rounds.
          <code>{this.state.error}</code>
        </div>
      );
    return this.props.children;
  }
}
