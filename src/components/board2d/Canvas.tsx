"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { abilitySpec } from "@/lib/abilityData";
import { useIcons } from "@/lib/icons";
import { isSwipe, wheelReader, wheelZoom } from "@/lib/wheel";
import { dragTurn } from "@/lib/mapTransform";
import { blockersAt, casterOf, issuesOf, landing, lengthRange } from "@/lib/plan/place";
import { poseAt } from "@/lib/plan/clock";
import { faceAt, retarget, sendTo, shifted, turned, withMove } from "@/lib/plan/edit";
import { type P, dist, heading, simplify, within } from "@/lib/plan/geo";
import { nearestOk } from "@/lib/route";
import type { PlanMap } from "@/lib/plan/maps";
import type { AgentObj, Obj, Vec2 } from "@/lib/plan/types";
import { matrix, slide, toBox, toScreen } from "@/lib/plan/view";
import { useSize } from "../playcall/kit";
import { type Armed, desk } from "./desk";
import { Callouts, MapBase, MapLines, SiteNames, useZoomStep } from "./MapArt";
import { Handles } from "./Handles";
import { Arrow, Cover, Reach, Token, Txt, UtilIcon, colorOf } from "./marks";
import { PlanScene, playersAt } from "./Scene";
import { draft, guides } from "./drafts";
import { useStore } from "./store";

const r1 = (t: number) => Math.round(t * 10) / 10;
const MOVED = 4;
type Drag =
  | { mode: "turn"; last: P }
  | { mode: "slide"; last: P; menu: boolean }
  | { mode: "select"; from: P; had: ReadonlySet<number> }
  | { mode: "move"; from: P; objs: Obj[]; tag: string; grab: P; id: number }
  | { mode: "handle"; what: string; obj: Obj; tag: string; from: P }
  | { mode: "spin"; objs: Obj[]; tag: string; c: Vec2; from: number }
  | { mode: "draw" }
  | { mode: "two"; id: number; tag: string }
  | { mode: "run"; id: number; pts: P[] }
  | { mode: "erase"; tag: string }
  | { mode: "none" };

/** Which way a click counts: on a handle, on a thing, or on the map. */
const under = (e: Event) => {
  const t = e.target as Element | null;
  const h = t?.closest?.("[data-h]");
  const o = t?.closest?.("[data-id]");
  return { handle: h?.getAttribute("data-h") ?? null, id: o ? Number(o.getAttribute("data-id")) : null, spike: !!t?.closest?.("[data-spike]") };
};

/** Everything the pointer can do on the map. Kept in one place, apart from what is drawn. */
class Hands {
  private drag: Drag | null = null;
  private moved = false;
  private down: P = [0, 0];
  private touches = new Map<number, P>();
  private n = 0;
  private read = wheelReader();
  /** something was dragged since Space went down */
  busy = false;
  constructor(private el: () => HTMLElement | null) {}

  /** Position in the window's own pixels, whatever the page is scaled by. */
  at = (e: { clientX: number; clientY: number }): P => {
    const el = this.el();
    if (!el) return [0, 0];
    const b = el.getBoundingClientRect();
    const k = b.width / (el.offsetWidth || b.width) || 1;
    return [(e.clientX - b.left) / k, (e.clientY - b.top) / k];
  };
  box = (q: P): P => toBox(desk.view.get(), q);
  private get m(): PlanMap {
    return desk.doc.get()!.m;
  }
  private world = (p: P): Vec2 => this.m.tf.boxToWorld(p);
  private k = () => 1 / desk.view.get().z;

  /** Lines a spot up with what is already there, unless Alt is held or snapping is off. */
  snap(p: P, skip: ReadonlySet<number>, alt: boolean, stick = false): P {
    guides.set(null);
    if (alt || !desk.ui.get().look.snap) return p;
    const k = this.k();
    let x: number | undefined;
    let y: number | undefined;
    let q = p;
    const page = desk.now!.page;
    const spots = page.objs.flatMap((o): P[] => (skip.has(o.id) || o.hide ? [] : o.kind === "agent" ? [poseAt(o, this.m, desk.t).p] : "x" in o ? [this.m.tf.worldToBox([o.x, o.y])] : []));
    if (stick)
      for (const s of spots)
        if (dist(s, p) < 11 * k) {
          guides.set({ to: s });
          return s;
        }
    // only on an upright map do the guides mean anything to the eye
    if (desk.view.get().turn % 90 !== 0) return p;
    for (const s of spots) {
      if (dist(s, p) > 30 * this.m.unit) continue;
      if (x === undefined && Math.abs(s[0] - p[0]) < 5 * k) [x, q] = [s[0], [s[0], q[1]]];
      if (y === undefined && Math.abs(s[1] - p[1]) < 5 * k) [y, q] = [s[1], [q[0], s[1]]];
    }
    if (x !== undefined || y !== undefined) guides.set({ x, y });
    return q;
  }
  /** Players stand on the floor: a drop just outside it slides back in. */
  private ground(p: P): P {
    if (!desk.ui.get().look.snap || within(p, this.m.floor)) return p;
    const g = this.m.grid;
    const c = nearestOk(g, Math.floor((p[0] / 1000) * g.n), Math.floor((p[1] / 1000) * g.n));
    return c === null ? p : [(((c % g.n) + 0.5) / g.n) * 1000, ((Math.floor(c / g.n) + 0.5) / g.n) * 1000];
  }

