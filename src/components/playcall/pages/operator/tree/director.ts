import { easeCubicInOut, easeCubicOut, interpolateZoom, type ZoomView } from "d3";
import { animate, type AnimationPlaybackControls } from "motion";
import { Position, type Edge as RFEdge, type Node as RFNode, type Viewport } from "@xyflow/react";

/**
 * One clock for everything that moves on the canvas. D3 says where things belong, this turns a change between two of
 * those layouts into one Motion animation, and React Flow gets nodes, edges and viewport from it frame by frame.
 */

/** Where a node belongs. Spots are relative to `base` when it is set, and polar ones travel along arcs around it. */
export interface Item {
  id: string;
  type: string;
  x: number;
  y: number;
  r: number;
  base?: string;
  polar?: boolean;
  o?: number;
  z?: number;
  /** grows out of this node when it appears, and folds back into it when it goes */
  parent?: string;
  data: Record<string, unknown>;
  /** stays where it belongs and only fades, instead of growing out of its parent */
  fade?: boolean;
  /** pointer and keyboard reach it */
  hit?: boolean;
  name?: string;
  label?: LabelSpec;
}
export interface LabelSpec {
  title: string;
  sub?: string;
  rank: number;
  want: Spot[];
  size?: "l" | "m" | "s";
  /** free pixels between node and label */
  gap?: number;
  /** world units the node reaches past its radius */
  out?: number;
}
export type Spot = "below" | "above" | "right" | "left" | "in";
export interface Link {
  id: string;
  type: string;
  source: string;
  target: string;
  data?: Record<string, unknown>;
  o?: number;
  z?: number;
}
export interface Frame {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Scene {
  key: string;
  items: Item[];
  links: Link[];
  frame: Frame;
  /** free pixels around the frame: top, right, bottom, left */
  pad?: [number, number, number, number];
  /** node that fills the picture, for zooming back out */
  focus: string;
  /** what stays in sight when the picture is larger than the canvas, in world units */
  eye: [number, number];
}
/** The smallest a scene is framed: below this the circles are too small for what is written in them, and the hand moves the picture instead. */
const LEAST = 0.5;

/** Where a node is right now, in world units. */
export interface Geo {
  x: number;
  y: number;
  r: number;
  o: number;
}
interface Tween {
  item: Item;
  base: string | null;
  polar: boolean;
  a: [number, number];
  b: [number, number];
  r: [number, number];
  o: [number, number];
  /** share of the flight it waits, so branches grow one after the other */
  wait: number;
  gone: boolean;
}

const HANDLES = [
  { type: "source" as const, position: Position.Bottom, x: 0, y: 0, width: 1, height: 1 },
  { type: "target" as const, position: Position.Top, x: 0, y: 0, width: 1, height: 1 },
];
const UNIT = { width: 1, height: 1 };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const toPolar = (x: number, y: number, like: number): [number, number] => {
  const d = Math.hypot(x, y);
  return d < 1e-6 ? [like, 0] : [Math.atan2(y, x), d];
};
/** The same angle, written so that the way to it is the short one. */
const near = (a: number, to: number) => a + Math.round((to - a) / (2 * Math.PI)) * 2 * Math.PI;
// van Wijk and Nuij's flight, a little flatter than the default. The published types leave rho out.
const travel = (interpolateZoom as unknown as { rho(r: number): typeof interpolateZoom }).rho(1.1);
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface Out {
  nodes(n: RFNode[]): void;
  edges(e: RFEdge[]): void;
  viewport(v: Viewport): void;
  /** the flight is over, or the hand let go: time for work that only the resting picture needs */
  settled(): void;
}

export class Director {
  readonly geo = new Map<string, Geo>();
  scene: Scene | null = null;
  view: Viewport = { x: 0, y: 0, zoom: 1 };
  /** zoom the scene was framed with */
  fitted = 1;
  /** zoom that shows all of the scene, smaller than `fitted` when the browser is zoomed in */
  whole = 1;
  w = 1;
  h = 1;
  /** size of the canvas without the zoom of the browser, or 0 when that is its size now */
  fullW = 0;
  fullH = 0;
  flying = false;
  /** size of everything that is written on the picture, 1 or more */
  ui = 1;
  private out: Out;
  private nodes = new Map<string, RFNode>();
  private links = new Map<string, { link: Link; o: [number, number]; gone: boolean }>();
  private run: AnimationPlaybackControls | null = null;
  private free = false;
  private flight: { tweens: Map<string, Tween>; order: Tween[]; camera: ((t: number) => ZoomView) | null } | null = null;

