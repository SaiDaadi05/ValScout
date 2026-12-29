"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { passes, type Engine, type RoundFilter } from "@/lib/playcall/engine";
import type { Round } from "@/lib/playcall/model";
import { shortTeam } from "@/lib/playcall/names";
import type { AttDef, Read, ReadData } from "@/lib/playcall/reads";
import type { League, TeamProfile } from "@/lib/types";
import { useJson } from "@/lib/useData";
import { title } from "@/lib/format";
import { useBring } from "../board/bring";
import { useMatch } from "../MatchContext";
import { useFrame, type Call } from "../playcall/PlaycallContext";
import { createEconomy, type EconFile, type Economy } from "./analysis/economy";
import { createEndings, type Endings } from "./analysis/endings";
import { createFacts, type Facts } from "./analysis/facts";
import { createFights, type Fights } from "./analysis/fights";
import { createPaths, type Paths } from "./analysis/paths";
import { createPeople, type People } from "./analysis/players";
import { createSituation, type Situations } from "./analysis/situation";
import { addressOf, pageAt, paramsOf, type PageKey, type Params } from "./names";

export interface Art {
  agents: Record<string, { file: string; name: string; role: string | null; size: [number, number]; right: boolean }>;
  guns: Record<string, { name: string; size: [number, number]; cost: number; kind: string }>;
}
export interface IconIndex {
  agents: Record<string, { name: string; file: string; role: string | null; slots: Record<string, string> }>;
  abilities: Record<string, { name: string; icon: string }>;
}

/** Everything counted once for a matchup on a map and shared by all pages. */
export interface FilmSet {
  key: string;
  map: string;
  E: Engine;
  them: TeamProfile;
  us: TeamProfile;
  league: League;
  /** what both teams held, wore and had left, in every round on every map */
  eco: Economy;
  usEco: Economy;
  fights: Fights;
  people: People;
  endings: Endings;
  situations: Situations;
  /** ranked things worth knowing, over all rounds */
  facts: Facts;
  /** what they can do, how to know it, and what we do then */
  paths: Paths;
  art: Art;
  icons: IconIndex;
  /** guns, credits or agent pictures have not been made yet */
  missing: boolean;
  names: { them: string; us: string; map: string };
}
const NO_ART: Art = { agents: {}, guns: {} };
const NO_ICONS: IconIndex = { agents: {}, abilities: {} };
const noMoney = (team: string): EconFile => ({ team, weapons: [""], names: [], games: [], rounds: [] });

// counting a matchup takes a moment, so it is kept while its rounds are, and counted again only when
// a file it was made from has changed, as when one that failed has come in since
const held = new WeakMap<Engine, { from: readonly unknown[]; set: FilmSet }>();

/** The matchup picked at the top, counted for these pages. */
export function useFilmSet(): { set?: FilmSet; error?: string } {
  const { us, them, usId, themId, league, error: teamError } = useMatch();
  const { engine, map, error } = useFrame();
  const eco = useJson<EconFile>(`loadouts/${themId}.json`);
  const usEco = useJson<EconFile>(`loadouts/${usId}.json`);
  const art = useJson<Art>("art/index.json");
  const icons = useJson<IconIndex>("icons/index.json");
  const waiting = eco.loading || usEco.loading || art.loading || icons.loading;
  const set = useMemo(() => {
    if (!engine || !map || !us || !them || !league || waiting || us.team.id !== usId || them.team.id !== themId) return;
    const from = [eco.data, usEco.data, art.data, icons.data];
    const had = held.get(engine);
    if (had && from.every((x, i) => x === had.from[i])) return had.set;
    const money = createEconomy(eco.data ?? noMoney(themId));
    const fights = createFights(engine);
    const people = createPeople(engine, them, league, money, fights);
    const made: FilmSet = {
      key: `${usId}.${themId}.${map}`, map, E: engine, them, us, league, eco: money, usEco: createEconomy(usEco.data ?? noMoney(usId)), fights, people,
      endings: createEndings(engine), situations: createSituation(engine), facts: createFacts(engine, them, league, money, fights, people), paths: createPaths(engine),
      art: art.data ?? NO_ART, icons: icons.data ?? NO_ICONS, missing: !eco.data || !art.data,
      names: { them: shortTeam(them.team.name), us: shortTeam(us.team.name), map: title(map) },
    };
    held.set(engine, { from, set: made });
    return made;
  }, [engine, map, us, them, league, waiting, usId, themId, eco.data, usEco.data, art.data, icons.data]);
  return { set, error: error ?? teamError };
}