  // ---- down
  start = (e: PointerEvent) => {
    if ((e.target as Element).closest("button,input,textarea,select,[data-ui]")) return;
    const n = desk.now;
    if (!n) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const q = this.at(e);
    this.down = q;
    this.moved = false;
    if (e.pointerType === "touch") {
      this.touches.set(e.pointerId, q);
      if (this.touches.size === 2) {
        this.drag = { mode: "none" };
        return;
      }
    }
    this.el()?.setPointerCapture(e.pointerId);
    const ui = desk.ui.get();
    if (ui.menu) desk.ui.patch({ menu: null });
    const p = this.box(q);
    const on = under(e);
    if (e.button === 1) {
      e.preventDefault();
      this.drag = { mode: "turn", last: q };
      return;
    }
    if (e.button === 2) {
      this.drag = { mode: "slide", last: q, menu: true };
      return;
    }
    if (e.button !== 0) return;
    const tag = `d${++this.n}`;
    if (ui.held) {
      this.busy = true;
      this.drag = on.id !== null ? this.grab(on.id, p, tag, false) : { mode: "turn", last: q };
      return;
    }
    if (ui.armed) {
      desk.put1(ui.armed, this.world(p), !e.altKey);
      if (!e.shiftKey) desk.arm(null);
      desk.hover.set(null);
      this.drag = { mode: "none" };
      return;
    }
    if (on.handle) {
      if (on.handle === "turn-all") {
        const c = this.middle(desk.picked);
        this.drag = { mode: "spin", objs: desk.picked, tag, c: this.world(c), from: heading(c, p) };
      } else {
        const o = desk.picked[0];
        this.drag = o ? { mode: "handle", what: on.handle, obj: o, tag, from: p } : null;
      }
      return;
    }
    this.drag = this.useTool(ui.tool, p, on, e, tag);
  };
  private grab(id: number, p: P, tag: string, shift: boolean): Drag {
    const sel = desk.ui.get().sel;
    if (!sel.has(id)) desk.pick([id], shift ? "add" : "only");
    const o = desk.objs.find((x) => x.id === id);
    const at: P = !o ? p : o.kind === "agent" ? poseAt(o, this.m, desk.t).p : "x" in o ? this.m.tf.worldToBox([o.x, o.y]) : p;
    return { mode: "move", from: p, objs: desk.picked, tag, grab: [at[0] - p[0], at[1] - p[1]], id };
  }
  private middle(objs: Obj[]): P {
    const s = objs.flatMap((o): P[] => (o.kind === "agent" ? [poseAt(o, this.m, desk.t).p] : o.kind === "line" ? o.pts.map((x) => this.m.tf.worldToBox(x)) : "x" in o ? [this.m.tf.worldToBox([o.x, o.y])] : [this.m.tf.worldToBox(o.a), this.m.tf.worldToBox(o.b)]));
    const xs = s.map((a) => a[0]);
    const ys = s.map((a) => a[1]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  }
  private useTool(tool: string, p: P, on: ReturnType<typeof under>, e: PointerEvent, tag: string): Drag {
    const u = desk.ui.get();
    const w = this.world(p);
    const open = draft.get();
    switch (tool) {
      case "select": {
        if (on.id !== null) {
          if (e.shiftKey) {
            desk.pick([on.id], "flip");
            return { mode: "none" };
          }
          return this.grab(on.id, p, tag, false);
        }
        if (e.shiftKey) return { mode: "select", from: p, had: u.sel };
        return { mode: "turn", last: this.at(e) };
      }
      case "path": {
        const o = desk.objs.find((x) => x.id === on.id);
        if (o?.kind === "agent") {
          desk.pick([o.id]);
          return { mode: "run", id: o.id, pts: [p] };
        }
        // a click on the map sends the picked player there next
        const a = desk.picked.find((x) => x.kind === "agent");
        if (a) this.send(a, p, e.altKey);
        else desk.say("Pick a player first, then click where they run");
        return { mode: "none" };
      }
      case "pen":
        draft.set({ kind: "line", pts: [p] });
        return { mode: "draw" };
      case "arrow":
      case "zone":
        if (open) {
          const first = open.pts[0];
          if (tool === "zone" && open.pts.length > 2 && dist(first, p) < 12 * this.k()) this.finish();
          else draft.set({ ...open, pts: [...open.pts.slice(0, -1), this.snap(p, new Set(), e.altKey, tool === "arrow"), p] });
          return { mode: "none" };
        }
        draft.set({ kind: tool === "zone" ? "zone" : "line", pts: [this.snap(p, new Set(), e.altKey, tool === "arrow"), p] });
        return { mode: "draw" };
      case "shape":
        draft.set({ kind: u.pen.shape, pts: [this.snap(p, new Set(), e.altKey, true), p] });
        return { mode: "draw" };
      case "text": {
        const id = desk.add((i) => ({ kind: "text", id: i, x: w[0], y: w[1], text: "", color: u.pen.color, size: 14 }), { pick: false });
        desk.use("select");
        desk.pick([id]);
        desk.ui.patch({ typing: id });
        return { mode: "none" };
      }
      case "mark": {
        const last = desk.objs.reduce((n, o) => (o.kind === "mark" ? Math.max(n, o.n) : n), 0);
        desk.add((i) => ({ kind: "mark", id: i, x: w[0], y: w[1], n: last + 1, color: u.pen.color }), { pick: false });
        return { mode: "none" };
      }
      case "ruler":
      case "eye": {
        const a = this.world(this.snap(p, new Set(), e.altKey, true));
        const id = desk.add((i) => (tool === "eye" ? { kind: "sight", id: i, a, b: a } : { kind: "measure", id: i, a, b: a, walk: u.pen.curve }), { pick: false, tag });
        return { mode: "two", id, tag };
      }
      case "spike": {
        const men = playersAt(desk.now!.page, this.m, desk.t).filter((x) => x.o.team === "atk");
        const by = men.sort((a, b) => dist(a.q.p, p) - dist(b.q.p, p))[0]?.o.id;
        desk.edit((g) => ({ ...g, plant: { t: r1(Math.max(0, desk.t)), x: w[0], y: w[1], by } }));
        desk.use("select");
        desk.say("The plant starts now and takes 4 s. Change it under Clock", true);
        return { mode: "none" };
      }
      case "erase":
        if (on.id !== null) desk.edit((g) => ({ ...g, objs: g.objs.filter((o) => o.id !== on.id || o.lock) }), tag);
        return { mode: "erase", tag };
    }
    return { mode: "none" };
  }
  private send(a: Obj, p: P, free: boolean) {
    if (a.kind !== "agent" || a.lock) return;
    const last = a.moves[a.moves.length - 1];
    const t = desk.t;
    const q = poseAt(a, this.m, t);
    const to = this.world(this.ground(p));
    // still busy: the next run starts when this one ends
    const busy = q.moving && q.leg ? q.leg.t1 : last && last.t > t ? poseAt(a, this.m, 9e9).leg!.t1 : t;
    desk.set([a.id], (o) => withMove(o as AgentObj, { t: r1(busy), to: [to], pace: last?.pace ?? "run", ...(free ? { free: true } : {}) }));
  }

  // ---- move
  move = (e: PointerEvent) => {
    const q = this.at(e);
    if (this.touches.has(e.pointerId)) {
      const before = [...this.touches.values()];
      this.touches.set(e.pointerId, q);
      if (this.touches.size === 2) {
        const now = [...this.touches.values()];
        const c0: P = [(before[0][0] + before[1][0]) / 2, (before[0][1] + before[1][1]) / 2];
        const c1: P = [(now[0][0] + now[1][0]) / 2, (now[0][1] + now[1][1]) / 2];
        desk.pan(slide(desk.view.get(), c1[0] - c0[0], c1[1] - c0[1]));
        desk.zoom(dist(now[0], now[1]) / Math.max(1, dist(before[0], before[1])), c1);
        return;
      }
    }
    const p = this.box(q);
    const ui = desk.ui.get();
    if (ui.armed || !this.drag) desk.hover.set({ at: this.world(p), alt: e.altKey });
    const d = this.drag;
    if (!d) {
      const open = draft.get();
      if (open) draft.set({ ...open, pts: [...open.pts.slice(0, -1), p] });
      return;
    }
    if (!this.moved && dist(q, this.down) < MOVED) return;
    this.moved = true;
    switch (d.mode) {
      case "turn": {
        const v = desk.view.get();
        // about the middle of the window, as if it were square
        const side = Math.min(v.w, v.h);
        const c = (x: P): Vec2 => [x[0] - (v.w - side) / 2, x[1] - (v.h - side) / 2];
        desk.turn(dragTurn(side, c(d.last), c(q)));
        d.last = q;
        return;
      }
      case "slide":
        desk.pan(slide(desk.view.get(), q[0] - d.last[0], q[1] - d.last[1]));
        d.last = q;
        return;
      case "select":
        draft.set({ kind: "select", pts: [d.from, p] });
        return;
      case "move":
        this.shift(d, p, e);
        return;
      case "handle":
        this.handle(d, p, e);
        return;
      case "spin": {
        let by = heading(this.m.tf.worldToBox(d.c), p) - d.from;
        if (!e.altKey) by = Math.round(by / 5) * 5;
        const yaw = this.m.tf.mapHeadingToYaw(by) - this.m.tf.mapHeadingToYaw(0);
        const by2 = new Map(d.objs.map((o) => [o.id, turned(o, d.c, yaw)]));
        desk.set(by2.keys(), (o) => by2.get(o.id)!, d.tag);
        return;
      }
      case "draw": {
        const o = draft.get();
        if (!o) return;
        if (o.kind === "line" && ui.tool === "pen") {
          if (dist(o.pts[o.pts.length - 1], p) > 1.5 * this.k()) draft.set({ ...o, pts: [...o.pts, p] });
        } else if (o.kind === "zone") draft.set({ ...o, pts: dist(o.pts[o.pts.length - 1], p) > 3 * this.k() ? [...o.pts, p] : o.pts });
        else draft.set({ ...o, pts: [o.pts[0], ui.tool === "arrow" ? this.straight(o.pts[0], this.snap(p, new Set(), e.altKey, true), e.shiftKey) : p] });
        return;
      }
      case "two": {
        const b = this.world(this.snap(p, new Set([d.id]), e.altKey, true));
        desk.edit((g) => ({ ...g, objs: g.objs.map((o) => (o.id === d.id && (o.kind === "measure" || o.kind === "sight") ? { ...o, b } : o)) }), d.tag);
        return;
      }
      case "run": {
        if (e.shiftKey) d.pts.push(p);
        else d.pts = [d.pts[0], p];
        draft.set({ kind: "run", pts: e.shiftKey ? d.pts : [p] });
        return;
      }
      case "erase": {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-id]");
        const id = el ? Number(el.getAttribute("data-id")) : null;
        if (id !== null) desk.edit((g) => ({ ...g, objs: g.objs.filter((o) => o.id !== id || o.lock) }), d.tag);
        return;
      }
    }
  };
  /** Shift keeps a line to steps of 15 degrees. */
  private straight(a: P, b: P, on: boolean): P {
    if (!on) return b;
    const h = (Math.round(heading(a, b) / 15) * 15 * Math.PI) / 180;
    const d = dist(a, b);
    return [a[0] + Math.sin(h) * d, a[1] - Math.cos(h) * d];
  }
  private shift(d: Extract<Drag, { mode: "move" }>, p: P, e: PointerEvent) {
    const skip = new Set(d.objs.map((o) => o.id));
    const want: P = [p[0] + d.grab[0], p[1] + d.grab[1]];
    const main = d.objs.find((o) => o.id === d.id);
    const spec = main?.kind === "ability" ? abilitySpec(main.ability) : null;
    const to = this.snap(want, skip, e.altKey);
    const from: P = [d.from[0] + d.grab[0], d.from[1] + d.grab[1]];
    const a = this.world(from);
    const b = this.world(to);
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const g = desk.now!.page;
    const at = new Map(d.objs.map((o) => [o.id, o]));
    desk.set(skip, (o) => {
      const o0 = at.get(o.id)!;
      if (o0.kind === "agent") {
        const q = poseAt(o0, this.m, desk.t).p;
        const goal = this.ground([q[0] + to[0] - from[0], q[1] + to[1] - from[1]]);
        return sendTo(o0, this.m, desk.t, g.start, this.world(goal), o0.moves[o0.moves.length - 1]?.pace ?? "run", e.altKey);
      }
      if (o0.kind === "ability" && d.objs.length === 1 && spec?.mount && !e.altKey && desk.ui.get().look.snap) {
        const pl = landing(spec, [], o0, b, o0.yaw, this.m, desk.t);
        return { ...o0, x: pl.x, y: pl.y, yaw: pl.yaw, lift: undefined };
      }
      return shifted(o0, dx, dy);
    }, d.tag);
  }
  private handle(d: Extract<Drag, { mode: "handle" }>, p: P, e: PointerEvent) {
    const [what, i] = d.what.split(":");
    const o = d.obj;
    const m = this.m;
    const w = this.world(p);
    const put = (f: (x: Obj) => Obj) => desk.set([o.id], f, d.tag);
    const at = "x" in o ? m.tf.worldToBox([o.x, o.y]) : p;
    if (what === "yaw") {
      const from = o.kind === "agent" ? poseAt(o, m, desk.t).p : at;
      let h = heading(from, p);
      if (e.shiftKey) h = Math.round(h / 15) * 15;
      const yaw = m.tf.mapHeadingToYaw(h);
      put(() => (o.kind === "agent" ? faceAt(o, m, desk.t, desk.now!.page.start, yaw) : { ...o, yaw } as Obj));
    } else if (what === "len" && o.kind === "ability") {
      const spec = abilitySpec(o.ability)!;
      const [lo, hi] = lengthRange(spec)!;
      const g = spec.zones[0].geo;
      const s = g.type === "rect" ? (g.start?.v ?? 0) : 0;
      put(() => ({ ...o, len: Math.round(Math.max(lo, Math.min(hi, dist(at, p) / m.unit - s)) * 2) / 2 }));
    } else if (what === "leg" && o.kind === "agent") {
      put(() => retarget(o, +i, this.world(this.ground(this.snap(p, new Set([o.id]), e.altKey)))));
    } else if (what === "via" && o.kind === "agent") {
      const [leg, k] = i.split("-").map(Number);
      put(() => ({ ...o, moves: o.moves.map((mv, n) => (n === leg ? { ...mv, to: mv.to.map((x, z) => (z === k ? w : x)), dur: undefined } : mv)) }));
    } else if (what === "bend" && o.kind === "agent") {
      // the middle of a run: pulling it adds a spot they go past
      const [leg, k] = i.split("-").map(Number);
      put(() => ({ ...o, moves: o.moves.map((mv, n) => (n === leg ? { ...mv, to: [...mv.to.slice(0, k), w, ...mv.to.slice(k)], dur: undefined } : mv)) }));
    } else if (what === "way" && o.kind === "ability") {
      const path = o.path ?? [];
      put(() => ({ ...o, path: +i >= path.length ? [...path, w] : path.map((x, z) => (z === +i ? w : x)) }));
    } else if (what === "pt" && o.kind === "line") {
      const q = this.world(this.snap(p, new Set([o.id]), e.altKey, true));
      put(() => ({ ...o, pts: o.pts.map((x, z) => (z === +i ? q : x)) }));
    } else if (what === "add" && o.kind === "line") {
      put(() => ({ ...o, pts: [...o.pts.slice(0, +i + 1), w, ...o.pts.slice(+i + 1)] }));
    } else if (what === "r" && o.kind === "circle") put(() => ({ ...o, r: Math.max(50, Math.hypot(w[0] - o.x, w[1] - o.y)) }));
    else if ((what === "a" || what === "b") && (o.kind === "measure" || o.kind === "sight")) {
      const q = this.world(this.snap(p, new Set([o.id]), e.altKey, true));
      put(() => ({ ...o, [what]: q }));
    } else if (what === "plant") {
      desk.edit((g) => (g.plant ? { ...g, plant: { ...g.plant, x: w[0], y: w[1] } } : g), d.tag);
    }
  }

