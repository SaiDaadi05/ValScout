/**
 * Plans in this browser: one list per map under `scout.plans.<map>`. The board that was saved per
 * map before plans existed is read once, turned into a plan and left where it is.
 */
import { type BoardState, boardKey, migrateBoard } from "../board.ts";
import type { MapTransform } from "../mapTransform.ts";
import { boardToPlan } from "./bridge.ts";
import { KEEP_VERSIONS, isBlank, newPlan, uid } from "./edit.ts";
import type { Obj, Page, Plan, Slot, Team, Vec2 } from "./types.ts";

export const plansKey = (map: string) => `scout.plans.${map}`;
/** A drawing from Ask AI waits here until the board opens it. */
export const incomingKey = (map: string) => `scout.incoming.${map}`;

export interface Shelf {
  v: 3;
  /** id of the plan on the table */
  open: string;
  plans: Plan[];
  /** the old single board has been taken over */
  old?: boolean;
}

const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const vec = (p: unknown): p is Vec2 => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
const str = (x: unknown): x is string => typeof x === "string";
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** An object from a file or an older save, or null when it can't be drawn. */
function readObj(raw: unknown): Obj | null {
  if (!raw || typeof raw !== "object") return null;
  const o = { ...(raw as Obj & { lift?: number }) };
  // a height above the floor that earlier versions could save: the board is flat, the spot itself stays
  delete o.lift;
  if (!num(o.id)) return null;
  switch (o.kind) {
    case "agent":
      if (!num(o.x) || !num(o.y) || !str(o.agent)) return null;
      return {
        ...o,
        team: o.team === "atk" ? "atk" : "def",
        yaw: num(o.yaw) ? o.yaw : 0,
        moves: list(o.moves).filter((m): m is (typeof o.moves)[number] => !!m && num((m as { t: number }).t) && list((m as { to: unknown }).to).length > 0 && list((m as { to: unknown }).to).every(vec)),
        looks: list(o.looks).filter((l): l is [number, number] => vec(l)),
      };
    case "ability":
      return num(o.x) && num(o.y) && str(o.ability) && str(o.agent) ? { ...o, team: o.team === "atk" ? "atk" : "def", yaw: num(o.yaw) ? o.yaw : 0, t: num(o.t) ? o.t : 0, path: Array.isArray(o.path) ? o.path.filter(vec) : undefined } : null;
    case "line":
      return list(o.pts).length > 1 && o.pts.every(vec) ? o : null;
    case "measure":
    case "sight":
      return vec(o.a) && vec(o.b) ? o : null;
    case "circle":
      return num(o.x) && num(o.y) && num(o.r) ? o : null;
    case "text":
    case "mark":
      return num(o.x) && num(o.y) ? o : null;
    default:
      return null;
  }
}
function readPage(raw: unknown): Page | null {
  const g = raw as Page;
  if (!g || typeof g !== "object") return null;
  const start = num(g.start) ? g.start : 0;
  const phases = list(g.phases).filter((p): p is Page["phases"][number] => !!p && num((p as { t: number }).t) && str((p as { name: string }).name));
  return {
    id: str(g.id) ? g.id : uid(),
    name: str(g.name) ? g.name : "Plan",
    start,
    end: num(g.end) && g.end > start ? g.end : 100,
    phases: phases.length ? phases.map((p) => ({ ...p, id: str(p.id) ? p.id : uid() })) : [{ id: uid(), t: start, name: "Default" }],
    objs: list(g.objs).map(readObj).filter((o): o is Obj => o !== null),
    plant: g.plant && num(g.plant.t) && num(g.plant.x) && num(g.plant.y) ? g.plant : null,
    notes: str(g.notes) ? g.notes : "",
  };
}
const slots = (raw: unknown): Slot[] => list(raw).flatMap((s): Slot[] => (str(s) ? [{ agent: s }] : s && str((s as Slot).agent) ? [{ agent: (s as Slot).agent, ...(str((s as Slot).name) ? { name: (s as Slot).name } : {}) }] : []));
const rosters = (raw: unknown): Record<Team, Slot[]> => ({ atk: slots((raw as Record<Team, unknown>)?.atk), def: slots((raw as Record<Team, unknown>)?.def) });