  constructor(out: Out) {
    this.out = out;
  }

  /**
   * The viewport that shows a scene's frame. Where that would make it too small to read, or take back the zoom of the
   * browser, it shows the part around the scene's eye, unless `all` of it is asked for.
   */
  frame(s: Scene, all = false): Viewport {
    const [t, r, b, l] = (s.pad ?? [40, 40, 40, 40]).map((x) => x * this.ui);
    const { x0, y0, x1, y1 } = s.frame;
    const fit = (w: number, h: number) => Math.max(0.05, Math.min((w - l - r) / Math.max(1e-6, x1 - x0), (h - t - b) / Math.max(1e-6, y1 - y0)));
    this.whole = fit(this.w, this.h);
    const zoom = all ? this.whole : Math.max(this.whole, LEAST * this.ui, this.fullW ? fit(this.fullW, this.fullH) : 0);
    /** The middle of what is shown along one axis: of the frame when it fits, else as close to the eye as the frame goes. */
    const middle = (from: number, to: number, eye: number, room: number) => {
      const half = room / zoom / 2;
      return to - from <= 2 * half + 1e-6 ? (from + to) / 2 : Math.max(from + half, Math.min(to - half, eye));
    };
    const [w, h] = [Math.max(1, this.w - l - r), Math.max(1, this.h - t - b)];
    return { zoom, x: l + w / 2 - middle(x0, x1, s.eye[0], w) * zoom, y: t + h / 2 - middle(y0, y1, s.eye[1], h) * zoom };
  }
  /** Moves the picture just far enough to show a node that the keyboard reached. False when it was in sight. */
  reveal(id: string) {
    const g = this.geo.get(id);
    if (!g || this.flying) return false;
    const v = this.view;
    const by = (at: number, r: number, room: number) => {
      const edge = Math.min(24 * this.ui + r, room / 2);
      return at < edge ? edge - at : at > room - edge ? room - edge - at : 0;
    };
    const r = g.r * v.zoom;
    const [dx, dy] = [by(g.x * v.zoom + v.x, r, this.w), by(g.y * v.zoom + v.y, r, this.h)];
    if (!dx && !dy) return false;
    this.view = { ...v, x: v.x + dx, y: v.y + dy };
    this.out.viewport(this.view);
    return true;
  }
  /** The hand took over. The layout still finishes, the camera does not. */
  release() {
    if (this.flying) this.free = true;
  }
  moved(v: Viewport) {
    this.view = v;
  }
  /** Back to the frame of the scene, layout untouched. */
  refit() {
    if (this.scene) this.show(this.scene, 0.6, true);
    return this.scene && this.frame(this.scene, true);
  }