  // ---- up
  end = (e: PointerEvent) => {
    this.touches.delete(e.pointerId);
    const d = this.drag;
    this.drag = null;
    guides.set(null);
    if (!d) return;
    const p = this.box(this.at(e));
    if (d.mode === "turn") {
      if (!this.moved) desk.drop();
      else {
        // let go near upright and it settles there
        const t = desk.view.get().turn;
        const n = Math.round(t / 90) * 90;
        if (Math.abs(t - n) < 4 && t !== n % 360) desk.turn(n - t);
      }
    } else if (d.mode === "slide" && d.menu && !this.moved) this.menu(e, p);
    else if (d.mode === "select") {
      const s = draft.get();
      draft.set(null);
      if (s) desk.pick([...d.had, ...this.inBox(s.pts[0], s.pts[1])], "add");
    } else if (d.mode === "draw") this.drawn();
    else if (d.mode === "two") {
      const o = desk.objs.find((x) => x.id === d.id);
      if (o && (o.kind === "measure" || o.kind === "sight") && Math.hypot(o.a[0] - o.b[0], o.a[1] - o.b[1]) < 40) desk.undo();
    } else if (d.mode === "run") {
      const s = draft.get();
      draft.set(null);
      const a = desk.objs.find((x) => x.id === d.id);
      if (!this.moved || a?.kind !== "agent") return;
      if (s && s.pts.length > 3) {
        const way = simplify(d.pts, 2).slice(1).map((x) => this.world(x));
        desk.set([a.id], (o) => withMove(o as AgentObj, { t: r1(desk.t), to: way, pace: "run", free: true }));
      } else this.send(a, p, e.altKey);
    } else if (d.mode === "none" && desk.ui.get().tool === "select" && !desk.ui.get().armed) desk.hover.set(null);
  };
  /** All the things inside a box drawn on screen. */
  private inBox(a: P, b: P): number[] {
    const v = desk.view.get();
    const [p, q] = [toScreen(v, a), toScreen(v, b)];
    const [x0, x1, y0, y1] = [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])];
    const inIt = (x: P) => {
      const s = toScreen(v, x);
      return s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1;
    };
    const w = (x: Vec2) => inIt(this.m.tf.worldToBox(x));
    return desk.objs.filter((o) => !o.hide && (o.kind === "agent" ? inIt(poseAt(o, this.m, desk.t).p) : o.kind === "line" ? o.pts.every(w) : "x" in o ? w([o.x, o.y]) : w(o.a) && w(o.b))).map((o) => o.id);
  }
  private drawn() {
    const o = draft.get();
    const tool = desk.ui.get().tool;
    if (!o) return;
    const k = this.k();
    if ((tool === "arrow" || tool === "zone") && !this.moved) return; // a click: more points follow
    if (tool === "zone" && o.pts.length < 4) return;
    if (tool === "shape" && dist(o.pts[0], o.pts[1]) < 6 * k) {
      draft.set(null);
      return;
    }
    if (tool === "pen" && o.pts.length < 2) {
      draft.set(null);
      return;
    }
    this.finish(true);
  }
  /** Turns the line or shape under way into an object. */
  finish = (drawn = false) => {
    const o = draft.get();
    draft.set(null);
    if (!o || !desk.now) return;
    const { pen, tool } = desk.ui.get();
    // when clicked point by point, the last one still hangs on the cursor
    const pts = drawn || o.kind === "circle" || o.kind === "box" ? o.pts : o.pts.slice(0, -1);
    const look = { color: pen.color, width: pen.width, dash: pen.dash, alpha: pen.alpha };
    const k = this.k();
    const w = (l: P[]) => l.map(this.world);
    if (o.kind === "circle") {
      const [x, y] = this.world(pts[0]);
      desk.add((id) => ({ kind: "circle", id, x, y, r: (dist(pts[0], pts[1]) / this.m.unit) * 100, ...look }), { pick: false });
    } else if (o.kind === "box") {
      // square to the screen, so it looks right however the map is turned
      const v = desk.view.get();
      const [a, b] = [toScreen(v, pts[0]), toScreen(v, pts[1])];
      desk.add((id) => ({ kind: "line", id, made: "box", closed: true, pts: w([toBox(v, a), toBox(v, [b[0], a[1]]), toBox(v, b), toBox(v, [a[0], b[1]])]), ...look }), { pick: false });
    } else if (o.kind === "zone") {
      const s = simplify(pts, 1.6 * k);
      if (s.length > 2) desk.add((id) => ({ kind: "line", id, made: "zone", closed: true, curve: pen.curve, pts: w(s), ...look }), { pick: false });
    } else if (pts.length > 1) {
      const pencil = tool === "pen";
      desk.add((id) => ({ kind: "line", id, made: pencil ? "pen" : "arrow", head: pencil ? undefined : pen.head, curve: pencil ? undefined : pen.curve, pts: w(pencil ? simplify(pts, 0.9 * k) : pts), ...look }), { pick: false });
    }
  };
  private menu(e: PointerEvent, p: P) {
    const on = under({ target: document.elementFromPoint(e.clientX, e.clientY) } as unknown as Event);
    if (on.id !== null && !desk.ui.get().sel.has(on.id)) desk.pick([on.id]);
    const q = this.at(e);
    desk.ui.patch({ menu: { x: q[0], y: q[1], at: this.world(p), id: on.id } });
  }
  double = (e: MouseEvent) => {
    if ((e.target as Element).closest("button,input,textarea,[data-ui]")) return;
    const open = draft.get();
    if (open && (open.kind === "line" || open.kind === "zone")) {
      // the second click of the pair added the same spot again
      const pts = open.pts;
      draft.set({ ...open, pts: pts.length > 3 && dist(pts[pts.length - 2], pts[pts.length - 3]) < 6 * this.k() ? [...pts.slice(0, -2), pts[pts.length - 1]] : pts });
      this.finish();
      return;
    }
    const o = desk.objs.find((x) => x.id === under(e).id);
    if (o?.kind === "text") desk.ui.patch({ typing: o.id });
    else if (o?.kind === "line" || o?.kind === "circle") desk.ui.patch({ typing: o.id });
    else if (o) desk.closeUp([o.kind === "agent" ? poseAt(o, this.m, desk.t).p : "x" in o ? this.m.tf.worldToBox([o.x, o.y]) : this.m.tf.worldToBox(o.a)]);
  };
  wheel = (e: WheelEvent) => {
    if ((e.target as Element).closest("[data-ui]")) return;
    e.preventDefault();
    if (this.read(e) === "slide" && isSwipe(e)) desk.pan(slide(desk.view.get(), -e.deltaX, -e.deltaY));
    else desk.zoom(wheelZoom(e), this.at(e));
  };
  cancel = () => {
    this.drag = null;
    this.touches.clear();
    guides.set(null);
    if (desk.ui.get().tool === "select") draft.set(null);
  };
  leave = () => {
    if (!this.drag) desk.hover.set(null);
  };
}

