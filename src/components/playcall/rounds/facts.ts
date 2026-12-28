"use client";

/** What the pages of rounds say, counted once, so two pages never disagree. The counting itself is in src/lib/playcall. */
import { useMemo } from "react";
import { useMatch } from "@/components/MatchContext";
import { noRead, type AttDef, type Read } from "@/lib/playcall/reads";
import { VERDICT_ORDER, type Judgement } from "@/lib/playcall/cues";
import type { Round } from "@/lib/playcall/model";
import { count, mean, ordinal } from "@/lib/playcall/math";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { setupName, signName, signSecond, signTime, startName } from "./words";

/** Fewer rounds than this and a page shows the rounds one by one instead of a share. */
export const FEW = 8;

/** A group of rounds with what makes one of them count. */
export interface Group {
  rs: Round[];
  hit: (r: Round) => boolean;
  /** second to show each round at */
  at: (r: Round) => number;
}

export const endsAt = (z: string) => (r: Round) => (z === "no" ? !r.site : r.site === z);
/** The rounds that count first, and the newest match first. */
export const inOrder = (g: Pick<Group, "rs" | "hit">) => [...g.rs].sort((a, b) => Number(g.hit(b)) - Number(g.hit(a)) || b.g - a.g || a.rn - b.rn);

/** The sites a mix points at. Two within a few rounds of each other are level, and calling one of them the top would be a guess. */
export function leaders(by: Record<string, number>): string[] {
  const all = Object.values(by).reduce((a, b) => a + b, 0);
  const most = Math.max(0, ...Object.values(by));
  return most ? Object.keys(by).filter((z) => most - by[z] <= Math.max(1, all * 0.06)) : [];
}
/** "A or C, rarely B" when two are level, "A most" when one leads. */
export function leadText(by: Record<string, number>): string {
  const top = leaders(by);
  if (top.length === 1) return `${top[0]} most`;
  if (top.length > 2 || top.length === Object.keys(by).length) return "every site about equally";
  const all = Object.values(by).reduce((a, b) => a + b, 0);
  const rare = Object.keys(by).filter((z) => !top.includes(z) && by[z] <= all * 0.2);
  return `${top.join(" or ")}${rare.length ? `, rarely ${rare.join(" or ")}` : " most"}`;
}
/** How a share is said out loud, so that no page claims more than its count. */
export const oftenPlant = (z: string, k: number, n: number, base: number) =>
  k / Math.max(1, n) >= 0.5 ? `They usually plant ${z}` : k / Math.max(1, n) >= 1.75 * base ? `${z} twice as often as usual` : `${z} more often than usual`;

// ---------------------------------------------------------------- Opponent Overview

/** Where the lineup of today does something else than the season as a whole: one sentence about the finish and one about the start. */
export function useTurned(): { finish?: string; start?: string } {
  const { M, V, side } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(() => {
    const since = M.them.since;
    const now = pool.filter((r) => r.recent);
    if (!since || now.length < 2 * FEW || pool.length - now.length < FEW) return {};
    const by = M.mix(now).by;
    const top = leaders(by);
    const att = side === "att";
    const startOf = (r: Round) => (att ? r.opening : V.setup(r));
    const starts = (rs: Round[]) => count(rs, startOf).filter(([k]) => k !== "over" && k !== "Other set-ups");
    const often = starts(pool)[0]?.[0];
    const [key, n] = starts(now)[0] ?? ["", 0];
    const before = now.filter((r) => startOf(r) === often).length;
    const name = att ? startName(key) : setupName(key);
    return {
      finish: top.length === 1 && !leaders(M.mix(pool).by).includes(top[0]) ? `${since.label}: ${top[0]} most, ${by[top[0]]} of ${now.length}` : undefined,
      start: key && key !== often && n >= before + 3 ? `${since.label}: ${name[0].toLowerCase()}${name.slice(1)} most, ${n} of ${now.length}` : undefined,
    };
  }, [M, V, side, pool]);
}

