"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { Dash, Obj, Vec2 } from "@/lib/plan/types";
import { downAt, worldAt } from "@/lib/plan/clock";
import { toScreen } from "@/lib/plan/view";
import { cx } from "../playcall/kit";
import { COLORS, type Tool, desk } from "./desk";
import { Ic, type IconName } from "./Ic";
import { useStore } from "./store";

const mac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
/** "⌘D" on a Mac, "Ctrl D" elsewhere. */
export const combo = (k: string, shift = false) => (mac() ? `${shift ? "⇧" : ""}⌘${k}` : `Ctrl ${shift ? "Shift " : ""}${k}`);

export const TOOLS: [Tool, IconName, string, string, string][] = [
  ["select", "select", "Select", "V", "Click or drag things. Drag empty map to turn it, right drag to slide it"],
  ["path", "path", "Run", "W", "Drag from a player to where they run, or pick a player and click. Shift draws the way by hand"],
  ["arrow", "arrow", "Arrow", "A", "Drag for a straight one, or click point by point and press Enter"],
  ["pen", "pen", "Draw", "P", "Freehand"],
  ["zone", "zone", "Zone", "Z", "Drag around an area, or click its corners and press Enter"],
  ["shape", "shape", "Circle or box", "O", "Drag from the middle for a circle, from a corner for a box"],
  ["text", "text", "Text", "T", "Click, then type"],
  ["mark", "mark", "Number", "N", "Each click puts the next number"],
  ["ruler", "ruler", "Measure", "M", "Drag between two spots for metres and seconds"],
  ["eye", "sight", "Sightline", "S", "Drag between two spots to see if anything is in the way, smokes included"],
  ["spike", "spike", "Plant", "B", "Click where the spike goes down. The plant starts at the time on the clock"],
  ["erase", "erase", "Erase", "E", "Click or drag over things"],
];

/** What the 3D view can do too. */
export const IN_3D: readonly Tool[] = ["select", "pen", "eye"];

/** The narrow strip of tools on the left of the map. */
export function Tools() {
  const ui = useStore(desk.ui, (u) => u);
  const doc = useStore(desk.doc, (d) => d);
  return (
    <div className="b2-tools" role="toolbar" aria-label="Tools" aria-orientation="vertical" data-ui="">
      {TOOLS.filter(([k]) => !ui.view3d || IN_3D.includes(k)).map(([k, icon, name, key, tip]) => (
        <button key={k} className={cx(ui.tool === k && !ui.armed && "on")} aria-pressed={ui.tool === k} aria-label={name} data-tool-key={k} data-tip={`${name} (${key})|${tip}`} onClick={() => desk.use(k)}>
          <Ic n={icon} />
          <i>{key}</i>
        </button>
      ))}
      <hr />
      <button aria-label="Undo" disabled={!doc?.hist.past.length} data-tip={`Undo|${combo("Z")}`} onClick={desk.undo}>
        <Ic n="undo" />
      </button>
      <button aria-label="Redo" disabled={!doc?.hist.next.length} data-tip={`Redo|${combo("Z", true)}`} onClick={desk.redo}>
        <Ic n="redo" />
      </button>
    </div>
  );
}

const DASHES: [Dash, string, string][] = [
  [0, "Solid", ""],
  [1, "Dashed", "6 5"],
  [2, "Dotted", "1.5 5"],
];
const Btn = ({ icon, tip, on, run }: { icon: IconName; tip: string; on?: boolean; run: () => void }) => (
  <button className={cx(on && "on")} aria-label={tip.split("|")[0]} aria-pressed={on} data-tip={tip} onClick={run}>
    <Ic n={icon} s={16} />
  </button>
);
const has = (o: Obj, k: string) => k in o;