/** Where an armed player or ability would land, with its range and whether that works. */
function Ghost({ m, a }: { m: PlanMap; a: Armed }) {
  const h = useStore(desk.hover, (x) => x);
  const t = useStore(desk.clock, (c) => c.t);
  const n = useStore(desk.doc, (d) => d);
  const icons = useIcons();
  if (!h || !n || !desk.now) return null;
  const { plan, page } = desk.now;
  const color = colorOf(a.team, plan.us);
  const q = desk.aim(a, h.at, !h.alt);
  const p = m.tf.worldToBox([q.x, q.y]);
  if (a.kind === "agent") return <Token x={p[0]} y={p[1]} h={m.tf.yawToMapHeading(q.yaw)} src={icons.agent(a.agent)} color={color} dim={0.75} name={a.name} />;
  const spec = abilitySpec(a.ability);
  if (!spec) return <UtilIcon x={p[0]} y={p[1]} src={icons.ability(a.ability)?.src ?? null} color={color} />;
  const c = casterOf(page.objs, a);
  const from = c && poseAt(c, m, t).p;
  const cw = from && m.tf.boxToWorld(from);
  const bad = issuesOf(spec, q, cw ? { x: cw[0], y: cw[1], name: desk.nameOf(c!) } : null, m);
  const far = from && spec.cast.mode !== "self" && spec.cast.mode !== "fixed-forward";
  return (
    <g pointerEvents="none">
      {from && <Reach m={m} from={from} range={spec.cast.range?.v} fixed={spec.cast.fixed?.v} />}
      <Cover o={{ id: 0, ...q }} spec={spec} m={m} b={blockersAt(page, m, t)} color={color} mood={bad.length ? "bad" : "ghost"} left={null} />
      {far && dist(from, p) > 2 && (
        <>
          <Arrow pts={[from, p]} color="#FDE68A" w={1.4} dash="5 5" head={false} casing={false} />
          <Txt p={[(from[0] + p[0]) / 2, (from[1] + p[1]) / 2]} color="#FDE68A" size={12.5} dy={-8}>
            {(dist(from, p) / m.unit).toFixed(1)} m
          </Txt>
        </>
      )}
      <UtilIcon x={p[0]} y={p[1]} src={icons.ability(a.ability)?.src ?? null} color={color} bad={bad.length > 0} />
      {bad[0] && (
        <Txt p={p} color="#FCA5A5" size={12.5} dy={34}>
          {bad[0]}
        </Txt>
      )}
    </g>
  );
}
function Drafts() {
  const d = useStore(draft, (x) => x);
  const g = useStore(guides, (x) => x);
  const { pen, look } = useStore(desk.ui, (u) => u);
  const v = useStore(desk.view, (x) => x);
  void look;
  const ns = { vectorEffect: "non-scaling-stroke" as const };
  let art: ReactNode = null;
  if (d?.kind === "select") {
    const [a, b] = [toScreen(v, d.pts[0]), toScreen(v, d.pts[1])];
    const c = [a, [b[0], a[1]] as P, b, [a[0], b[1]] as P].map((q) => toBox(v, q));
    art = <path d={`M${c.map((q) => q.join(" ")).join("L")}Z`} fill="#38BDF8" fillOpacity={0.08} stroke="#fff" strokeWidth={1.4} strokeDasharray="5 4" style={ns} />;
  } else if (d?.kind === "circle") art = <circle cx={d.pts[0][0]} cy={d.pts[0][1]} r={dist(d.pts[0], d.pts[1])} fill={pen.color} fillOpacity={0.14} stroke={pen.color} strokeWidth={pen.width} style={ns} />;
  else if (d?.kind === "box") {
    const [a, b] = [toScreen(v, d.pts[0]), toScreen(v, d.pts[1])];
    const c = [a, [b[0], a[1]] as P, b, [a[0], b[1]] as P].map((q) => toBox(v, q));
    art = <path d={`M${c.map((q) => q.join(" ")).join("L")}Z`} fill={pen.color} fillOpacity={0.14} stroke={pen.color} strokeWidth={pen.width} style={ns} />;
  } else if (d?.kind === "zone") art = <path d={`M${d.pts.map((q) => q.join(" ")).join("L")}Z`} fill={pen.color} fillOpacity={0.14} stroke={pen.color} strokeWidth={pen.width} strokeLinejoin="round" style={ns} />;
  else if (d?.kind === "line") art = <Arrow pts={d.pts} color={pen.color} w={pen.width} opacity={pen.alpha} head={pen.head && desk.ui.get().tool === "arrow"} smooth={pen.curve || desk.ui.get().tool === "pen"} />;
  return (
    <g pointerEvents="none">
      {art}
      {g?.x !== undefined && <line x1={g.x} x2={g.x} y1={-200} y2={1200} stroke="#7DD3FC" strokeWidth={1} strokeDasharray="4 4" style={ns} />}
      {g?.y !== undefined && <line y1={g.y} y2={g.y} x1={-200} x2={1200} stroke="#7DD3FC" strokeWidth={1} strokeDasharray="4 4" style={ns} />}
      {g?.to && <circle cx={g.to[0]} cy={g.to[1]} r={18 / v.z} fill="none" stroke="#7DD3FC" strokeWidth={1.6} style={ns} />}
    </g>
  );
}

