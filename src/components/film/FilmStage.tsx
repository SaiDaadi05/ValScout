"use client";

import { Component, useEffect, useId, useRef, useState, type CSSProperties, type ErrorInfo, type FocusEvent, type PointerEvent, type ReactNode } from "react";
import { describe, focusedText, focusedTip } from "../playcall/tips";
import { FilmProvider, useFilmNav, useFilmSet, type FilmSet } from "./Film";
import { Frame } from "./Frame";
import { useSize } from "./ui/base";
import { LookProvider, type MapLook } from "./ui/map";
// one order for all pages: they share pieces, and the stage has the last word
import "./pages/Economy.css";
import "./pages/Fights.css";
import "./pages/MapVideo.css";
import "./pages/PlayerStats.css";
import "./pages/TwoEndings.css";
import "./pages/WarRoom.css";
import "./pages/Answer.css";
import "./pages/Counters.css";
import "./pages/CallSheet.css";
import "./pages/MatchBrief.css";
import "./film.css";

export const LOOK: MapLook = {
  floor: "#1E1E20", wall: "#8F8B84", wallAlpha: 0.7, label: "#C9C6BF", halo: "#0B0B0C", letter: "#FFFFFF", letterAlpha: 0.13,
  us: "#38BDF8", them: "#FB7185", ink: "#F3F1EC", token: "#0B0B0C", font: '"Sofia Sans", sans-serif',
};

/** Pages are drawn 1360 to 1600 wide and never lower than this, then scaled as a whole to the room they get. */
const LOW = 640;
function layout(w: number, h: number) {
  let s = w / Math.min(1600, Math.max(1360, w));
  if (h / s < LOW) s = h / LOW;
  return { W: w / s, H: Math.min(h / s, (w / s) * 0.72), s };
}

class Guard extends Component<{ at: string; children: ReactNode }, { at: string; error: Error | null }> {
  state = { at: this.props.at, error: null as Error | null };
  static getDerivedStateFromError = (error: Error) => ({ error });
  static getDerivedStateFromProps = (p: { at: string }, s: { at: string; error: Error | null }) => (p.at === s.at ? null : { at: p.at, error: null });
  componentDidCatch(e: Error, i: ErrorInfo) {
    console.error("page failed", this.props.at, e.message, i.componentStack?.slice(0, 600));
  }
  render() {
    return this.state.error ? <Note>This page could not be drawn from these rounds. {this.state.error.message}</Note> : this.props.children;
  }
}
const Note = ({ children }: { children: ReactNode }) => (
  <div className="a-note">
    <div>{children}</div>
  </div>
);

