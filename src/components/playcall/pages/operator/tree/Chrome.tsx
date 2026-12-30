import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Kind, Node } from "@/lib/operator/tree/nodes";
import { HOW } from "@/lib/operator/tree/say";
import { clock, day, median, plural } from "@/lib/playcall/math";
import { clockState, load, onClock, onFlags, pause, play, seek, speed, toggle } from "./clock";
import { placeLabels } from "./labels";
import { geoOf, live, useRest } from "./live";
import { get, go, set, step, up, useStore } from "./store";

export function Crumbs() {
  const focus = useStore((s) => s.byId.get(s.focus)!);
  const team = useStore((s) => s.team);
  const path: Node[] = [];
  for (let n: Node | null = focus; n; n = n.parent) path.unshift(n);
  return (
    <nav className="crumbs" aria-label="Where you are">
      {path.length > 1 && (
        <button className="up" onClick={up} title="One level up (Esc)" aria-label="One level up">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
            <path d="M9.5 3 4.5 8l5 5" />
          </svg>
        </button>
      )}
      <AnimatePresence initial={false}>
        {path.map((n, i) => (
          <motion.button key={n.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ duration: 0.25 }} aria-current={i === path.length - 1 ? "page" : undefined} onClick={() => go(n.id)}>
            {n.kind === "team" ? team.name : n.kind === "round" ? `R${n.round!.rn}` : n.name}
          </motion.button>
        ))}
      </AnimatePresence>
    </nav>
  );
}

const useFlags = () => useSyncExternalStore((f) => onFlags(f), () => `${clockState.playing}|${clockState.speed}|${clockState.end}`);

/** Play, pause and scrub for whatever is on the map: one round, or all rounds of a position on the same clock. */
export function Controls() {
  const focus = useStore((s) => s.byId.get(s.focus)!);
  const all = useStore((s) => s.all);
  const r = focus.round;
  const on = !!r || (focus.kind === "pos" && all);
  useFlags();
  return (
    <AnimatePresence>
      {on ? (
        <motion.div key={r ? "round" : "all"} className="controls" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.35, duration: 0.3 } }} exit={{ opacity: 0, y: 8, transition: { duration: 0.12 } }}>
          {r && focus.parent!.n > 1 && (
            <button onClick={() => step(-1)} title="Round before (left arrow)" aria-label="Round before">
              <Icon d="M11 3 5 8l6 5zM4 3v10" />
            </button>
          )}
          <button className="play" onClick={toggle} title="Play or pause (space)" aria-label={clockState.playing ? "Pause" : "Play"}>
            <Icon d={clockState.playing ? "M5 3v10M11 3v10" : "M5 2.5 13 8l-8 5.5z"} />
          </button>
          {r && focus.parent!.n > 1 && (
            <button onClick={() => step(1)} title="Next round (right arrow)" aria-label="Next round">
              <Icon d="m5 3 6 5-6 5zM12 3v10" />
            </button>
          )}
          <Time plant={r?.plant ?? null} />
          {!r && <Line n={focus} />}
          <button className="speed mono" onClick={() => speed(clockState.speed === 1 ? 2 : clockState.speed === 2 ? 4 : clockState.speed === 4 ? 8 : 1)} title="Speed">
            {clockState.speed}×
          </button>
          {!r && (
            <button className="close" onClick={() => set({ all: false })}>
              Back to the rounds
            </button>
          )}
        </motion.div>
      ) : focus.kind === "pos" && focus.n > 1 ? (
        <motion.button key={`all${focus.id}`} className="run-all" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.5, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.1 } }} onClick={() => set({ all: true })}>
          <Icon d="M5 2.5 13 8l-8 5.5z" />
          Play all {focus.n} at once
        </motion.button>
      ) : null}
    </AnimatePresence>
  );
}
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
    <path d={d} />
  </svg>
);
function Time({ plant }: { plant: number | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const f = (t: number) => ref.current && (ref.current.textContent = clock(t, plant));
    f(clockState.t);
    return onClock(f);
  }, [plant]);
  return <span className="time mono" ref={ref} />;
}
function Line({ n }: { n: Node }) {
  const ref = useRef<HTMLInputElement>(null);
  const r = n.round;
  const end = clockState.end;
  useEffect(() => {
    const f = (t: number) => {
      if (!ref.current) return;
      ref.current.value = String(t);
      ref.current.style.setProperty("--at", `${(100 * t) / clockState.end}%`);
    };
    f(clockState.t);
    return onClock(f);
  }, [n]);
  const at = (t: number) => `${(100 * t) / end}%`;
  return (
    <div className="track">
      <input
        ref={ref}
        type="range"
        min={0}
        max={end}
        step={0.1}
        defaultValue={0}
        aria-label="Time in the round"
        onPointerDown={pause}
        onChange={(e) => seek(+e.target.value)}
      />
      {r ? (
        <>
          {r.K.map((k, i) => (
            <i key={i} className={k[1] < 5 ? (k[7] ? "kill op" : "kill") : "kill them"} style={{ left: at(k[0]) }} />
          ))}
          {r.plant !== null && <i className="plant" style={{ left: at(r.plant) }} title={`Spike planted on ${r.site}`} />}
        </>
      ) : (
        n.rounds.filter((x) => x.contact).map((x) => <i key={x.i} className={x.contact!.first ? "kill op" : "kill them"} style={{ left: at(x.contact!.t) }} />)
      )}
    </div>
  );
}

