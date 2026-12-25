"use client";

import { Component, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { clamp } from "@/lib/playcall/math";
import { useSize } from "./kit";

/** Map pages are laid out for a 1600 by 820 screen, bars included, and scaled as a whole to the one they are on. */
const WIDTH = 1600;
const HEIGHT = 820;
const HEADER = 60;
const FOOTER = 54;
const PAGE = HEIGHT - HEADER - FOOTER;
const TALLEST = 1010;
const scaleFor = (w: number, h: number, height: number) => clamp(Math.min(w / WIDTH, h / height), 0.6, 1.7);

const onResize = (f: () => void) => {
  window.addEventListener("resize", f);
  return () => window.removeEventListener("resize", f);
};
const read = () => `${window.innerWidth} ${window.innerHeight}`;
/** How much the top and bottom bars are scaled. */
export function useFrameScale() {
  const [w, h] = useSyncExternalStore(onResize, read, () => `${WIDTH} ${HEIGHT}`)
    .split(" ")
    .map(Number);
  return { s: scaleFor(w, h, HEIGHT), w };
}

/** A bar across the frame: drawn at its full size, then scaled. */
export function ScaledBar({ height, children, style }: { height: "header" | "footer"; children: (width: CSSProperties) => ReactNode; style?: CSSProperties }) {
  const { s, w } = useFrameScale();
  return (
    <div className="scaled" style={{ height: (height === "header" ? HEADER : FOOTER) * s, zIndex: height === "header" ? 45 : 40, ...style }}>
      {children({ width: w / s, transform: `scale(${s})` })}
    </div>
  );
}

/** The space of a map page. overlay is drawn over it at the same scale. */
export function Stage({ children, overlay }: { children: ReactNode; overlay?: ReactNode }) {
  const [ref, w, h] = useSize();
  // before the first measurement the page is laid out at its full size, unseen
  const s = w ? scaleFor(w, h, PAGE) : 1;
  const width = Math.max(WIDTH, w / s);
  const height = clamp(h / s, PAGE, TALLEST);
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
        <div className="pc stage" style={{ width, height, transform: `scale(${s})`, "--s": s } as CSSProperties}>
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
