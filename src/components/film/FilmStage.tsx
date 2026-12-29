"use client";

import { Component, useRef, useState, type CSSProperties, type ErrorInfo, type PointerEvent, type ReactNode } from "react";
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

/** Shows the text of data-tip="Title|more" next to the pointer. */
function Tips({ children, s }: { children: ReactNode; s: number }) {
  const [tip, set] = useState<{ x: number; y: number; text: string; right: boolean; low: boolean } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent) => {
    const el = e.buttons ? null : (e.target as Element).closest?.("[data-tip]");
    const text = el?.getAttribute("data-tip");
    if (!text) return set((t) => (t ? null : t));
    const b = root.current!.getBoundingClientRect();
    const [x, y] = [(e.clientX - b.left) / s, (e.clientY - b.top) / s];
    set({ x, y, text, right: x > (b.width / s) * 0.66, low: y > (b.height / s) * 0.8 });
  };
  const [head, more] = tip?.text.split("|") ?? [];
  return (
    <div ref={root} className="a-tips" onPointerMove={move} onPointerLeave={() => set(null)} onPointerDown={() => set(null)}>
      {children}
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