const SAY: Record<Kind, string> = {
  team: "One bud is one round. The longer its branch, the longer the Operator lived.",
  map: "Every thread starts where the Operator opened that round.",
  side: "Each circle is a position, the dots around it are its rounds.",
  pos: "The ring is the round clock: how long it lived, and a dot for the first fight. Click a round to watch it.",
  round: "Drag the ring to move through the round.",
};
/** One sentence about what the marks mean on the level that is open. */
export function Legend() {
  const kind = useStore((s) => s.byId.get(s.focus)!.kind);
  const all = useStore((s) => s.all);
  return (
    <p className="legend">
      <i className="won" /> won <i className="lost" /> lost {!all && <span>{SAY[kind]}</span>}
    </p>
  );
}
export function Zoom() {
  const by = (f: number) => {
    const d = live.dir;
    if (!d) return;
    window.dispatchEvent(new CustomEvent("zoom-by", { detail: f }));
  };
  const all = () => {
    const d = live.dir;
    const v = d?.refit();
    if (v) placeLabels(d!.scene!, d!, v.zoom, v.x, v.y);
  };
  return (
    <div className="zoom">
      <button onClick={() => by(1.35)} aria-label="Zoom in">
        <Icon d="M8 3v10M3 8h10" />
      </button>
      <button onClick={() => by(1 / 1.35)} aria-label="Zoom out">
        <Icon d="M3 8h10" />
      </button>
      <button onClick={all} aria-label="Show everything" title="Show everything">
        <Icon d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" />
      </button>
    </div>
  );
}
/** What is under the pointer, next to it. */
export function Tip() {
  const n = useStore((s) => (s.hover && s.hover !== s.focus ? (s.byId.get(s.hover) ?? null) : null));
  useRest();
  const g = n ? geoOf(n.id) : null;
  const dir = live.dir;
  let at = { x: 0, y: 0, up: false };
  if (g && dir) {
    const v = dir.view;
    const x = g.x * v.zoom + v.x;
    const top = (g.y - g.r) * v.zoom + v.y;
    const bottom = (g.y + g.r) * v.zoom + v.y;
    const above = top > 150;
    at = { x: Math.max(130, Math.min(dir.w - 130, x)), y: above ? top - 12 : Math.min(dir.h - 130, bottom + 12), up: above };
  }
  return (
    <AnimatePresence>
      {n && g && g.r * (dir?.view.zoom ?? 1) < 170 && (
        <motion.div key={n.id} className={`tip ${at.up ? "up" : ""}`} style={{ left: at.x, top: at.y }} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.12, duration: 0.15 } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
          <TipText n={n} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
function TipText({ n }: { n: Node }) {
  if (n.kind === "round") {
    const r = n.round!;
    const g = n.part!.games[r.g];
    return (
      <div>
        <b>
          R{r.rn} against {g.opp}
        </b>
        <span>
          {day(g.date)}, {r.won ? "won" : "lost"}
        </span>
        <p>
          {r.player} {HOW[r.how]}. {r.contact ? `First fight at ${clock(r.contact.t, r.plant)}, ${r.contact.first ? "won" : "lost"}. ` : "No fight. "}
          {r.kills ? `${plural(r.kills, "kill")} with it.` : "No kill with it."}
        </p>
      </div>
    );
  }
  const met = n.rounds.filter((r) => r.contact);
  const when = median(met.map((r) => r.contact!.t));
  return (
    <div>
      <b>{n.name}</b>
      <span>
        {plural(n.n, "round")}, {n.won} won
      </span>
      <p>
        {n.kind === "map"
          ? n.children.map((c) => `${c.name} ${c.n}`).join(", ") + "."
          : met.length
            ? `Wins the first fight in ${met.filter((r) => r.contact!.first).length} of ${met.length}, usually at ${clock(when!)}.`
            : "No first fight on record."}
      </p>
    </div>
  );
}

/** Loads the clock for the open round or position, and starts it once the camera has landed. */
export function usePlayback() {
  const id = useStore((s) => `${s.team.id}|${s.focus}|${s.all}`);
  useEffect(() => {
    const s = get();
    const n = s.byId.get(s.focus)!;
    if (n.kind === "round") load(Math.min(160, n.round!.dur + 1));
    else if (n.kind === "pos" && s.all) load(Math.min(100, Math.max(...n.rounds.map((r) => r.dur))));
    else return pause();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(play, s.all ? 500 : 1250);
    return () => clearTimeout(t);
  }, [id]);
}
export function useKeys() {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (at.closest("input:not([type=range]), textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
      // a list or a sheet of the app is open over the picture: the keys are for that
      if (document.querySelector("[role=dialog], [role=listbox]")) return;
      const n = get().byId.get(get().focus)!;
      if (e.key === "Escape") {
        if (get().all) set({ all: false });
        else up();
      } else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === " " && !at.closest("button, [role=button]") && (n.kind === "round" || get().all)) toggle();
      else return;
      e.preventDefault();
    };
    // on the way down, before whatever is open has closed on the same key
    window.addEventListener("keydown", f, true);
    return () => window.removeEventListener("keydown", f, true);
  }, []);
}