/** Reads a plan from storage or a file. Unknown or broken parts are dropped, never guessed. Null when it is not a plan. */
export function readPlan(raw: unknown): Plan | null {
  const p = raw as Plan;
  if (!p || typeof p !== "object" || p.v !== 3 || !str(p.map)) return null;
  const pages = list(p.pages).map(readPage).filter((g): g is Page => g !== null);
  if (!pages.length) return null;
  return {
    v: 3,
    id: str(p.id) ? p.id : uid(),
    name: str(p.name) ? p.name : "Plan",
    map: p.map,
    us: p.us === "atk" ? "atk" : "def",
    rosters: rosters(p.rosters),
    pages,
    made: num(p.made) ? p.made : Date.now(),
    saved: num(p.saved) ? p.saved : Date.now(),
    against: p.against && str(p.against.id) && str(p.against.name) ? { id: p.against.id, name: p.against.name } : undefined,
    from: str(p.from) ? p.from : undefined,
    round: str(p.round) ? p.round : undefined,
    guest: str(p.guest) ? p.guest : undefined,
    call: str(p.call) ? p.call : undefined,
    versions: list(p.versions).flatMap((v) => {
      const x = v as Plan["versions"][number];
      const g = list(x?.pages).map(readPage).filter((q): q is Page => q !== null);
      return g.length && num(x.n) ? [{ n: x.n, at: num(x.at) ? x.at : 0, note: str(x.note) ? x.note : "", pages: g, rosters: rosters(x.rosters), us: x.us === "atk" ? ("atk" as const) : ("def" as const) }] : [];
    }),
  };
}

const get = (k: string): unknown => {
  try {
    const s = localStorage.getItem(k);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
};

export function loadShelf(map: string, tf: MapTransform): Shelf {
  const raw = get(plansKey(map)) as Shelf | null;
  const plans = raw?.v === 3 ? list(raw.plans).map(readPlan).filter((p): p is Plan => p !== null) : [];
  let shelf: Shelf = { v: 3, open: raw?.open ?? "", plans, old: raw?.old };
  if (!shelf.old) {
    const b = get(boardKey(map));
    const had = b ? migrateBoard(b, tf) : null;
    if (had && (had.items.length || had.strokes.length || had.rosters.atk.length || had.rosters.def.length)) {
      const p = boardToPlan(had, map, "Saved board");
      shelf = { ...shelf, open: shelf.open || p.id, plans: [p, ...shelf.plans] };
    }
    shelf.old = true;
  }
  if (!shelf.plans.length) shelf.plans = [newPlan(map)];
  if (!shelf.plans.some((p) => p.id === shelf.open)) shelf.open = shelf.plans[0].id;
  return shelf;
}
/** A board Ask AI drew since the last visit, as a new plan. It is taken once. */
export function takeIncoming(map: string, tf: MapTransform): Plan | null {
  const raw = get(incomingKey(map)) as { board?: unknown; name?: unknown } | null;
  if (!raw?.board) return null;
  localStorage.removeItem(incomingKey(map));
  const b: BoardState = migrateBoard(raw.board, tf);
  return b.items.length || b.strokes.length ? { ...boardToPlan(b, map, str(raw.name) ? raw.name : "Drawn by Ask AI"), from: "Drawn by Ask AI" } : null;
}

/** False when the browser has no room left. Old versions go first, never the plans themselves. */
export function saveShelf(map: string, s: Shelf): boolean {
  const plans = s.plans.filter((p) => p.id === s.open || !isBlank(p));
  for (const keep of [KEEP_VERSIONS, 5, 0]) {
    try {
      localStorage.setItem(plansKey(map), JSON.stringify({ ...s, plans: keep === KEEP_VERSIONS ? plans : plans.map((p) => ({ ...p, versions: keep ? p.versions.slice(-keep) : [] })) }));
      return true;
    } catch {
      // out of room: try again with fewer old versions
    }
  }
  return false;
}

/** The plan as a file to send to someone. */
export const planFile = (p: Plan) => JSON.stringify({ app: "ValC9Scout", ...p, versions: [] });
export function openFile(text: string): Plan | null {
  try {
    const p = readPlan(JSON.parse(text));
    return p && { ...p, id: uid(), saved: Date.now(), from: p.from ?? "Opened from a file" };
  } catch {
    return null;
  }
}