/** The numbers worth comparing with the rest of the league, in plain words, with the side they belong to. Season-wide, over every map. */
const COMPARE: [key: string, side: AttDef | null, label: string, about?: string][] = [
  ["atk_rw", "att", "Attack rounds won"],
  ["fk_atk", "att", "First fights won on attack", "How often they get the first kill when they attack"],
  ["first_contact_atk", "att", "Time of the first kill on attack", "Seconds after the barriers drop. Lower is faster"],
  ["plant_time", "att", "Time of the plant", "Seconds after the barriers drop. Lower is faster"],
  ["util_atk", "att", "Abilities used per attack round"],
  ["post_plant_wr", "att", "Rounds won after planting"],
  ["def_rw", "def", "Defense rounds won"],
  ["fk_def", "def", "First fights won on defense", "How often they get the first kill when they defend"],
  ["retake_wr", "def", "Retakes won", "Rounds they still win on defense after the spike goes down"],
  ["util_def", "def", "Abilities used per defense round"],
  ["op_rate_def", "def", "Rounds with an Operator on defense"],
  ["trade_rate", null, "Deaths that get traded", "A teammate kills the killer within 5 seconds"],
  ["pistol_wr", null, "Pistol rounds won"],
  ["force_after_pistol_loss", null, "Force buys after losing pistol"],
  ["eco_wr", null, "Eco rounds won"],
];
export interface Compared {
  key: string;
  label: string;
  about?: string;
  own: number;
  ours: number | null;
  average: number;
  lo: number;
  hi: number;
  /** 1 is the highest value in the league */
  rank: number;
  teams: number;
  values: { id: string; v: number }[];
  text: (v: number) => string;
  /** how far from the average, in standard deviations */
  far: number;
  rankText: string;
}
export function useCompared(): Compared[] {
  const { M, side } = usePlaycall();
  const { league, us, them } = useMatch();
  return useMemo(() => {
    if (!league || !them) return [];
    return COMPARE.filter((q) => !q[1] || q[1] === side).flatMap(([key, , label, about]) => {
      const m = league.metrics[key];
      const own = them.metrics[key];
      if (!m || own == null) return [];
      const kind = them.metricInfo[key]?.[1];
      const values = Object.entries(m.values).map(([id, v]) => ({ id, v }));
      const all = values.map((x) => x.v);
      const average = mean(all);
      const sd = Math.sqrt(mean(all.map((v) => (v - average) ** 2))) || 1;
      const rank = values.filter((x) => x.id !== M.them.id && x.v > own).length + 1;
      const ours = us?.metrics[key] ?? null;
      const every = [...all, own, ...(ours === null ? [] : [ours])];
      return [
        {
          key,
          label,
          about,
          own,
          ours,
          average,
          lo: Math.min(...every),
          hi: Math.max(...every),
          rank,
          teams: values.length,
          values,
          text: (v: number) => (kind === "pct" ? `${Math.round(v * 100)}%` : kind === "sec" ? `${Math.round(v)} s` : v.toFixed(1)),
          far: (own - average) / sd,
          rankText: rank === 1 ? `highest of ${values.length}` : rank === values.length ? `lowest of ${values.length}` : `${ordinal(rank)} of ${values.length}`,
        },
      ];
    }).sort((a, b) => Math.abs(b.far) - Math.abs(a.far));
  }, [league, us, them, M, side]);
}

// ---------------------------------------------------------------- Early-Round Signs

export interface Sign {
  id: string;
  /** "Nobody in C Lobby" */
  title: string;
  /** when it can be noticed: "at 1:25" */
  when: string;
  t: number;
  read: Read;
  judge: Judgement;
  /** site it points at */
  z: string;
  /** enough rounds, and clearly different from normal */
  works: boolean;
}

/** The signs of the first 30 seconds, best first. The first fight and everything after it belongs to Mid-Round Decisions. */
export function useSigns() {
  const { side, reads } = usePlaycall();
  const { att, def } = useRounds();
  return useMemo(() => {
    const list = reads
      .filter((x) => x.side === side && (x.phase === "Setup" || x.phase === "Utility" || x.own))
      .map((x) => ({ x, d: x.data(att, def) }))
      .filter(({ d }) => d.judge.n > 0)
      .map(({ x, d }) => ({
        /** a player can notice it in the round, without video */
        live: !x.prep,
        lift: d.judge.k / d.judge.n - d.judge.base,
        id: x.id,
        // a sign of ours already says when we do it
        title: signName(x)
          .replace(/ (at|by) \d:\d\d$/, "")
          .replace(/^We show/, "Attackers show"),
        when: x.side === "def" ? (x.id === "empty" ? "at 1:30" : x.id.startsWith("show") ? "by 1:25" : "any time") : signTime(x),
        t: x.side === "def" ? d.t : signSecond(x),
        read: x,
        judge: d.judge,
        z: x.z,
        works: !noRead(d) && d.judge.verdict !== "few" && d.judge.verdict !== "old",
      }))
      .sort(
        (a, b) =>
          Number(b.works) - Number(a.works) ||
          Number(b.live) - Number(a.live) ||
          VERDICT_ORDER[a.judge.verdict] - VERDICT_ORDER[b.judge.verdict] ||
          b.lift - a.lift,
      );
    const signs: Sign[] = list;
    return { all: signs, works: signs.filter((s) => s.works), rest: signs.filter((s) => !s.works) };
  }, [side, reads, att, def]);
}
type Model = ReturnType<typeof usePlaycall>["M"];
/** The middle of the approach to a zone rather than of its site, so a marker for "around A" does not cover the site letter. */
export function zoneSpot(M: Model, z: string): [number, number] {
  const ids = M.names.map((n, i) => ({ n, i })).filter(({ n, i }) => M.map.reg[i] === z && !n.endsWith("Site"));
  if (!ids.length) return M.zoneCenter(z);
  return [mean(ids.map(({ i }) => M.map.cen[i][0])), mean(ids.map(({ i }) => M.map.cen[i][1]))];
}

// ---------------------------------------------------------------- Mid-Round Decisions

/** Seconds after a moment that count as what follows. */
export const SPAN = 15;
/** The moments worth offering, in the order they usually happen. */
export function useTurnKeys(): string[] {
  const { M, V, side } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(() => {
    const all =
      side === "att"
        ? ["won", "up", "hitok", ...(M.zones.includes("Mid") ? ["gainMid"] : []), ...M.sites.map((z) => `gain${z}`), "spend", "quiet", "opdead"]
        : ["won", "noanchor", "up", "quiet"];
    return all.filter((k) => V.when(k, pool).length || V.when(V.momentOf(k)?.other ?? k, pool).length);
  }, [M, V, side, pool]);
}