export interface Place {
  page: PageKey;
  params: Params;
}
export interface BoardCard {
  name: string;
  /** rounds of theirs that the plan is built on */
  rs?: Round[];
  steps?: [number, string][];
  /** where our five start */
  at?: Record<string, { u: number; v: number }>;
  /** what they do in it, when that is not the side picked at the top */
  theirs?: AttDef;
  /** a recorded round to put on the Board */
  round?: { r: Round; t: number };
}

/** Steps taken inside these pages, so that each can name the one it was opened from. */
let trail: { to: string; from: PageKey }[] = [];

const Ctx = createContext<FilmSet | null>(null);
export const FilmProvider = ({ set, children }: { set: FilmSet; children: ReactNode }) => <Ctx.Provider value={set}>{children}</Ctx.Provider>;

/** The page in the address and the ways from it to the others. */
export function useFilmNav() {
  const path = usePathname();
  const query = useSearchParams();
  const router = useRouter();
  const page = pageAt(path)?.key ?? "MV";
  const params = useMemo(() => paramsOf(new URLSearchParams(query.toString())), [query]);
  const here = addressOf(page, params);
  const step = trail.findLast((x) => x.to === here);
  const go = useCallback(
    (to: PageKey, p?: Params) => {
      const next = addressOf(to, p);
      if (next === here) return;
      trail = [...trail.slice(-30), { to: next, from: page }];
      router.push(next);
    },
    [router, page, here],
  );
  /** changes what the address says about this page without a new step back */
  const tune = useCallback(
    (p: Params) => {
      const next = addressOf(page, { ...paramsOf(new URLSearchParams(window.location.search)), ...p });
      const now = window.location.pathname + window.location.search;
      trail = trail.map((x) => (x.to === here || x.to === now ? { ...x, to: next } : x));
      window.history.replaceState(null, "", next);
    },
    [page, here],
  );
  const back = useCallback(() => router.back(), [router]);
  return { place: { page, params } as Place, go, tune, back, from: step && step.from !== page ? step.from : null };
}

/** Everything a page needs: the rounds, the counts, the plan, and the ways out of the page. */
export function useFilm() {
  const set = useContext(Ctx);
  if (!set) throw new Error("useFilm outside a film page");
  const { E } = set;
  const nav = useFilmNav();
  const F = useFrame();
  const { setFilters } = useMatch();
  const bring = useBring();
  const { side, setSide, filter } = F;
  const rounds = useMemo(() => {
    const own = (s: 0 | 1) => E.M.them.r.filter((r) => r.s === s && passes(r, filter));
    const [att, def] = [own(0), own(1)];
    return { att, def, pool: side === "att" ? att : def, all: [...att, ...def] };
  }, [E, side, filter]);
  const plan = {
    /** ids of the calls in the plan, in order */
    ids: F.plan,
    has: (id: string) => F.plan.includes(id),
    toggle: F.toggle,
    reorder: F.reorder,
    call: F.calls,
    edit: F.edit as (id: string, patch: Partial<Call>) => void,
    approve: (id: string, ok: boolean) => F.edit(id, { ok }),
    notes: F.notes,
    note: F.note,
    spots: F.spots,
    move: F.move,
    /** anything else a page keeps with the plan, by key */
    bag: F.bag,
    put: F.put,
    reset: F.resetPlan,
  };
  const { M, Q, V, R, P, H, frames } = E;
  const readData = useCallback((x: Read): ReadData => x.data(rounds.att, rounds.def), [rounds]);
  return {
    ...nav,
    ...rounds,
    set,
    /** keeps what a page remembers apart by matchup */
    scope: set.key,
    side,
    setSide,
    filter,
    setFilter: (f: Partial<RoundFilter>) => F.setFilter({ ...filter, ...f }),
    setMap: (map: string) => setFilters({ map }),
    toBoard: (c: BoardCard) => void (c.round ? bring.round(c.round.r, c.round.t) : bring.answer({ name: c.name, rs: c.rs ?? [], steps: c.steps ?? [], at: (n) => c.at?.[n], theirs: c.theirs })),
    M, Q, V, R, P, H, frames,
    /** their short name, ours, and the map's */
    T: set.names.them,
    U: set.names.us,
    mapName: set.names.map,
    them: set.them,
    us: set.us,
    league: set.league,
    eco: set.eco,
    usEco: set.usEco,
    fights: set.fights,
    people: set.people,
    endings: set.endings,
    situations: set.situations,
    facts: set.facts,
    paths: set.paths,
    plan,
    reads: F.reads,
    readById: F.readById,
    readData,
  };
}
export type FilmValue = ReturnType<typeof useFilm>;
