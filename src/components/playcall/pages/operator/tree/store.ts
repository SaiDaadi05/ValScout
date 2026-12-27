import { useSyncExternalStore } from "react";
import { buildTree, nearest, NO_FILTERS, roundId, type Filters, type Node } from "@/lib/operator/tree/nodes";
import type { Team } from "@/lib/operator/tree/types";

/** A finding, a tell or a line of the panel that points at rounds in the picture. */
export interface Hot {
  key: string;
  right: Set<string>;
  wrong: Set<string>;
}
export interface State {
  team: Team;
  tree: Node;
  byId: Map<string, Node>;
  focus: string;
  filters: Filters;
  hot: Hot | null;
  /** clicked rather than hovered: stays lit until clicked again */
  stuck: Hot | null;
  hover: string | null;
  /** second round that plays along on the same clock */
  pinned: string | null;
  /** coach or player reading of the panel */
  player: boolean;
  /** all rounds of the open position run on one clock */
  all: boolean;
}

/**
 * What is open on the Operator map. It lives outside React because the canvas moves many times a second, and it stays
 * when somebody looks at another page and comes back.
 */
let state: State | null = null;
const listeners = new Set<(s: State, before: State) => void>();
const EMPTY = { hot: null, stuck: null, hover: null, pinned: null, all: false };

/** The state of an open map. Only what is drawn inside the map may ask. */
export const get = () => state!;
export function set(p: Partial<State>) {
  const before = state!;
  state = { ...before, ...p };
  listeners.forEach((l) => l(state!, before));
}
export function subscribe(l: (s: State, before: State) => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
export const useStore = <T>(pick: (s: State) => T): T => useSyncExternalStore(subscribe, () => pick(state!));

// for the bars around the map, which are there before a team is
const opened = new Set<() => void>();
const onOpened = (f: () => void) => {
  opened.add(f);
  return () => void opened.delete(f);
};
/** Whose rounds are open, null before the first team. */
export const useOpenTeam = () => useSyncExternalStore(onOpened, () => state?.team.id ?? null, () => null);

/** Puts a team on the map, at one of its maps if it has rounds there. */
export function open(team: Team, map?: string) {
  if (state?.team === team) return;
  const t = buildTree(team, NO_FILTERS);
  const next = { team, ...t, filters: NO_FILTERS, focus: t.byId.has(`t/${map}`) ? `t/${map}` : "t", ...EMPTY };
  if (state) set(next);
  else state = { ...next, player: false };
  opened.forEach((f) => f());
}
export function go(id: string) {
  const s = state!;
  if (id === s.focus || !s.byId.has(id)) return;
  set({ focus: id, ...EMPTY });
}
export function up() {
  const p = state!.byId.get(state!.focus)?.parent;
  if (p) go(p.id);
}
/** Next or previous node on the same level. */
export function step(d: 1 | -1) {
  const n = state!.byId.get(state!.focus);
  if (!n?.parent) return;
  const l = n.parent.children;
  go(l[(l.indexOf(n) + d + l.length) % l.length].id);
}
export function setFilters(p: Partial<Filters>) {
  const filters = { ...state!.filters, ...p };
  const t = buildTree(state!.team, filters);
  set({ filters, ...t, focus: nearest(t.byId, state!.focus), ...EMPTY });
}
/** Lights up the rounds behind a line of the panel, and marks the ones that speak against it. */
export function light(key: string | null, node?: Node, right: number[] = [], wrong: number[] = [], stick = false) {
  const s = state!;
  if (!key || !node) return void (s.hot !== s.stuck && set({ hot: s.stuck }));
  if (stick && s.stuck?.key === key) return set({ hot: null, stuck: null });
  const ids = (l: number[]) => new Set(l.map((i) => roundId(node, i)).filter((id) => s.byId.has(id)));
  const hot = { key, right: ids(right), wrong: ids(wrong) };
  set(stick ? { hot, stuck: hot } : { hot });
}
/** How bright a round is while a finding is lit: the ones behind it, the ones against it, the rest. */
export const glow = (hot: Hot | null, id: string) => (!hot || hot.right.has(id) ? 1 : hot.wrong.has(id) ? 0.34 : 0.1);