/** Look of the drawing under way or of what is selected, and what can be done with a selection. */
export function StyleBar() {
  const ui = useStore(desk.ui, (u) => u);
  const doc = useStore(desk.doc, (d) => d);
  // what is picked may sit right where the bar goes
  const low = useStore(desk.view, (v) => {
    const n = desk.now;
    if (!n || !ui.sel.size) return false;
    return n.page.objs.some((o) => {
      if (!ui.sel.has(o.id)) return false;
      const pts: Vec2[] = o.kind === "line" ? o.pts : "a" in o ? [o.a, o.b] : [o.kind === "agent" ? [worldAt(o, n.m, desk.t).x, worldAt(o, n.m, desk.t).y] : [o.x, o.y]];
      return pts.some((p) => {
        const [x, y] = toScreen(v, n.m.tf.worldToBox(p));
        return y > 20 && y < 118 && Math.abs(x - v.w / 2) < 200;
      });
    });
  });
  if (!doc) return null;
  const page = doc.hist.now.pages.find((g) => g.id === doc.page) ?? doc.hist.now.pages[0];
  const objs = page.objs.filter((o) => ui.sel.has(o.id));
  const drawing = ["arrow", "pen", "zone", "shape", "text", "mark"].includes(ui.tool) && !ui.armed;
  const drawn = objs.filter((o) => has(o, "color"));
  if (!drawing && !objs.length && ui.tool !== "ruler") return null;
  // one player or ability: the panel on the right has all of this already
  if (!drawing && objs.length === 1 && !drawn.length && ui.side && !ui.full && (ui.tab === "clock" || ui.tab === "map") && (objs[0].kind === "agent" || objs[0].kind === "ability")) return null;
  const first = drawn[0] as Partial<{ color: string; width: number; dash: Dash; alpha: number; head: boolean; curve: boolean; kind: string; made: string }> | undefined;
  const look = drawing ? ui.pen : first;
  const set = (p: object, tag: string | null = null) => {
    if (drawing) desk.setPen(p);
    else desk.set(drawn.map((o) => o.id), (o) => ({ ...o, ...Object.fromEntries(Object.entries(p).filter(([k]) => k === "color" || has(o, k) || k === "head" || k === "curve")) }) as Obj, tag);
  };
  const lines = drawing ? !["text", "mark"].includes(ui.tool) : drawn.some((o) => o.kind === "line" || o.kind === "circle");
  const arrow = drawing ? ui.tool === "arrow" : drawn.some((o) => o.kind === "line" && !o.closed && o.made !== "pen");
  const locked = objs.length > 0 && objs.every((o) => o.lock);
  return (
    <div className={cx("b2-props", low && "low")} role="toolbar" aria-label={drawing ? "Drawing style" : "Selection"} data-ui="">
      {ui.tool === "ruler" && !objs.length && (
        <span className="seg">
          <button className={ui.pen.curve ? "" : "on"} onClick={() => desk.setPen({ curve: false })}>
            Straight
          </button>
          <button className={ui.pen.curve ? "on" : ""} onClick={() => desk.setPen({ curve: true })}>
            On foot
          </button>
        </span>
      )}
      {(drawing || drawn.length > 0) && (
        <>
          {COLORS.map((c) => (
            <button key={c} className={cx("sw", look?.color === c && "on")} style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={look?.color === c} onClick={() => set({ color: c })} />
          ))}
          {lines && (
            <>
              <hr />
              {DASHES.map(([d, name, dash]) => (
                <button key={d} className={cx(look?.dash === d && "on")} aria-label={name} aria-pressed={look?.dash === d} data-tip={name} onClick={() => set({ dash: d })}>
                  <svg width="24" height="12">
                    <line x1="2" x2="22" y1="6" y2="6" stroke="currentColor" strokeWidth="2.4" strokeDasharray={dash} strokeLinecap="round" />
                  </svg>
                </button>
              ))}
              <hr />
              <Step label="Width" value={look?.width ?? 3} min={1} max={12} step={1} unit="px" on={(width) => set({ width }, "width")} />
              <Step label="Opacity" value={Math.round((look?.alpha ?? 1) * 100)} min={20} max={100} step={10} unit="%" on={(a) => set({ alpha: a / 100 }, "alpha")} />
            </>
          )}
          {drawing && ui.tool === "shape" && (
            <>
              <hr />
              <Btn icon="circle" tip="Circle" on={ui.pen.shape === "circle"} run={() => desk.setPen({ shape: "circle" })} />
              <Btn icon="box" tip="Box" on={ui.pen.shape === "box"} run={() => desk.setPen({ shape: "box" })} />
            </>
          )}
          {(arrow || (drawing && ui.tool === "zone")) && (
            <>
              <hr />
              {arrow && <Btn icon="arrow" tip="Arrow head" on={!!look?.head} run={() => set({ head: !look?.head })} />}
              <button className={cx("wide", look?.curve && "on")} aria-pressed={!!look?.curve} onClick={() => set({ curve: !look?.curve })}>
                Curved
              </button>
            </>
          )}
        </>
      )}
      {objs.length > 0 && (
        <>
          {drawn.length > 0 && <hr />}
          {objs.length > 1 && <span className="count">{objs.length} selected</span>}
          {objs.length > 1 && (objs.every((o) => o.group && o.group === objs[0].group) ? <Btn icon="group" tip={`Ungroup|${combo("G", true)}`} on run={desk.untie} /> : <Btn icon="group" tip={`Group|${combo("G")}`} run={desk.tie} />)}
          <Btn icon="copy" tip={`Duplicate|${combo("D")}`} run={desk.twice} />
          <Btn icon="front" tip={`Bring to front|${combo("]")} forward, ${combo("[")} back`} run={() => desk.order("front")} />
          <Btn icon="lock" tip={locked ? "Unlock|L" : "Lock|L. It can't be moved or removed until you unlock it"} on={locked} run={desk.lock} />
          <Btn icon="eye" tip="Hide|H. Bring it back under On the map" run={() => desk.hide()} />
          <Btn icon="bin" tip="Remove|Delete" run={() => desk.del()} />
        </>
      )}
    </div>
  );
}
export function Step({ label, value, min, max, step, unit, on }: { label: string; value: number; min: number; max: number; step: number; unit: string; on: (v: number) => void }) {
  const go = (d: number) => on(Math.max(min, Math.min(max, value + d)));
  return (
    <span className="b2-step" role="group" aria-label={label} data-tip={label}>
      <button aria-label={`${label} down`} disabled={value <= min} onClick={() => go(-step)}>
        <Ic n="minus" s={12} />
      </button>
      <b>
        {value}
        {unit === "%" ? "%" : ` ${unit}`}
      </b>
      <button aria-label={`${label} up`} disabled={value >= max} onClick={() => go(step)}>
        <Ic n="plus" s={12} />
      </button>
    </span>
  );
}