/** Shows the text of data-tip="Title|more" next to the pointer, or next to what has the keyboard focus. */
function Tips({ children, s }: { children: ReactNode; s: number }) {
  const [tip, set] = useState<{ x: number; y: number; text: string; right: boolean; low: boolean } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLDivElement>(null);
  // what the keyboard is on: its words stay until the focus moves on. over: the pointer shows other words meanwhile
  const held = useRef<{ at: Element; on: Element; text: string; release: () => void; watch: MutationObserver; over: boolean } | null>(null);
  const drop = () => {
    held.current?.release();
    held.current?.watch.disconnect();
    held.current = null;
    set(null);
  };
  /** Below the focused element, or above it near the lower edge, so the element itself stays in sight. */
  const beside = () => {
    const at = held.current?.at;
    const text = at?.isConnected ? focusedText(at) : null;
    if (!at || !text) return drop();
    const [b, r] = [root.current!.getBoundingClientRect(), at.getBoundingClientRect()];
    const right = r.left - b.left > b.width * 0.66;
    const low = r.bottom - b.top > b.height * 0.8;
    // 8 away from the element, given how far from x and y the box is drawn
    const x = right ? (r.right - b.left) / s + 12 : (r.left - b.left) / s - 16;
    const y = low ? Math.max(90, (r.top - b.top) / s + 2) : (r.bottom - b.top) / s - 8;
    set({ x, y, text, right, low });
  };
  /** The clock can move a focused portrait and change its counts: the words keep up, and stay off the portrait. */
  const follow = () => {
    const h = held.current;
    if (!h) return;
    const text = h.at.isConnected ? focusedText(h.at) : null;
    if (text && text !== h.text) {
      h.release();
      h.release = describe(h.on, note.current!, text);
      h.text = text;
    }
    if (!h.over) beside();
  };
  // for the observer, which outlives a drawing: always with the scale of the last one
  const latest = useRef<() => void>(() => {});
  useEffect(() => void (latest.current = follow));
  const move = (e: PointerEvent) => {
    const el = e.buttons ? null : (e.target as Element).closest?.("[data-tip]");
    const text = el?.getAttribute("data-tip");
    if (held.current) held.current.over = !!text;
    if (!text) return held.current ? beside() : set((t) => (t ? null : t));
    const b = root.current!.getBoundingClientRect();
    const [x, y] = [(e.clientX - b.left) / s, (e.clientY - b.top) / s];
    set({ x, y, text, right: x > (b.width / s) * 0.66, low: y > (b.height / s) * 0.8 });
  };
  const leave = () => {
    if (!held.current) return set(null);
    held.current.over = false;
    beside();
  };
  const focus = (e: FocusEvent) => {
    drop();
    const on = e.target;
    const at = focusedTip(on);
    const text = at && focusedText(at);
    if (!at || !text) return;
    const watch = new MutationObserver(() => latest.current());
    watch.observe(root.current!, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-tip", "transform", "width", "height"] });
    held.current = { at, on, text, release: describe(on, note.current!, text), watch, over: false };
    beside();
  };
  const [head, more] = tip?.text.split("|") ?? [];
  return (
    <div
      ref={root} className="a-tips" onPointerMove={move} onPointerLeave={leave} onPointerDown={drop} onTransitionEnd={follow}
      onFocus={focus} onBlur={drop} onClick={() => held.current && drop()} onKeyDown={(e) => e.key === "Escape" && drop()}
    >
      {children}
      <div ref={note} id={useId()} hidden />
      {tip && (
        <div className="film-tip" style={{ left: tip.right ? undefined : tip.x + 16, right: tip.right ? `calc(100% - ${tip.x - 12}px)` : undefined, top: tip.low ? undefined : tip.y + 16, bottom: tip.low ? `calc(100% - ${tip.y - 10}px)` : undefined }}>
          {more ? <b>{head}</b> : head}
          {more}
        </div>
      )}
    </div>
  );
}

/** The dark stage: laid out at a desktop size and scaled into the room between the bars. */
export function FilmStage({ children }: { children: ReactNode }) {
  const [ref, w, h] = useSize();
  const { place } = useFilmNav();
  const { set: now, error } = useFilmSet();
  const [last, keep] = useState<FilmSet | undefined>(now);
  if (now && now !== last) keep(now);
  const set = now ?? last;
  const { W, H, s } = layout(w, h);
  return (
    <div ref={ref} className="film-room" style={{ "--w": W, "--h": H } as CSSProperties}>
      {w > 10 && h > 10 && (
        <div data-ready={set && now ? "" : undefined} className="film" style={{ width: W, height: H, transform: `scale(${s})` }}>
          <LookProvider value={LOOK}>
            <Tips s={s}>
              {error && !now ? (
                <Note>{error === "missing" ? "The match data is missing. Run npm run pipeline first." : `The rounds did not load. ${error}`}</Note>
              ) : !set ? (
                <Note>Reading every round</Note>
              ) : !set.E.M.them.r.length ? (
                <Note>
                  No rounds of {set.names.them} on {set.names.map}. Pick another map at the top.
                </Note>
              ) : (
                <FilmProvider set={set}>
                  <Guard at={`${place.page}${set.key}`}>
                    <Frame key={set.key}>{children}</Frame>
                  </Guard>
                </FilmProvider>
              )}
              {!now && set && !error && <div className="a-loading">Reading every round</div>}
            </Tips>
          </LookProvider>
        </div>
      )}
    </div>
  );
}