/** Spots players stand on, so callouts can make way for them. Rounded, so names don't flicker while they run. */
const busyOf = (page: Parameters<typeof playersAt>[0], m: PlanMap, t: number) =>
  playersAt(page, m, t)
    .map((x) => x.q.p.map((v) => Math.round(v / 8) * 8).join())
    .join(";");

export const hands = { now: null as Hands | null };

/** The map with the open page on it. */
export function Canvas({ layers, over }: { /** scouting drawn under and over the plan */ layers?: { under?: ReactNode; over?: ReactNode; plan?: number }; over?: ReactNode }) {
  const [ref, w, h] = useSize();
  const world = useRef<SVGGElement>(null);
  const doc = useStore(desk.doc, (d) => d);
  const t = useStore(desk.clock, (c) => c.t);
  const ui = useStore(desk.ui, (u) => u);
  const zoom = useZoomStep(desk.view);
  const m = doc?.m;

  useLayoutEffect(() => desk.size(w, h), [w, h]);
  // moving the map changes one transform and two CSS values; nothing is drawn again
  useLayoutEffect(() => {
    const put = () => {
      const g = world.current;
      const v = desk.view.get();
      if (!g) return;
      g.setAttribute("transform", matrix(v));
      g.style.setProperty("--k", String(1 / v.z));
      g.style.setProperty("--r", `${-v.turn}deg`);
    };
    put();
    return desk.view.watch(put);
  }, [m]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const x = new Hands(() => el);
    hands.now = x;
    const stop = (e: Event) => e.preventDefault();
    const on: [string, (e: never) => void, AddEventListenerOptions?][] = [
      ["pointerdown", x.start],
      ["pointermove", x.move],
      ["pointerup", x.end],
      ["pointercancel", x.cancel],
      ["pointerleave", x.leave],
      ["dblclick", x.double],
      ["wheel", x.wheel, { passive: false }],
      ["contextmenu", stop],
    ];
    for (const [k, f, o] of on) el.addEventListener(k, f as EventListener, o);
    return () => {
      for (const [k, f, o] of on) el.removeEventListener(k, f as EventListener, o);
      hands.now = null;
    };
  }, [ref]);

  const plan = doc?.hist.now;
  const page = plan && (plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0]);
  const avoid = useMemo(() => (page && m && ui.show.agents ? busyOf(page, m, t) : ""), [page, m, t, ui.show.agents]);
  const busy = ui.armed || (ui.tool !== "select" && !ui.held);
  return (
    <div ref={ref} className={`b2-map${busy ? " busy" : ""}${ui.held ? " held" : ""}`} data-testid="board-2d" data-tool={ui.tool}>
      <svg width={w} height={h} role="img" aria-label={plan ? `${plan.name} on ${plan.map}` : "Map"}>
        <g ref={world}>
          {m && page && plan && (
            <>
              <MapBase m={m} light={ui.look.light} />
              {layers?.under}
              <MapLines m={m} walls={ui.look.walls} />
              <SiteNames m={m} size={ui.look.text} />
              {ui.show.callouts && <Callouts m={m} zoom={zoom} size={ui.look.text} avoid={avoid} />}
              <PlanScene plan={plan} page={page} m={m} t={t} zoom={zoom} show={ui.show} strength={ui.look.cover} sel={ui.sel} live dim={layers?.plan ?? 1} />
              {layers?.over}
              <Handles m={m} page={page} sel={ui.sel} t={t} us={plan.us} zoom={zoom} />
              <Drafts />
              {ui.armed && <Ghost m={m} a={ui.armed} />}
            </>
          )}
        </g>
      </svg>
      {over}
    </div>
  );
}