/** Text typed right on the map: labels of texts, zones, circles and lines. */
export function Typing() {
  const id = useStore(desk.ui, (u) => u.typing);
  const doc = useStore(desk.doc, (d) => d);
  const ref = useRef<HTMLTextAreaElement>(null);
  const v = useStore(desk.view, (x) => x);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, [id]);
  if (!doc || id === null) return null;
  const page = doc.hist.now.pages.find((g) => g.id === doc.page) ?? doc.hist.now.pages[0];
  const o = page.objs.find((x) => x.id === id);
  if (!o || !(o.kind === "text" || o.kind === "line" || o.kind === "circle")) return null;
  const text = o.kind === "text" ? o.text : (o.label ?? "");
  const at = o.kind === "line" ? o.pts[0] : ([o.x, o.y] as [number, number]);
  const b = doc.m.tf.worldToBox(at);
  const a = (v.turn * Math.PI) / 180;
  const [dx, dy] = [(b[0] - v.x) * v.z, (b[1] - v.y) * v.z];
  const x = v.w / 2 + dx * Math.cos(a) - dy * Math.sin(a);
  const y = v.h / 2 + dx * Math.sin(a) + dy * Math.cos(a);
  const done = () => {
    desk.ui.patch({ typing: null });
    if (o.kind === "text" && !text.trim()) desk.edit((g) => ({ ...g, objs: g.objs.filter((q) => q.id !== o.id) }), `text${o.id}`);
  };
  return (
    <textarea
      ref={ref}
      className="b2-typing"
      data-ui=""
      aria-label="Text"
      rows={Math.max(1, text.split("\n").length)}
      style={{ left: Math.max(4, Math.min(v.w - 210, x)), top: Math.max(4, Math.min(v.h - 40, y - 16)) }}
      value={text}
      placeholder={o.kind === "text" ? "Type here" : "Name it"}
      onChange={(e) => desk.set([o.id], (q) => (q.kind === "text" ? { ...q, text: e.target.value } : ({ ...q, label: e.target.value || undefined } as Obj)), `text${o.id}`)}
      onBlur={done}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          done();
        }
      }}
    />
  );
}

