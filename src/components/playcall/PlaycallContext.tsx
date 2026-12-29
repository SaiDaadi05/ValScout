"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMatch } from "../MatchContext";
import { effectiveMap } from "@/lib/filters";
import { useJson } from "@/lib/useData";
import type { Round } from "@/lib/playcall/model";
import type { CuePart } from "@/lib/playcall/cues";
import type { AttDef, Read } from "@/lib/playcall/reads";
import { createEngine, EVERY_ROUND, type Engine, type RoundFilter } from "@/lib/playcall/engine";
import type { MatchData } from "@/lib/playcall/types";
import { pageAt } from "../film/names";
import { forget } from "./rounds/kept";
import { useStored } from "./useStored";

/** A set of rounds behind a number, opened beside the page. */
export interface EvidenceRequest {
  title: string;
  /** what "fits" means */
  sub?: string;
  rs: Round[];
  hit?: (r: Round) => boolean;
  /** the normal rate, for the judgement */
  base?: number;
  /** the second to show each round at */
  t?: number | ((r: Round) => number | null);
  /** what the list says about each round, instead of where they planted */
  about?: (r: Round) => string;
}

/** What our players say and do on a read. A suggestion until staff edit or approve it. */
export interface Call {
  say: string;
  act: string;
  to: string | null;
  ok: boolean;
  edited: boolean;
}
export interface OwnRead {
  id: string;
  name: string;
  z: string;
  cue: CuePart[];
  say: string;
  act: string;
  to: string | null;
}
interface Saved {
  calls: Record<string, Partial<Call>>;
  plan: string[] | null;
  own: OwnRead[];
  /** edited lines of the plans, by plan and line */
  notes: Record<string, string>;
  /** our players' spots staff moved on the Counters map, by plan and player */
  spots: Record<string, { u: number; v: number }>;
  /** what else the pages keep with the plan: chosen threats, lines of the brief */
  bag: Record<string, unknown>;
}
const NOTHING: Saved = { calls: {}, plan: null, own: [], notes: {}, spots: {}, bag: {} };

/** Where a page opens: the read, start, site, player or moment another page pointed at. */
export interface Focus {
  read: string | null;
  path: string[];
  finish: string | null;
  player: string | null;
  ability: string | null;
  moment: string;
  round: { id: string; t: number } | null;
}

interface Frame {
  map: string | undefined;
  side: AttDef;
  setSide: (s: AttDef) => void;
  filter: RoundFilter;
  setFilter: (f: RoundFilter) => void;
  engine: Engine | null;
  error: string | undefined;
  /** false until npm run positions has added the recorded ten-player snapshots */
  recorded: boolean;
  focus: Focus;
  setFocus: (patch: Partial<Focus>) => void;
  go: (href: string, focus?: Partial<Focus> & { side?: AttDef }) => void;
  evidence: EvidenceRequest | null;
  open: (e: EvidenceRequest) => void;
  close: () => void;
  presenting: boolean;
  present: (on: boolean) => void;
  reads: Read[];
  readById: (id: string) => Read | undefined;
  calls: (id: string) => Call;
  edit: (id: string, patch: Partial<Call>) => void;
  plan: string[];
  toggle: (id: string) => void;
  addOwn: (x: OwnRead) => void;
  resetPlan: () => void;
  notes: Record<string, string>;
  note: (id: string, text: string) => void;
  spots: Record<string, { u: number; v: number }>;
  move: (id: string, to: { u: number; v: number }) => void;
  reorder: (ids: string[]) => void;
  bag: <T>(key: string, first: T) => T;
  put: (key: string, value: unknown) => void;
}

const Ctx = createContext<Frame | null>(null);

const START: Focus = { read: null, path: [], finish: null, player: null, ability: null, moment: "won", round: null };