  show(scene: Scene, seconds: number, cameraOnly = false) {
    const first = !this.scene;
    const before = this.flight;
    this.run?.stop();
    this.run = null;
    this.scene = scene;
    this.free = false;
    const to = this.frame(scene, cameraOnly);
    this.fitted = to.zoom;
    const target = new Map(scene.items.map((i) => [i.id, i]));

    // ---- where everything ends, in world units
    const end = new Map<string, Geo>();
    const settle = (i: Item): Geo => {
      let g = end.get(i.id);
      if (!g) {
        const b = i.base ? settle(target.get(i.base)!) : { x: 0, y: 0 };
        const [dx, dy] = i.polar ? [Math.cos(i.x) * i.y, Math.sin(i.x) * i.y] : [i.x, i.y];
        end.set(i.id, (g = { x: b.x + dx, y: b.y + dy, r: i.r, o: i.o ?? 1 }));
      }
      return g;
    };
    scene.items.forEach(settle);

    // ---- one tween a node: from where it is, or out of its parent
    const tweens = new Map<string, Tween>();
    const here = (id: string | undefined): Geo | null => {
      let at = id;
      while (at) {
        const g = this.geo.get(at);
        if (g && g.o > 0.02) return g;
        at = at.includes("/") ? at.slice(0, at.lastIndexOf("/")) : undefined;
      }
      return null;
    };
    const grown = new Map<string, number>();
    for (const i of scene.items) {
      const now = this.geo.get(i.id);
      const from = now ?? (i.fade ? null : here(i.parent));
      const base = i.base ?? null;
      const origin = base ? (this.geo.get(base) ?? end.get(base)!) : { x: 0, y: 0 };
      let b: [number, number] = [i.x, i.y];
      let a: [number, number] = b;
      if (from) {
        const [dx, dy] = [from.x - origin.x, from.y - origin.y];
        if (i.polar) {
          a = toPolar(dx, dy, i.x);
          b = [near(i.x, a[0]), i.y];
        } else a = [dx, dy];
      }
      const k = grown.get(i.parent ?? "") ?? 0;
      if (!now) grown.set(i.parent ?? "", k + 1);
      tweens.set(i.id, { item: i, base, polar: !!i.polar, a, b, r: [now?.r ?? (i.fade ? i.r : 0), i.r], o: [now?.o ?? 0, i.o ?? 1], wait: now ? 0 : i.fade ? 0.3 : Math.min(0.42, 0.16 + k * 0.016), gone: false });
    }
    for (const [id, g] of this.geo) {
      if (target.has(id)) continue;
      const was = before?.tweens.get(id)?.item ?? (this.nodes.get(id)?.data.item as Item | undefined);
      if (!was) continue;
      let p = was.fade ? undefined : was.parent;
      while (p && !end.has(p)) p = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : undefined;
      const e = p ? end.get(p)! : { ...g, r: g.r, o: 0 };
      tweens.set(id, { item: was, base: null, polar: false, a: [g.x, g.y], b: [e.x, e.y], r: [g.r, p ? Math.min(g.r, e.r) * 0.3 : was.fade ? g.r : g.r * 0.6], o: [g.o, 0], wait: 0, gone: true });
    }
    // parents first, so a child finds where its base is in this frame
    const order: Tween[] = [];
    const seen = new Set<string>();
    const add = (t: Tween) => {
      if (seen.has(t.item.id)) return;
      seen.add(t.item.id);
      if (t.base) add(tweens.get(t.base)!);
      order.push(t);
    };
    tweens.forEach(add);

    const keep = new Set(scene.links.map((l) => l.id));
    for (const l of scene.links) {
      const old = this.links.get(l.id);
      this.links.set(l.id, { link: l, o: [old ? this.linkO(old) : 0, l.o ?? 1], gone: false });
    }
    for (const [id, l] of this.links) if (!keep.has(id)) this.links.set(id, { link: l.link, o: [this.linkO(l), 0], gone: true });
    this.at = 0;

    const v = this.view;
    const z0: ZoomView = [(this.w / 2 - v.x) / v.zoom, (this.h / 2 - v.y) / v.zoom, this.w / v.zoom];
    const z1: ZoomView = [(this.w / 2 - to.x) / to.zoom, (this.h / 2 - to.y) / to.zoom, this.w / to.zoom];
    const path = travel(z0, z1);
    const still = Math.hypot(z0[0] - z1[0], z0[1] - z1[1]) < 0.01 && Math.abs(z0[2] - z1[2]) < 0.01;
    this.flight = { tweens, order, camera: still ? null : path };
    const s = first || calm() ? 0 : cameraOnly ? seconds : Math.max(seconds, Math.min(1.5, (path.duration / 1000) * 0.8));
    if (!s) return this.done();
    this.flying = true;
    this.run = animate(0, 1, { duration: s, ease: "linear", onUpdate: (t) => this.step(t), onComplete: () => this.done() });
  }
  private at = 0;
  private linkO(l: { o: [number, number]; gone: boolean }) {
    const t = l.gone ? easeCubicOut(Math.min(1, this.at / 0.4)) : easeCubicInOut(Math.max(0, Math.min(1, (this.at - 0.3) / 0.6)));
    return lerp(l.o[0], l.o[1], this.at >= 1 ? 1 : t);
  }
  private done() {
    this.step(1);
    const f = this.flight;
    if (f)
      for (const [id, t] of f.tweens)
        if (t.gone) {
          this.geo.delete(id);
          this.nodes.delete(id);
        }
    for (const [id, l] of this.links) if (l.gone) this.links.delete(id);
    this.flight = null;
    this.flying = false;
    this.run = null;
    this.push();
    this.out.settled();
  }
  private step(t: number) {
    const f = this.flight;
    if (!f) return;
    this.at = t;
    for (const w of f.order) {
      const span = 1 - w.wait;
      const raw = Math.max(0, Math.min(1, (t - w.wait) / span));
      const e = easeCubicInOut(raw);
      const p: [number, number] = [lerp(w.a[0], w.b[0], e), lerp(w.a[1], w.b[1], e)];
      const base = w.base ? this.geo.get(w.base)! : { x: 0, y: 0 };
      const g: Geo = {
        x: base.x + (w.polar ? Math.cos(p[0]) * p[1] : p[0]),
        y: base.y + (w.polar ? Math.sin(p[0]) * p[1] : p[1]),
        r: Math.max(0.01, lerp(w.r[0], w.r[1], e)),
        o: lerp(w.o[0], w.o[1], w.gone ? easeCubicOut(Math.min(1, raw / 0.55)) : e),
      };
      this.geo.set(w.item.id, g);
    }
    if (f.camera && !this.free) {
      const [cx, cy, width] = f.camera(easeCubicInOut(t));
      const zoom = this.w / width;
      this.view = { x: this.w / 2 - cx * zoom, y: this.h / 2 - cy * zoom, zoom };
      this.out.viewport(this.view);
    }
    this.push();
  }
  /** Hands the picture to React Flow. A node that did not change keeps its object, so React leaves it alone. */
  private push() {
    const live = this.flight ? this.flight.order.map((t) => t.item) : this.scene!.items;
    const nodes = live.map((i): RFNode => {
      const g = this.geo.get(i.id)!;
      const old = this.nodes.get(i.id);
      const hit = i.hit !== false && g.o > 0.3;
      if (old && old.data === i.data && old.position.x === g.x && old.position.y === g.y && old.style?.opacity === g.o && (old.style as Record<string, unknown>)["--r"] === g.r && old.focusable === hit) return old;
      i.data.item ??= i;
      const n: RFNode = {
        id: i.id,
        type: i.type,
        position: { x: g.x, y: g.y },
        ...UNIT,
        measured: UNIT,
        handles: HANDLES,
        data: i.data,
        zIndex: i.z ?? 1,
        focusable: hit,
        selectable: false,
        ariaRole: hit ? "button" : "presentation",
        ariaLabel: i.name,
        className: hit ? "hit" : "still",
        style: { opacity: g.o, "--r": g.r, pointerEvents: hit ? "all" : "none" } as RFNode["style"],
      };
      this.nodes.set(i.id, n);
      return n;
    });
    this.out.nodes(nodes);
    const edges: RFEdge[] = [];
    for (const l of this.links.values()) {
      if (!this.geo.has(l.link.source) || !this.geo.has(l.link.target)) continue;
      edges.push({ id: l.link.id, type: l.link.type, source: l.link.source, target: l.link.target, data: l.link.data, zIndex: l.link.z ?? 0, style: { opacity: this.flight ? this.linkO(l) : l.o[1] }, focusable: false, selectable: false, ariaRole: "presentation" });
    }
    this.out.edges(edges);
  }
  stop() {
    this.run?.stop();
  }
}
