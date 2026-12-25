"use client";

/**
 * The tactics board's working state and everything that can be done to it. It lives outside React
 * so dragging, zooming and playing back stay smooth, and so the top and bottom bars of the app can
 * reach it. One board is open at a time.
 */
import { abilitySpec } from "@/lib/abilityData";
import { agentName } from "@/lib/playcall/names";
import {
  type History,
  type Layer,
  addPhase,
  backTo,
  begin,
  change,
  clearLayer,
  copyOf,
  copyPage,
  group,
  isBlank,
  keepVersion,
  newPage,
  newPlan,
  nextId,
  nudge,
  onPage,
  order,
  patch,
  redo,
  remove,
  shifted,
  uid,
  undo,
  whole,
} from "@/lib/plan/edit";
import { downAt, eventsOf, poseAt, stamp, walkTo } from "@/lib/plan/clock";
import { type P, dist, len } from "@/lib/plan/geo";
import { type PlanMap, calloutAt, loadMap, toFloor } from "@/lib/plan/maps";
import { type Shelf, loadShelf, plansKey, readPlan, saveShelf, takeIncoming } from "@/lib/plan/persist";
import { casterOf, landing, turns } from "@/lib/plan/place";
import type { AbilityObj, AgentObj, Basis, Dash, Obj, Page, Plan, Slot, Team, Vec2 } from "@/lib/plan/types";
import { type Inset, type View, between, fit, hold, turnTo, zoomAt } from "@/lib/plan/view";
import { Store } from "./store";

export type Tool = "select" | "path" | "arrow" | "pen" | "zone" | "shape" | "text" | "mark" | "ruler" | "eye" | "spike" | "erase";
export type Tab = "clock" | "map" | "them" | "check" | "notes";
export type Over = "library" | "present" | "keys" | "compare" | null;
/** What the open plan is compared with. */
export type Other = { kind: "plan"; id: string; page?: string; v?: number } | { kind: "round"; id: string };
export interface Armed {
  kind: "agent" | "ability";
  team: Team;
  agent: string;
  name?: string;
  ability?: string;
  by?: number;
}
export interface Pen {
  color: string;
  width: number;
  dash: Dash;
  alpha: number;
  head: boolean;
  curve: boolean;
  shape: "circle" | "box";
}
/** What the board draws. Kept between visits. */
export interface Shown {
  callouts: boolean;
  names: boolean;
  cones: boolean;
  ranges: boolean;
  runs: boolean;
  agents: boolean;
  utility: boolean;
  drawings: boolean;
  /** what the opponent does here, over the plan */
  usual: boolean;
  /** every run and piece of utility at once, whatever the clock says */
  all: boolean;
}
/** How the map itself looks. */
export interface Look {
  /** 0.6 to 1.6 */
  light: number;
  /** 0.4 to 1.6 */
  walls: number;
  /** strength of the utility areas, 0.4 to 1.4 */
  cover: number;
  /** size of the callouts, 0.8 to 1.6 */
  text: number;
  snap: boolean;
}
interface Doc {
  map: string;
  m: PlanMap;
  hist: History;
  shelf: Plan[];
  page: string;
  /** when the browser last took it, or false when it had no room */
  saved: number | false;
  dirty: boolean;
}
interface Ui {
  tool: Tool;
  armed: Armed | null;
  sel: ReadonlySet<number>;
  held: boolean;
  pen: Pen;
  tab: Tab;
  kit: boolean;
  side: boolean;
  full: boolean;
  view3d: boolean;
  no3d: string | null;
  show: Shown;
  look: Look;
  over: Over;
  /** what the list of plans opens on */
  libTab: "plans" | "rounds" | "start";
  menu: { x: number; y: number; at: Vec2; id: number | null } | null;
  /** a short word about what just happened, with a way back */
  note: { text: string; undo?: boolean; at: number } | null;
  /** text being typed on the map */
  typing: number | null;
  /** a step that needs a yes first */
  asking: "clear" | "plan" | "page" | null;
}
/** Which parts of the opponent's rounds are on the map. */
export interface Scout {
  heat: boolean;
  spots: boolean;
  used: boolean;
  moves: boolean;
  first: boolean;
  plants: boolean;
  /** one of their players only */
  who: string | null;
  site: string | null;
  won: "all" | "won" | "lost";
}
interface Clock {
  t: number;
  playing: boolean;
  rate: number;
}