export function PlaycallProvider({ children }: { children: ReactNode }) {
  const { them, themId, usId, filters, setFilters } = useMatch();
  const router = useRouter();
  const path = usePathname();
  const map = them ? effectiveMap(them, filters.map) : undefined;
  const key = map ? `${usId}.${themId}.${map}` : "";

  const { data, error } = useJson<MatchData>(map ? `/api/playcall?them=${themId}&us=${usId}&map=${map}` : null);
  const engine = useMemo(() => (data ? createEngine(data) : null), [data]);

  // everything a page points at belongs to one matchup, so a new one starts clean
  const [state, setState] = useState<{ key: string; focus: Focus; filter: RoundFilter }>({ key: "", focus: START, filter: EVERY_ROUND });
  const mine = state.key === key ? state : { key, focus: START, filter: EVERY_ROUND };
  const { focus, filter } = mine;
  const setFocus = useCallback(
    (patch: Partial<Focus>) =>
      setState((s) => ({ key, filter: s.key === key ? s.filter : EVERY_ROUND, focus: { ...(s.key === key ? s.focus : START), ...patch } })),
    [key],
  );
  const setFilter = useCallback((f: RoundFilter) => setState((s) => ({ key, focus: s.key === key ? s.focus : START, filter: f })), [key]);

  // the Operator is a defender's weapon first, so its page starts there until somebody picks a side
  const side: AttDef = filters.side === "defender" || (filters.side === "both" && path.startsWith("/operator")) ? "def" : "att";
  const setSide = useCallback(
    (s: AttDef) => {
      setFilters({ side: s === "def" ? "defender" : "attacker" });
      setFocus({ path: [], read: null });
    },
    [setFilters, setFocus],
  );

  // ---- evidence opens beside the page; the browser's back button closes it
  const [evidence, setEvidence] = useState<{ on: string; e: EvidenceRequest } | null>(null);
  const [presenting, setPresenting] = useState(false);
  const pushed = useRef(false);
  const open = useCallback(
    (e: EvidenceRequest) => {
      if (!pushed.current) {
        window.history.pushState(window.history.state, "");
        pushed.current = true;
      }
      setEvidence({ on: `${path}|${key}`, e });
    },
    [path, key],
  );
  const close = useCallback(() => {
    setEvidence(null);
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    }
  }, []);
  useEffect(() => {
    const back = () => {
      pushed.current = false;
      setEvidence(null);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  const go = useCallback(
    (href: string, { side: s, ...patch }: Partial<Focus> & { side?: AttDef } = {}) => {
      if (s) setFilters({ side: s === "def" ? "defender" : "attacker" });
      setFocus(patch);
      // the page starts from what was pointed at, not from where it was left
      if (Object.keys(patch).length) forget(href);
      setEvidence(null);
      // leaving from an open drawer takes the place of its history entry
      const q = new URLSearchParams();
      if (patch.round) {
        q.set("r", patch.round.id);
        q.set("t", String(Math.round(patch.round.t)));
      } else if (pageAt(href))
        // these pages open what their address says
        for (const k of ["read", "player"] as const) if (patch[k]) q.set(k, patch[k]);
      const to = q.size ? `${href}?${q}` : href;
      if (pushed.current) router.replace(to);
      else router.push(to);
      pushed.current = false;
    },
    [router, setFilters, setFocus],
  );

  // ---- calls and plan
  const [saved, update] = useStored(`scout.playcall.${key}`, NOTHING);
  const reads = useMemo(() => (engine ? [...engine.R.reads, ...saved.own.map((o) => engine.R.custom(o))] : []), [engine, saved.own]);
  const readById = useCallback((id: string) => reads.find((r) => r.id === id), [reads]);
  const calls = useCallback(
    (id: string): Call => {
      const r = readById(id);
      return { say: r?.say ?? "", act: r?.act ?? "", to: r?.to ?? null, ok: false, edited: false, ...saved.calls[id] };
    },
    [readById, saved.calls],
  );
  const edit = useCallback(
    (id: string, patch: Partial<Call>) => update((s) => ({ ...s, calls: { ...s.calls, [id]: { ...s.calls[id], edited: true, ...patch } } })),
    [update],
  );
  const plan = useMemo(() => (saved.plan ?? engine?.R.starterPlan ?? []).filter((id) => reads.some((r) => r.id === id)), [saved.plan, engine, reads]);
  const toggle = useCallback((id: string) => update((s) => ({ ...s, plan: plan.includes(id) ? plan.filter((x) => x !== id) : [...plan, id] })), [update, plan]);
  const addOwn = useCallback((x: OwnRead) => update((s) => ({ ...s, own: [...s.own, x], plan: [...plan, x.id] })), [update, plan]);
  const note = useCallback((id: string, text: string) => update((s) => ({ ...s, notes: { ...s.notes, [id]: text } })), [update]);
  const move = useCallback((id: string, to: { u: number; v: number }) => update((s) => ({ ...s, spots: { ...s.spots, [id]: to } })), [update]);
  const reorder = useCallback((ids: string[]) => update((s) => ({ ...s, plan: ids })), [update]);
  const bag = useCallback(<T,>(id: string, first: T): T => (saved.bag[id] as T) ?? first, [saved.bag]);
  const put = useCallback((id: string, value: unknown) => update((s) => ({ ...s, bag: { ...s.bag, [id]: value } })), [update]);
  const resetPlan = useCallback(() => update(() => NOTHING), [update]);

  const shown = evidence?.on === `${path}|${key}` ? evidence.e : null;
  const value: Frame = {
    map,
    side,
    setSide,
    filter,
    setFilter,
    engine,
    recorded: data?.recorded ?? true,
    error,
    focus,
    setFocus,
    go,
    evidence: shown,
    open,
    close,
    presenting,
    present: setPresenting,
    reads,
    readById,
    calls,
    edit,
    plan,
    toggle,
    addOwn,
    resetPlan,
    notes: saved.notes,
    note,
    spots: saved.spots,
    move,
    reorder,
    bag,
    put,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFrame() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFrame outside PlaycallProvider");
  return v;
}

/** For everything drawn once the rounds have loaded. */
export function usePlaycall() {
  const v = useFrame();
  if (!v.engine) throw new Error("usePlaycall before the rounds have loaded");
  const { M, Q, V, R, P, H, frames, pool } = v.engine;
  return { ...v, M, Q, V, R, P, H, frames, roundsOf: pool };
}

/** The rounds a page counts on: the side picked in the header, under the filters at the bottom. */
export function useRounds() {
  const { roundsOf, side, filter, engine } = usePlaycall();
  return useMemo(() => {
    void engine;
    const att = roundsOf("them", 0, filter);
    const def = roundsOf("them", 1, filter);
    return { att, def, pool: side === "att" ? att : def, few: (side === "att" ? att : def).length < 15 };
  }, [roundsOf, side, filter, engine]);
}