/** Right click on the map. */
export function Menu({ onAgent }: { onAgent: (id: number, x: number, y: number) => void }) {
  const ui = useStore(desk.ui, (u) => u);
  const doc = useStore(desk.doc, (d) => d);
  const ref = useRef<HTMLDivElement>(null);
  const q = ui.menu;
  useEffect(() => {
    if (!q) return;
    const out = (e: Event) => !ref.current?.contains(e.target as Node) && desk.ui.patch({ menu: null });
    window.addEventListener("pointerdown", out);
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => window.removeEventListener("pointerdown", out);
  }, [q]);
  if (!q || !doc) return null;
  const n = desk.now!;
  const objs = desk.picked;
  const o = q.id !== null ? objs.find((x) => x.id === q.id) : undefined;
  const shut = () => desk.ui.patch({ menu: null });
  const item = (icon: IconName, text: string, key: string, run: () => void): ReactNode => (
    <button key={text} role="menuitem" onClick={() => { shut(); run(); }}>
      <Ic n={icon} s={15} />
      {text}
      {key && <kbd>{key}</kbd>}
    </button>
  );
  const cur = n.page.phases.filter((p) => p.t <= desk.t + 0.01).pop();
  const down = downAt(n.page);
  const all: ReactNode[] = o
    ? [
        o.kind === "agent" && item("user", "Change the agent", "", () => onAgent(o.id, q.x, q.y)),
        o.kind === "agent" && item("eye", o.cone ? "Hide what they see" : "Show what they see", "", () => desk.set([o.id], (x) => (x.kind === "agent" ? { ...x, cone: !x.cone || undefined } : x))),
        o.kind === "agent" && !n.page.plant && item("spike", "Plants here", "", () => desk.edit((g) => ({ ...g, plant: { t: Math.round(Math.max(0, desk.t) * 10) / 10, x: q.at[0], y: q.at[1], by: o.id } }))),
        o.kind === "agent" && item("close", o.out === undefined ? "Dies here" : "Stays alive", "", () => desk.set([o.id], (x) => (x.kind === "agent" ? { ...x, out: x.out === undefined ? Math.round(desk.t * 10) / 10 : undefined } : x))),
        o.kind === "ability" && item("eye", o.quiet ? "Show its ranges" : "Hide its ranges", "", () => desk.set([o.id], (x) => (x.kind === "ability" ? { ...x, quiet: !x.quiet || undefined } : x))),
        (o.kind === "text" || o.kind === "line" || o.kind === "circle") && item("text", o.kind === "text" ? "Edit the text" : "Name it", "", () => desk.ui.patch({ typing: o.id })),
        o.kind !== "agent" && o.kind !== "ability" && cur && item("clock", o.only ? "Show the whole time" : `Only during ${cur.name}`, "", () => desk.set(objs.map((x) => x.id), (x) => ({ ...x, only: o.only ? undefined : cur.id }))),
        <hr key="1" />,
        item("copy", "Duplicate", combo("D"), desk.twice),
        item("copy", "Copy", combo("C"), desk.copy),
        objs.length > 1 && item("group", objs[0].group && objs.every((x) => x.group === objs[0].group) ? "Ungroup" : "Group", combo("G"), objs[0].group && objs.every((x) => x.group === objs[0].group) ? desk.untie : desk.tie),
        item("front", "Bring forward", combo("]"), () => desk.order(1)),
        item("front", "Send back", combo("["), () => desk.order(-1)),
        item("lock", objs.every((x) => x.lock) ? "Unlock" : "Lock", "L", desk.lock),
        item("off", "Hide", "H", () => desk.hide()),
        <hr key="2" />,
        item("bin", "Remove", "Del", () => desk.del()),
      ]
    : [
        item("copy", "Paste here", combo("V"), () => desk.paste(q.at)),
        item("spike", n.page.plant ? "Move the spike here" : "Plant here", "B", () => desk.edit((g) => ({ ...g, plant: g.plant ? { ...g.plant, x: q.at[0], y: q.at[1] } : { t: Math.round(Math.max(0, desk.t) * 10) / 10, x: q.at[0], y: q.at[1] } }))),
        n.page.plant && item("close", down !== null ? "Take the plant out" : "", "", () => desk.edit((g) => ({ ...g, plant: null }))),
        item("text", "Text here", "T", () => {
          const id = desk.add((i) => ({ kind: "text", id: i, x: q.at[0], y: q.at[1], text: "", color: ui.pen.color, size: 14 }));
          desk.ui.patch({ typing: id });
        }),
        item("full", "Zoom in here", "", () => desk.closeUp([n.m.tf.worldToBox(q.at)])),
        <hr key="1" />,
        item("select", "Select everything", combo("A"), desk.pickAll),
        item("eye", "Show hidden things", "", () => desk.edit((g) => ({ ...g, objs: g.objs.map((x) => (x.hide ? { ...x, hide: undefined } : x)) }))),
        <hr key="2" />,
        item("bin", "Clear drawings", "", () => desk.clear("drawings")),
        item("bin", "Clear utility", "", () => desk.clear("utility")),
        item("bin", "Clear the map", "", () => desk.ui.patch({ asking: "clear" })),
      ];
  const h = all.filter(Boolean).length * 30;
  return (
    <div
      className="b2-menu"
      role="menu"
      ref={ref}
      data-ui=""
      style={{ left: Math.min(q.x, desk.view.get().w - 240), top: Math.max(8, Math.min(q.y, desk.view.get().h - h - 8)) }}
      onKeyDown={(e) => {
        const list = [...(ref.current?.querySelectorAll("button") ?? [])];
        const i = list.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
        }
      }}
    >
      {all}
    </div>
  );
}
