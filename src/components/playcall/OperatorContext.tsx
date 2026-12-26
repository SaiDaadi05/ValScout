"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useMatch } from "../MatchContext";
import { createOperator, EVERY_OP, type OperatorEngine, type OpFilter } from "@/lib/operator/engine";
import type { Finding, View } from "@/lib/operator/findings";
import type { OpRound } from "@/lib/operator/ownership";
import type { OpData } from "@/lib/operator/types";
import { useJson } from "@/lib/useData";
import { useFrame } from "./PlaycallContext";

export const VIEWS: { key: View; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "positions", label: "Positions" },
  { key: "utility", label: "Utility and set-ups" },
  { key: "tells", label: "Tells" },
  { key: "rotations", label: "Rotations" },
  { key: "economy", label: "Economy" },
  { key: "counterplay", label: "Counterplay" },
  { key: "rounds", label: "Rounds" },
];
const isView = (v: string | null): v is View => VIEWS.some((x) => x.key === v);

/** A list of rounds handed to the round library, with which of them fit. */
export interface RoundSet {
  title: string;
  right: string[];
  wrong: string[];
}
/** What is open on the Operator views. Each view reads its own part, so going back and forth keeps the place. */
export interface OpPick {
  finding: string | null;
  tell: string | null;
  setup: string | null;
  counter: string | null;
  /** callout looked at on Positions */
  spot: number | null;
  /** player looked at on Positions, null for everyone */
  player: string | null;
  /** which part of Utility and set-ups is open */
  part: "compare" | "setups" | "five";
  /** ability looked at on Utility */
  ability: string | null;
  round: string | null;
  set: RoundSet | null;
}
const START: OpPick = { finding: null, tell: null, setup: null, counter: null, spot: null, player: null, part: "compare", ability: null, round: null, set: null };

interface OpFrame {
  /** null until the Operator data of the team is there */
  O: OperatorEngine | null;
  error: string | undefined;
  view: View;
  pick: OpPick;
  set: (patch: Partial<OpPick>) => void;
  /** opens a view, from anywhere in the app */
  show: (view: View, patch?: Partial<OpPick>) => void;
  filter: OpFilter;
  setFilter: (patch: Partial<OpFilter>) => void;
  /** other pages ask for the data when they have something to say about the Operator */
  load: () => void;
}
const Ctx = createContext<OpFrame | null>(null);

const fromAddress = (): View => {
  const v = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("v");
  return isView(v) ? v : "overview";
};
const HOME = "/operator";

export function OperatorProvider({ children }: { children: ReactNode }) {
  const { themId, usId } = useMatch();
  const { engine, map, go } = useFrame();
  const path = usePathname();
  const here = path.startsWith(HOME);
  const [asked, setAsked] = useState(false);
  const { data, error } = useJson<OpData>(engine && (here || asked) ? `/api/operator?team=${themId}` : null);
  const O = useMemo(() => (engine && data && data.team === engine.M.them.id ? createOperator(engine, data) : null), [engine, data]);

  const key = `${usId}.${themId}.${map}`;
  const [state, setState] = useState<{ key: string; pick: OpPick; filter: OpFilter }>({ key: "", pick: START, filter: EVERY_OP });
  const mine = state.key === key ? state : { key, pick: START, filter: EVERY_OP };
  const change = useCallback(
    (f: (s: typeof mine) => Partial<typeof mine>) =>
      setState((s) => {
        const own = s.key === key ? s : { key, pick: START, filter: EVERY_OP };
        return { ...own, ...f(own) };
      }),
    [key],
  );
  const set = useCallback((patch: Partial<OpPick>) => change((s) => ({ pick: { ...s.pick, ...patch } })), [change]);
  const setFilter = useCallback((patch: Partial<OpFilter>) => change((s) => ({ filter: { ...s.filter, ...patch } })), [change]);

  // the view is in the address, so the back button and a reload keep it
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    const back = () => setView(window.location.pathname.startsWith(HOME) ? fromAddress() : null);
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const show = useCallback(
    (v: View, patch: Partial<OpPick> = {}) => {
      set(patch);
      setView(v);
      const to = v === "overview" ? HOME : `${HOME}?v=${v}`;
      if (!here) go(to);
      else if (v !== (view ?? fromAddress())) window.history.pushState(null, "", to);
    },
    [set, go, here, view],
  );
  const load = useCallback(() => setAsked(true), []);
  const value: OpFrame = { O, error, view: view ?? fromAddress(), pick: mine.pick, set, show, filter: mine.filter, setFilter, load };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOpFrame() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useOpFrame outside OperatorProvider");
  return v;
}

/** The Operator data on a page that is not about it. Null until it is there. */
export function useOperatorHere() {
  const f = useOpFrame();
  const { load } = f;
  useEffect(() => load(), [load]);
  return f;
}

/** For the Operator views, which are only drawn once the data is there. */
export function useOperator() {
  const f = useOpFrame();
  const { filter: rounds, side } = useFrame();
  const { O, filter } = f;
  if (!O) throw new Error("useOperator before the Operator data has loaded");
  const s = side === "def" ? 1 : 0;
  return { ...f, O, s: s as 0 | 1, B: O.brief(s, rounds, filter), other: O.brief(s ? 0 : 1, rounds, filter) };
}

export const idsOf = (os: OpRound[]) => os.map((o) => o.id);
export const setOf = (title: string, right: OpRound[], wrong: OpRound[] = []): RoundSet => ({ title, right: idsOf(right), wrong: idsOf(wrong) });
export const setOfFinding = (f: Finding) => setOf(f.text, f.right, f.wrong);