const PREFS = "scout.board.prefs";
const SHOW: Shown = { callouts: true, names: true, cones: false, ranges: true, runs: true, agents: true, utility: true, drawings: true, usual: false, all: false };
const LOOK: Look = { light: 1, walls: 1, cover: 1, text: 1, snap: true };
const PEN: Pen = { color: "#38BDF8", width: 3, dash: 0, alpha: 1, head: true, curve: false, shape: "circle" };
export const DEFAULT_LOOK = LOOK;
export const COLORS = ["#38BDF8", "#FB7185", "#FACC15", "#4ADE80", "#EAF0F9"];
const NONE: ReadonlySet<number> = new Set();

/** Something from a recorded round or a habit that staff move is no longer recorded: from then on it is our plan, or our guess about them. */
function madeOurs(was: Obj, is: Obj, us: Team): Obj {
  if (is === was) return is;
  const basis = (team: Team): Basis => (team === us ? "placed" : "guess");
  if (is.kind === "agent" && was.kind === "agent" && is.basis !== "placed" && is.basis !== "guess" && (is.x !== was.x || is.y !== was.y || is.moves !== was.moves)) return { ...is, basis: basis(is.team), soft: undefined, often: undefined };
  // moved by hand, it is where staff want it to land, not where it was thrown from
  if (is.kind === "ability" && was.kind === "ability" && is.thrown && (is.x !== was.x || is.y !== was.y)) return { ...is, basis: basis(is.team), thrown: undefined };
  return is;
}

const quiet = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

class Desk {
  doc = new Store<Doc | null>(null);
  ui = new Store<Ui>({ tool: "select", armed: null, sel: NONE, held: false, pen: PEN, tab: "clock", kit: true, side: true, full: false, view3d: false, no3d: null, show: SHOW, look: LOOK, over: null, libTab: "plans", menu: null, note: null, typing: null, asking: null });
  scout = new Store<Scout>({ heat: true, spots: true, used: false, moves: false, first: false, plants: false, who: null, site: null, won: "all" });
  cmp = new Store<{ b: Other | null; how: "side" | "over"; by: "plant" | "clock" }>({ b: null, how: "side", by: "plant" });
  clock = new Store<Clock>({ t: 0, playing: false, rate: 1 });
  view = new Store<View>({ w: 0, h: 0, x: 500, y: 500, z: 0.8, turn: 0, whole: true });
  /** where the pointer is on the map, while something is being placed or measured */
  hover = new Store<{ at: Vec2; alt: boolean } | null>(null);
  /** the plan's opponent and fives, filled in by the page when match data is there */
  fives: { us: Slot[]; them: Slot[]; usName?: string; against?: { id: string; name: string }; side: Team } = { us: [], them: [], side: "def" };
  private pad: Inset = { l: 60, r: 24, t: 58, b: 24 };
  private clip: Obj[] = [];
  private pasted = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private anim = 0;
  private loop = 0;
  private opening = "";

