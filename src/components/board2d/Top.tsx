"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "../playcall/kit";
import { type Shown, DEFAULT_LOOK, desk } from "./desk";
import { Ic, type IconName } from "./Ic";
import { useStore } from "./store";

/** A small panel under a button that closes on a click elsewhere. */
export function Pop({ button, children, className, label }: { button: (open: boolean, set: (o: boolean) => void) => ReactNode; children: (close: () => void) => ReactNode; className?: string; label: string }) {
  const [open, set] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => !ref.current?.contains(e.target as Node) && set(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      set(false);
    };
    window.addEventListener("pointerdown", out);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", out);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  return (
    <span className="b2-anchor" ref={ref}>
      {button(open, set)}
      {open && (
        <div className={cx("b2-pop", className)} role="dialog" aria-label={label}>
          {children(() => set(false))}
        </div>
      )}
    </span>
  );
}
export const Sq = ({ icon, tip, on, run, off }: { icon: IconName; tip: string; on?: boolean; run: () => void; off?: boolean }) => (
  <button className={cx("b2-sq", on && "on")} aria-label={tip.split("|")[0]} aria-pressed={on} disabled={off} data-tip={tip} onClick={run}>
    <Ic n={icon} s={16} />
  </button>
);
export const Switch = ({ on, set, children, n }: { on: boolean; set: () => void; children: ReactNode; n?: ReactNode }) => (
  <button className={cx("b2-switch", on && "on")} role="switch" aria-checked={on} onClick={set}>
    <u />
    <span>{children}</span>
    {n !== undefined && <span className="n">{n}</span>}
  </button>
);
const LAYERS: [keyof Shown, string][] = [
  ["callouts", "Callouts"],
  ["names", "Player names"],
  ["runs", "Runs"],
  ["utility", "Utility"],
  ["ranges", "Trigger and sight ranges"],
  ["agents", "Players"],
  ["drawings", "Drawings"],
  ["all", "Everything at once, whatever the clock says"],
];
const Range = ({ label, value, min, max, on }: { label: string; value: number; min: number; max: number; on: (v: number) => void }) => (
  <label className="b2-range">
    {label}
    <input type="range" className="rng" min={min} max={max} step={0.05} value={value} style={{ "--p": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => on(+e.target.value)} />
    <b>{Math.round(value * 100)}%</b>
  </label>
);
/** What is drawn and how strong. */
function ViewMenu() {
  const show = useStore(desk.ui, (u) => u.show);
  const look = useStore(desk.ui, (u) => u.look);
  return (
    <Pop label="What the map shows" className="b2-view right" button={(open, set) => <Sq icon="layers" tip="What the map shows|Layers, brightness, line strength and snapping" on={open} run={() => set(!open)} />}>
      {() => (
        <>
          {LAYERS.map(([k, name]) => (
            <Switch key={k} on={show[k]} set={() => desk.setShow({ [k]: !show[k] })}>
              {name}
            </Switch>
          ))}
          <Switch on={look.snap} set={() => desk.setLook({ snap: !look.snap })}>
            Snap to floor, walls and players
          </Switch>
          <hr />
          <Range label="Brightness" min={0.6} max={1.6} value={look.light} on={(light) => desk.setLook({ light })} />
          <Range label="Walls" min={0.4} max={2} value={look.walls} on={(walls) => desk.setLook({ walls })} />
          <Range label="Utility" min={0.4} max={1.4} value={look.cover} on={(cover) => desk.setLook({ cover })} />
          <Range label="Callouts" min={0.8} max={1.6} value={look.text} on={(text) => desk.setLook({ text })} />
          <button className="b2-link" onClick={() => desk.setLook(DEFAULT_LOOK)}>
            Back to normal
          </button>
        </>
      )}
    </Pop>
  );
}

/** Pages of the plan, like the pages of a play sheet. */
function Pages() {
  const doc = useStore(desk.doc, (d) => d)!;
  const pages = doc.hist.now.pages;
  const [name, setName] = useState<string | null>(null);
  const cur = pages.find((p) => p.id === doc.page) ?? pages[0];
  const rename = (v: string) => desk.plan((p) => ({ ...p, pages: p.pages.map((g) => (g.id === cur.id ? { ...g, name: v } : g)) }), `page${cur.id}`);
  return (
    <span className="b2-pages" role="tablist" aria-label="Pages of the plan">
      {pages.map((g) =>
        g.id === cur.id ? (
          <Pop
            key={g.id}
            label="Page"
            className="b2-list"
            button={(open, set) =>
              name !== null ? (
                <input autoFocus aria-label="Page name" value={cur.name} onChange={(e) => rename(e.target.value)} onBlur={() => setName(null)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" || e.key === "Escape") setName(null); }} />
              ) : (
                <button role="tab" aria-selected className="on" onClick={() => set(!open)} onDoubleClick={() => { set(false); setName(g.name); }}>
                  {g.name || "Page"}
                  <Ic n="more" s={13} />
                </button>
              )
            }
          >
            {(close) => (
              <>
                <button onClick={() => { close(); setName(g.name); }}>Rename</button>
                <button onClick={() => { close(); desk.copyPage(g.id); }}>Duplicate, to build the next step</button>
                {pages.length > 1 && <button onClick={() => { close(); desk.delPage(g.id); }}>Remove this page</button>}
              </>
            )}
          </Pop>
        ) : (
          <button key={g.id} role="tab" aria-selected={false} onClick={() => desk.toPage(g.id)}>
            {g.name || "Page"}
          </button>
        ),
      )}
      <button className="plus" aria-label="Add a page" data-tip="Add a page" onClick={desk.addPage}>
        <Ic n="plus" s={14} />
      </button>
    </span>
  );
}

/** The line over the map: which plan, which page, what is shown, and the view. */
export function Top({ narrow }: { narrow: boolean }) {
  const doc = useStore(desk.doc, (d) => d);
  const ui = useStore(desk.ui, (u) => u);
  if (!doc) return null;
  const plan = doc.hist.now;
  const chip = (k: "usual" | "cones" | "callouts", name: string, tip: string) => (
    <button className={cx("b2-chip", ui.show[k] && "on")} aria-pressed={ui.show[k]} data-tip={tip} onClick={() => desk.setShow({ [k]: !ui.show[k] })}>
      <i />
      {name}
    </button>
  );
  return (
    <div className="b2-top" data-ui="">
      {!ui.kit && <Sq icon="user" tip="Show the agents" run={() => desk.panels({ kit: true })} />}
      <button className="b2-name" onClick={() => desk.ui.patch({ over: "library", libTab: "plans" })} data-tip="All plans|Open, copy, share or go back to an older version">
        <b>{plan.name}</b>
        <span>v{plan.versions.length + 1}</span>
        <Ic n="more" s={14} />
      </button>
      <Pages />
      <span className="grow" />
      {!narrow && !ui.view3d && (
        <>
          {desk.fives.against && chip("usual", `${desk.fives.against.name} spots`, `Where ${desk.fives.against.name} usually stand at this time|Recorded positions, over your plan`)}
          {chip("cones", "Vision", "What our players see|Smokes, walls and closed doors block it")}
        </>
      )}
      <Sq icon="two" tip="Side by side|This plan next to another one, an older version or a real round" run={() => desk.ui.patch({ over: "compare", menu: null })} />
      <ViewMenu />
      <span className="seg" role="group" aria-label="View">
        <button className={ui.view3d ? "" : "on"} data-testid="view-2d" aria-pressed={!ui.view3d} onClick={() => desk.ui.patch({ view3d: false })}>
          2D
        </button>
        <button className={ui.view3d ? "on" : ""} data-testid="view-3d" aria-pressed={ui.view3d} disabled={!!ui.no3d} data-tip={ui.no3d ?? "The same plan in 3D"} onClick={() => desk.ui.patch({ view3d: true, armed: null, menu: null, tool: "select" })}>
          3D
        </button>
      </span>
      {!ui.view3d && <Sq icon="flip" tip="Turn the map around|See it from the other team's side. Drag empty map for any angle, R puts it back" run={desk.halfTurn} />}
      <Sq icon="full" tip="Only the map (F)" on={ui.full} run={() => desk.full()} />
      {!ui.side && <Sq icon="left" tip="Show the clock and the opponent" run={() => desk.panels({ side: true })} />}
    </div>
  );
}

/** Zoom, scale and what the ring styles mean, in the bottom corners of the map. */
export function Corner() {
  const m = useStore(desk.doc, (d) => d?.m);
  const z = useStore(desk.view, (v) => v.z);
  const whole = useStore(desk.view, (v) => v.whole && v.turn === 0);
  if (!m) return null;
  const px = m.unit * z;
  const metres = [100, 50, 25, 20, 10, 5, 2, 1].find((x) => x * px <= 130) ?? 1;
  const base = desk.base();
  return (
    <>
      <div className="b2-scale" style={{ width: metres * px }}>
        {metres} m
        <i />
      </div>
      <div className="b2-zoom" data-ui="">
        <button aria-label="Zoom out" onClick={() => desk.zoom(1 / 1.4, undefined, true)}>
          <Ic n="minus" s={14} />
        </button>
        <span data-testid="zoom">{(z / base).toFixed(1)}×</span>
        <button aria-label="Zoom in" onClick={() => desk.zoom(1.4, undefined, true)}>
          <Ic n="plus" s={14} />
        </button>
        <button className="fit" disabled={whole} data-tip="Whole map, attackers at the bottom (R)" onClick={desk.reset}>
          Fit
        </button>
      </div>
    </>
  );
}

/** What just happened, with a way back. */
export function Note() {
  const note = useStore(desk.ui, (u) => u.note);
  if (!note) return null;
  return (
    <div className="b2-note" role="status" data-ui="">
      {note.text}
      {note.undo && <button onClick={desk.undo}>Undo</button>}
    </div>
  );
}