  // ---- opening and saving
  async open(map: string) {
    if (this.doc.get()?.map === map) {
      this.takeNew();
      return;
    }
    this.flush();
    this.opening = map;
    const m = await loadMap(map);
    if (this.opening !== map || this.doc.get()?.map === map) return;
    const s = loadShelf(map, m.tf);
    this.pause();
    this.readPrefs();
    this.sit(map, m, s.plans, s.open);
    this.takeNew();
  }
  private sit(map: string, m: PlanMap, plans: Plan[], open: string) {
    const now = plans.find((p) => p.id === open) ?? plans[0];
    this.doc.set({ map, m, hist: begin(now), shelf: plans, page: now.pages[0].id, saved: now.saved, dirty: false });
    this.ui.patch({ sel: NONE, armed: null, menu: null, typing: null, tool: "select" });
    this.cmp.patch({ b: null });
    this.clock.patch({ t: now.pages[0].start, playing: false });
    this.whole(false);
  }
  private brought: { map: string; plan: Plan; t: number } | null = null;
  /** Something from another page of the app, put on the board as soon as it shows that map. */
  bring = (b: { map: string; plan: Plan; t: number }) => {
    this.brought = b;
  };
  /** Opens what another page or Ask AI handed over, if there is something new. */
  takeNew = () => {
    const d = this.doc.get();
    if (!d) return;
    const b = this.brought;
    if (b?.map === d.map) {
      this.brought = null;
      const had = b.plan.round ? this.plans().find((x) => x.round === b.plan.round && x.from === b.plan.from) : undefined;
      if (had) this.openPlan(had.id);
      else this.addPlan(b.plan);
      this.ui.patch({ over: null, tab: "clock" });
      this.seek(b.t);
    }
    const p = takeIncoming(d.map, d.m.tf);
    if (p) this.addPlan(p, "Drawn by Ask AI. Your other plans are in the list.");
  };
  private readPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}") as { show?: Partial<Shown>; look?: Partial<Look>; pen?: Partial<Pen>; kit?: boolean; side?: boolean };
      this.ui.set((u) => ({ ...u, show: { ...SHOW, ...p.show }, look: { ...LOOK, ...p.look }, pen: { ...PEN, ...p.pen }, kit: p.kit ?? true, side: p.side ?? true }));
    } catch {
      // storage blocked: the usual look
    }
  }
  private keepPrefs() {
    const { show, look, pen, kit, side } = this.ui.get();
    try {
      localStorage.setItem(PREFS, JSON.stringify({ show, look, pen, kit, side }));
    } catch {
      // storage blocked: it lasts until the page is closed
    }
  }
  setShow = (p: Partial<Shown>) => {
    this.ui.set((u) => ({ ...u, show: { ...u.show, ...p } }));
    this.keepPrefs();
  };
  setLook = (p: Partial<Look>) => {
    this.ui.set((u) => ({ ...u, look: { ...u.look, ...p } }));
    this.keepPrefs();
  };
  panels = (p: { kit?: boolean; side?: boolean }) => {
    this.ui.patch(p);
    this.keepPrefs();
  };
  /** Every plan of this map, the open one as it is now. */
  plans = (): Plan[] => {
    const d = this.doc.get();
    return d ? d.shelf.map((p) => (p.id === d.hist.now.id ? d.hist.now : p)) : [];
  };
  private put(f: (d: Doc) => Doc) {
    this.doc.set((d) => (d ? { ...f(d), dirty: true } : d));
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(this.flush, 500);
  }
  flush = () => {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const d = this.doc.get();
    if (!d?.dirty) return;
    const shelf: Shelf = { v: 3, open: d.hist.now.id, plans: this.plans(), old: true };
    const ok = saveShelf(d.map, shelf);
    this.doc.set({ ...d, shelf: shelf.plans, saved: ok ? Date.now() : false, dirty: !ok });
  };
  /** Another tab saved this map: take its newer plans, never over something unsaved here. */
  fromOtherTab = (e: StorageEvent) => {
    const d = this.doc.get();
    if (!d || e.key !== plansKey(d.map) || !e.newValue) return;
    try {
      const theirs = (JSON.parse(e.newValue) as Shelf).plans.map(readPlan).filter((p): p is Plan => p !== null);
      const mine = d.hist.now;
      const newer = theirs.find((p) => p.id === mine.id && p.saved > mine.saved);
      const list = theirs.some((p) => p.id === mine.id) ? theirs.map((p) => (p.id === mine.id && !newer ? mine : p)) : [...theirs, mine];
      this.doc.set({ ...d, shelf: list, hist: newer && !d.dirty ? { ...begin(newer), past: [...d.hist.past, mine] } : d.hist, page: newer && !d.dirty && !newer.pages.some((g) => g.id === d.page) ? newer.pages[0].id : d.page });
    } catch {
      // not a list of plans: keep ours
    }
  };

  // ---- reading
  get now() {
    const d = this.doc.get();
    if (!d) return null;
    const plan = d.hist.now;
    const page = plan.pages.find((g) => g.id === d.page) ?? plan.pages[0];
    return { ...d, plan, page };
  }
  get objs(): Obj[] {
    return this.now?.page.objs ?? [];
  }
  get picked(): Obj[] {
    const s = this.ui.get().sel;
    return this.objs.filter((o) => s.has(o.id));
  }
  get t() {
    return this.clock.get().t;
  }

  // ---- changing
  /** One change to the open plan. Changes with the same tag, like one drag, are one step back. */
  plan = (f: (p: Plan) => Plan, tag: string | null = null) =>
    this.put((d) => {
      const hist = change(d.hist, (p) => {
        const n = f(p);
        return n === p ? p : { ...n, saved: Date.now() };
      }, tag);
      return { ...d, hist, page: hist.now.pages.some((g) => g.id === d.page) ? d.page : hist.now.pages[0].id };
    });
  edit = (f: (g: Page) => Page, tag: string | null = null) => {
    const n = this.now;
    if (n) this.plan((p) => onPage(p, n.page.id, f), tag);
  };
  set = (ids: Iterable<number>, f: (o: Obj) => Obj, tag: string | null = null) => {
    const s = new Set(ids);
    const us = this.now?.plan.us ?? "def";
    this.edit((g) => patch(g, s, (o) => (o.lock ? o : madeOurs(o, f(o), us))), tag);
  };
  add = (make: (id: number) => Obj | Obj[], then: { pick?: boolean; tag?: string } = {}) => {
    const n = this.now;
    if (!n) return 0;
    const id = nextId(n.plan);
    const made = make(id);
    const list = Array.isArray(made) ? made : [made];
    this.edit((g) => ({ ...g, objs: [...g.objs, ...list] }), then.tag ?? null);
    if (then.pick !== false) this.pick(list.map((o) => o.id));
    return id;
  };
  undo = () => this.step(undo);
  redo = () => this.step(redo);
  private step(f: (h: History) => History) {
    this.put((d) => {
      const hist = f(d.hist);
      return { ...d, hist, page: hist.now.pages.some((g) => g.id === d.page) ? d.page : hist.now.pages[0].id };
    });
    const ids = new Set(this.objs.map((o) => o.id));
    this.ui.set((u) => ({ ...u, sel: new Set([...u.sel].filter((i) => ids.has(i))), note: null, typing: null }));
  }

  // ---- selecting
  pick = (ids: Iterable<number>, how: "only" | "add" | "flip" = "only") => {
    const n = this.now;
    if (!n) return;
    const all = whole(n.page, ids);
    this.ui.set((u) => {
      const sel = new Set(how === "only" ? [] : u.sel);
      for (const i of all) {
        if (how === "flip" && u.sel.has(i)) sel.delete(i);
        else sel.add(i);
      }
      return { ...u, sel, menu: null, typing: null };
    });
  };
  drop = () => this.ui.set((u) => (u.sel.size || u.menu || u.typing ? { ...u, sel: NONE, menu: null, typing: null } : u));
  pickAll = () => this.pick(this.objs.filter((o) => !o.hide).map((o) => o.id));
  del = (ids: ReadonlySet<number> = this.ui.get().sel) => {
    if (!ids.size) return;
    const n = this.objs.filter((o) => ids.has(o.id) && !o.lock).length;
    this.edit((g) => remove(g, ids));
    this.drop();
    this.say(n ? `Removed ${n === 1 ? "1 thing" : `${n} things`}` : "Locked things stay. Unlock them first", n > 0);
  };
  clear = (l: Layer | "all") => {
    const n = this.now;
    if (!n) return;
    const count = n.page.objs.length;
    this.plan((p) => onPage(keepVersion(p, l === "all" ? "Before clearing the map" : `Before clearing ${l}`), n.page.id, (g) => clearLayer(g, l)));
    this.drop();
    this.say(`Cleared ${l === "all" ? "the map" : l}. The plan before it is kept as a version`, count > 0);
  };
  copy = () => {
    const c = this.picked;
    if (c.length) {
      this.clip = c;
      this.pasted = 0;
      this.say(`Copied ${c.length === 1 ? "1 thing" : `${c.length} things`}`);
    }
  };
  cut = () => {
    this.copy();
    this.del();
  };
  paste = (at?: Vec2) => this.placeCopies(this.clip, at);
  twice = () => this.placeCopies(this.picked);
  private placeCopies(objs: Obj[], at?: Vec2) {
    const n = this.now;
    if (!n || !objs.length) return;
    this.pasted += 1;
    let d: Vec2 = [250 * this.pasted, 0];
    if (at) {
      const o = objs[0];
      const [x, y] = "x" in o ? [o.x, o.y] : o.kind === "line" ? o.pts[0] : o.a;
      d = [at[0] - x, at[1] - y];
    } else {
      // two and a half metres to the right on screen, whichever way the map is turned
      const v = this.view.get();
      const r = (-v.turn * Math.PI) / 180;
      const a = n.m.tf.boxToWorld([0, 0]);
      const b = n.m.tf.boxToWorld([Math.cos(r) * 2.5 * n.m.unit * this.pasted, Math.sin(r) * 2.5 * n.m.unit * this.pasted]);
      d = [b[0] - a[0], b[1] - a[1]];
    }
    const made = copyOf(n.plan, objs, d[0], d[1]);
    this.edit((g) => ({ ...g, objs: [...g.objs, ...made] }));
    this.ui.patch({ sel: new Set(made.map((o) => o.id)) });
  }
  tie = () => {
    const n = this.now;
    const s = this.ui.get().sel;
    if (n && s.size > 1) this.edit((g) => group(g, s, nextId(n.plan)));
  };
  untie = () => this.edit((g) => group(g, this.ui.get().sel, undefined));
  lock = () => {
    const on = !this.picked.every((o) => o.lock);
    this.edit((g) => patch(g, this.ui.get().sel, (o) => ({ ...o, lock: on || undefined })));
  };
  hide = (ids: ReadonlySet<number> = this.ui.get().sel) => {
    const on = !this.objs.filter((o) => ids.has(o.id)).every((o) => o.hide);
    this.edit((g) => patch(g, ids, (o) => ({ ...o, hide: on || undefined })));
  };
  order = (by: "front" | "back" | 1 | -1) => this.edit((g) => order(g, this.ui.get().sel, by));

  // ---- placing
  arm = (a: Armed | null) => this.ui.patch({ armed: a, tool: "select", menu: null, sel: a ? NONE : this.ui.get().sel });
  use = (tool: Tool) => {
    this.ui.set((u) => ({ ...u, tool, armed: null, menu: null, typing: null, sel: tool === "select" || tool === "path" ? u.sel : NONE }));
    this.hover.set(null);
  };
  setPen = (p: Partial<Pen>) => {
    this.ui.set((u) => ({ ...u, pen: { ...u.pen, ...p } }));
    this.keepPrefs();
  };
  /** Which way something faces when it is put down: toward the other side of the map. */
  facing = (team: Team) => {
    const m = this.doc.get()?.m;
    return m ? m.tf.mapHeadingToYaw(team === "def" ? 180 : 0) : 0;
  };
  /** Where an armed thing would land. */
  aim = (a: Armed, at: Vec2, snap: boolean) => {
    const n = this.now;
    const spec = a.kind === "ability" ? abilitySpec(a.ability) : null;
    if (!n || !spec) return { x: at[0], y: at[1], yaw: this.facing(a.team) };
    return landing(spec, n.page.objs, a, at, this.facing(a.team), n.m, this.t, snap);
  };
  put1 = (a: Armed, at: Vec2, snap = true, over: { lift?: number; yaw?: number } = {}) => {
    const n = this.now;
    if (!n) return;
    const p = { ...this.aim(a, at, snap), ...(over.yaw !== undefined ? { yaw: over.yaw } : {}) };
    const t = Math.round(this.t * 10) / 10;
    // the same player twice on a page would be two of them: a second drop moves the first
    const there = a.kind === "agent" ? n.page.objs.find((o) => o.kind === "agent" && o.team === a.team && o.agent === a.agent) : null;
    if (there) {
      this.set([there.id], (o) => (o.kind === "agent" ? nudge(o, n.m, t, at, over.lift) : o));
      this.pick([there.id]);
      return;
    }
    const on = n.plan.rosters[a.team].some((s) => s.agent === a.agent);
    this.plan((pl) => {
      const id = nextId(pl);
      const by = a.by ?? casterOf(n.page.objs, a)?.id;
      const name = a.name ?? pl.rosters[a.team].find((s) => s.agent === a.agent)?.name;
      const o: Obj =
        a.kind === "agent"
          ? { kind: "agent", id, team: a.team, agent: a.agent, name, x: p.x, y: p.y, yaw: p.yaw, moves: [], looks: [], basis: a.team === pl.us ? "placed" : "guess", ...(over.lift ? { lift: over.lift } : {}) }
          : { kind: "ability", id, team: a.team, agent: a.agent, ability: a.ability!, x: p.x, y: p.y, yaw: p.yaw, t, by, basis: a.team === pl.us ? "placed" : "guess", ...(over.lift && p.x === at[0] ? { lift: over.lift } : {}) };
      const next = onPage(pl, n.page.id, (g) => ({ ...g, objs: [...g.objs, o] }));
      return on ? next : { ...next, rosters: { ...next.rosters, [a.team]: [...next.rosters[a.team], { agent: a.agent, ...(name ? { name } : {}) }] } };
    });
    const made = this.objs[this.objs.length - 1];
    if (made) this.pick([made.id]);
  };
  /** Puts a side's missing players down next to each other at their spawn, facing out. */
  line = (team: Team) => {
    const n = this.now;
    if (!n) return;
    const c = n.m.file.callouts.find((x) => x.name === (team === "atk" ? "Attacker Spawn" : "Defender Spawn"));
    const missing = n.plan.rosters[team].filter((s) => !n.page.objs.some((o) => o.kind === "agent" && o.team === team && o.agent === s.agent));
    if (!c || !missing.length) return;
    const gap = 6.2 * n.m.unit;
    // two rows, three in front, so faces and names stay apart
    const front = Math.min(3, missing.length);
    const back = missing.length - front;
    const out = team === "atk" ? -1 : 1;
    const y0 = c.v * 1000 + out * gap * 0.4;
    this.add((id) =>
      missing.map((s, i): AgentObj => {
        const want: P = i < front ? [c.u * 1000 + (i - (front - 1) / 2) * gap, y0] : [c.u * 1000 + (i - front - (back - 1) / 2) * gap, y0 - out * gap];
        const way = walkTo(n.m, [c.u * 1000, c.v * 1000], want);
        const at = len(way) > dist(way[0], want) * 1.5 ? ([c.u * 1000, c.v * 1000 + (i - 2) * gap * 0.5] as P) : want;
        const [x, y] = n.m.tf.boxToWorld(toFloor(n.m, at));
        return { kind: "agent", id: id + i, team, agent: s.agent, name: s.name, x, y, yaw: this.facing(team), moves: [], looks: [], basis: team === n.plan.us ? "placed" : "guess" };
      }),
      // not selected: the next thing is to drag them away one by one
      { pick: false },
    );
  };
  /** Moves the selection by a little, in map directions, without a run. */
  shove = (dx: number, dy: number, tag: string) => {
    const n = this.now;
    if (!n) return;
    const a = n.m.tf.boxToWorld([0, 0]);
    const b = n.m.tf.boxToWorld([dx, dy]);
    const [wx, wy] = [b[0] - a[0], b[1] - a[1]];
    this.set(this.ui.get().sel, (o) => {
      if (o.kind !== "agent") return shifted(o, wx, wy);
      const p = n.m.tf.boxToWorld(poseAt(o, n.m, this.t).p);
      return nudge(o, n.m, this.t, [p[0] + wx, p[1] + wy]);
    }, tag);
  };
  spinBy = (deg: number) =>
    this.set(this.ui.get().sel, (o) => ((o.kind === "ability" && turns(abilitySpec(o.ability))) || o.kind === "agent" ? { ...o, yaw: (((o.yaw + deg) % 360) + 360) % 360 } : o), "spin");

  // ---- pages, phases, plans
  toPage = (id: string) => {
    const n = this.now;
    const g = n?.plan.pages.find((x) => x.id === id);
    if (!n || !g) return;
    this.doc.set((d) => d && { ...d, page: id });
    this.ui.patch({ sel: NONE, menu: null });
    this.pause();
    this.seek(Math.max(g.start, Math.min(g.end, this.t)));
  };
  addPage = () => {
    const g = newPage(`Page ${(this.now?.plan.pages.length ?? 0) + 1}`);
    this.plan((p) => ({ ...p, pages: [...p.pages, g] }));
    this.toPage(g.id);
  };
  copyPage = (id: string) => {
    let next = id;
    this.plan((p) => {
      const r = copyPage(p, id);
      next = r.id;
      return r.plan;
    });
    this.toPage(next);
  };
  delPage = (id: string) => {
    const n = this.now;
    if (!n || n.plan.pages.length < 2) return;
    this.plan((p) => ({ ...keepVersion(p, "Before removing a page"), pages: p.pages.filter((g) => g.id !== id) }));
    this.say("Page removed", true);
  };
  phase = (name: string) => this.edit((g) => addPhase(g, this.t, name));
  keep = (note: string) => {
    this.plan((p) => keepVersion(p, note));
    this.say("Kept as a version");
  };
  back = (v: number) => {
    this.plan((p) => backTo(p, v));
    this.drop();
    this.say(`Back to version ${v}. What you had is kept too`, true);
  };
  openPlan = (id: string) => {
    const d = this.doc.get();
    if (!d) return;
    this.flush();
    this.sit(d.map, d.m, this.plans(), id);
    this.put((x) => x);
  };
  addPlan = (p: Plan, note?: string) => {
    const d = this.doc.get();
    if (!d) return;
    this.flush();
    const list = this.plans().filter((x) => x.id === p.id || !isBlank(x));
    this.sit(d.map, d.m, [p, ...list], p.id);
    this.put((x) => x);
    if (note) this.say(note);
  };
  /** Puts the known fives and the side we play in a plan nobody has touched yet. Not a step to undo. */
  ready = () => {
    const d = this.doc.get();
    const { us, them, against, side } = this.fives;
    if (!d || !isBlank(d.hist.now) || (!us.length && !them.length)) return;
    const now = d.hist.now;
    if (now.rosters.atk.length || now.rosters.def.length) return;
    this.doc.set({ ...d, hist: begin({ ...now, us: side, against, rosters: { atk: side === "atk" ? us : them, def: side === "atk" ? them : us } }) });
  };
  /** A new plan with both fives ready, when we know them. */
  fresh = (name?: string) => {
    const d = this.doc.get();
    if (!d) return;
    const { us, them, against, side } = this.fives;
    this.addPlan(newPlan(d.map, name ?? `Plan ${this.plans().filter((p) => !isBlank(p)).length + 1}`, { us: side, against, rosters: side === "atk" ? { atk: us, def: them } : { atk: them, def: us } }));
  };
  copyPlan = (id: string) => {
    const p = this.plans().find((x) => x.id === id);
    if (p) this.addPlan({ ...structuredClone(p), id: uid(), name: `${p.name} copy`, made: Date.now(), saved: Date.now() });
  };
  rename = (id: string, name: string) => {
    const d = this.doc.get();
    if (d?.hist.now.id === id) this.plan((p) => ({ ...p, name }), "name");
    else this.put((x) => ({ ...x, shelf: x.shelf.map((p) => (p.id === id ? { ...p, name } : p)) }));
  };
  delPlan = (id: string) => {
    const d = this.doc.get();
    if (!d) return;
    const left = this.plans().filter((p) => p.id !== id);
    this.sit(d.map, d.m, left.length ? left : [newPlan(d.map)], d.hist.now.id === id ? (left[0]?.id ?? "") : d.hist.now.id);
    this.put((x) => x);
  };
  name = (name: string) => this.plan((p) => ({ ...p, name }), "name");

  // ---- the clock
  seek = (t: number) => {
    const g = this.now?.page;
    if (g) this.clock.patch({ t: Math.max(g.start, Math.min(g.end, t)) });
  };
  pause = () => {
    cancelAnimationFrame(this.loop);
    this.clock.set((c) => (c.playing ? { ...c, playing: false } : c));
  };
  play = () => {
    const g = this.now?.page;
    if (!g) return;
    if (this.clock.get().playing) {
      this.pause();
      return;
    }
    if (this.t >= g.end - 0.05) this.seek(g.start);
    this.clock.patch({ playing: true });
    let last = performance.now();
    const tick = (now: number) => {
      const c = this.clock.get();
      const page = this.now?.page;
      if (!c.playing || !page) return;
      const t = c.t + (Math.min(100, now - last) / 1000) * c.rate;
      last = now;
      if (t >= page.end) {
        this.clock.set({ ...c, t: page.end, playing: false });
        return;
      }
      this.clock.set({ ...c, t });
      this.loop = requestAnimationFrame(tick);
    };
    this.loop = requestAnimationFrame(tick);
  };
  /** To the next or last thing that happens. */
  hop = (way: 1 | -1) => {
    const n = this.now;
    if (!n) return;
    this.pause();
    const e = eventsOf(n.page);
    const t = way > 0 ? e.find((x) => x > this.t + 0.05) : [...e].reverse().find((x) => x < this.t - 0.05);
    this.seek(t ?? (way > 0 ? n.page.end : n.page.start));
  };
  speed = (rate: number) => this.clock.patch({ rate });
  /** The clock at a second, as players call it. */
  say2 = (t: number) => {
    const g = this.now?.page;
    return stamp(t, g ? downAt(g) : null);
  };

  // ---- the window
  size = (w: number, h: number) => {
    const v = this.view.get();
    if (v.w === w && v.h === h) return;
    const n = { ...v, w, h };
    this.view.set(v.whole ? this.fitted(n) : n);
  };
  inset = (pad: Inset) => {
    if (Object.entries(pad).every(([k, x]) => this.pad[k as keyof Inset] === x)) return;
    this.pad = pad;
    const v = this.view.get();
    if (v.whole) this.view.set(this.fitted(v));
  };
  private fitted(v: View): View {
    const m = this.doc.get()?.m;
    return m && v.w ? fit(v, m.floor.flat(), this.pad) : v;
  }
  private least(v: View) {
    return this.fitted(v).z * 0.6;
  }
  glide = (to: View, ms = 220) => {
    cancelAnimationFrame(this.anim);
    const from = this.view.get();
    if (quiet() || !from.w) {
      this.view.set(to);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      // the window may have changed size on the way
      const { w, h } = this.view.get();
      const end = { ...to, w, h };
      this.view.set(k >= 1 ? (to.whole ? this.fitted(end) : end) : { ...between(from, to, 1 - (1 - k) ** 3), w, h, whole: false });
      if (k < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  };
  /** Zoom at which the whole map fits, for the number in the corner. */
  base = () => {
    const v = this.view.get();
    return this.fitted(turnTo(v, 0)).z || 1;
  };
  /** Only the map: no kit, no side panel, no top bar. */
  full = (on = !this.ui.get().full) => {
    this.ui.patch({ full: on });
    try {
      if (on) document.documentElement.requestFullscreen?.().catch(() => {});
      else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } catch {
      // not allowed here: the map still fills the window
    }
  };
  /** The whole map again, attackers at the bottom. */
  reset = () => this.glide(this.fitted(turnTo(this.view.get(), 0)));
  whole = (smooth = true) => {
    const v = this.fitted(this.view.get());
    if (smooth) this.glide(v);
    else this.view.set(v);
  };
  halfTurn = () => {
    const v = this.view.get();
    // from any odd angle first to the nearest upright side, then half round
    const to = (Math.round(v.turn / 180) * 180 + 180) % 360;
    const n = turnTo(v, to);
    this.glide(v.whole ? this.fitted(n) : n, 320);
  };
  turn = (deg: number) => {
    cancelAnimationFrame(this.anim);
    const v = this.view.get();
    const n = turnTo(v, v.turn + deg);
    this.view.set(v.whole ? this.fitted(n) : n);
  };
  zoom = (f: number, at?: P, smooth = false) => {
    cancelAnimationFrame(this.anim);
    const v = this.view.get();
    const n = zoomAt(v, f, at ?? [v.w / 2, v.h / 2], this.least(v));
    const b = this.doc.get()?.m.bounds;
    const next = b ? hold(n, b) : n;
    if (smooth) this.glide(next, 160);
    else this.view.set(next);
  };
  pan = (v: View) => {
    cancelAnimationFrame(this.anim);
    const b = this.doc.get()?.m.bounds;
    this.view.set(b ? hold(v, b) : v);
  };
  /** Zooms in on some box points. */
  closeUp = (pts: P[], metres = 16) => {
    const m = this.doc.get()?.m;
    if (!m || !pts.length) return;
    const r = metres * m.unit;
    this.glide({ ...fit(this.view.get(), pts.flatMap(([x, y]): P[] => [[x - r, y - r], [x + r, y + r], [x - r, y + r], [x + r, y - r]]), this.pad), whole: false }, 280);
  };

  // ---- words
  say = (text: string, undoable = false) => {
    const at = Date.now();
    this.ui.patch({ note: { text, undo: undoable, at } });
    setTimeout(() => this.ui.set((u) => (u.note?.at === at ? { ...u, note: null } : u)), undoable ? 7000 : 3500);
  };
  callout = (p: P) => {
    const m = this.doc.get()?.m;
    return m ? calloutAt(m, p[0] / 1000, p[1] / 1000) : "";
  };
  nameOf = (o: { agent: string; name?: string }) => o.name || agentName(o.agent);
}

export const desk = new Desk();
export type { AbilityObj };
