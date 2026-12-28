"use client";

/**
 * What the three prototypes say, counted once. Every design reads from here, so they differ in how they show a finding
 * and never in the finding itself. All counting is done by the app's own engine (src/lib/playcall).
 */
import { useMemo } from "react";
import { useMatch } from "@/components/MatchContext";
import { usePlaycall, useRounds } from "@/components/playcall/PlaycallContext";
import { noRead, type Read, type ReadData } from "@/lib/playcall/reads";
import type { Judgement } from "@/lib/playcall/cues";
import { VERDICT_ORDER } from "@/lib/playcall/cues";
import type { Mix, Round } from "@/lib/playcall/model";
import { clock, count, gap, mean, median, ordinal, pct, plural } from "@/lib/playcall/math";
import { agentName, BUYS, roleOf } from "@/lib/playcall/names";
import { finishName, setupName, signName, signSecond, signTime, startAbout, startName, turnOf } from "./words";

/** Fewer rounds than this and the designs show the rounds one by one instead of a share. */
export const FEW = 8;

/** A group of rounds with what makes one of them count, ready for a rounds list. */
export interface Group {
  title: string;
  /** what a filled dot means */
  means: string;
  rs: Round[];
  hit: (r: Round) => boolean;
  /** second to show each round at */
  at: (r: Round) => number;
}
export interface Finding extends Group {
  id: string;
  k: number;
  n: number;
  /** one more sentence of context */
  detail: string;
  /** set when the lineup they play now does something else */
  flip?: string;
}

const won = (r: Round) => !!r.w;
const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1);
/** What a player plays now, and what they played before. */
function agentsOf(rounds: { agent: string; recent: boolean }[], now: string, since: string | null) {
  const before = count(
    rounds.filter((r) => !r.recent),
    (r) => r.agent,
  )[0]?.[0];
  const all = new Set(rounds.map((r) => r.agent));
  if (all.size < 2) return agentName(now);
  return since && before && before !== now
    ? `${agentName(now)} ${since}, ${agentName(before)} before`
    : `Mostly ${agentName(count(rounds, (r) => r.agent)[0][0])}`;
}
const inZoneName = (z: string) => (z === "Mid" ? "In Mid" : `Around ${z}`);
export const endsAt = (z: string) => (r: Round) => (z === "no" ? !r.site : r.site === z);
export const of = (rs: Round[], f: (r: Round) => boolean): [number, number] => [rs.filter(f).length, rs.length];
export const say = ([k, n]: readonly [number, number]) => `${k} of ${n}`;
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

export interface Finish {
  z: string;
  name: string;
  rs: Round[];
  share: number;
  /** rounds the scouted team won after a plant there */
  won: [number, number];
  /** median second of the plant */
  t: number | null;
  now: [number, number];
  old: [number, number];
}
export interface Start {
  key: string;
  name: string;
  about: string;
  rs: Round[];
  mix: Mix;
  won: [number, number];
  now: [number, number];
  old: [number, number];
}
export interface PlayerFacts {
  name: string;
  agent: string;
  agentName: string;
  /** "Omen since June, Astra before" when they switched, or just the agent */
  agents: string;
  role: string;
  rounds: number;
  /** where they are most often once the round has opened: 1:20 on attack, 1:30 on defense */
  spot: { callout: string; t: number; k: number; n: number; rs: Round[] } | null;
  /** the same by part of the map, most often first: "A", "Mid" or "C" */
  areas: [area: string, rounds: number][];
  alone: [number, number];
  mate: [string, number] | null;
  fights: [number, number];
  fightsWon: [number, number];
  deaths: { where: string; k: number; n: number; traded: number; rs: Round[] } | null;
  /** one sentence: the habit worth preparing for */
  habit: string;
}

/** Everything the overview can say about the rounds the filters leave. */
export function useOverview() {
  const { M, V, R, side } = usePlaycall();
  const { pool, few } = useRounds();
  return useMemo(() => {
    const att = side === "att";
    const T = M.them.name;
    const since = M.them.since;
    const now = pool.filter((r) => r.recent);
    const old = pool.filter((r) => !r.recent);
    const mix = M.mix(pool);
    const finishes: Finish[] = [...M.sites, "no"].map((z) => {
      const rs = pool.filter(endsAt(z));
      return {
        z,
        name: finishName(z),
        rs,
        share: rs.length / Math.max(1, pool.length),
        won: of(rs, won),
        t: median(rs.map((r) => r.pt)),
        now: of(now, endsAt(z)),
        old: of(old, endsAt(z)),
      };
    });
    const startKey = (r: Round) => (att ? r.opening : V.setup(r));
    const starts: Start[] = count(pool, startKey).map(([key, n]) => {
      const rs = pool.filter((r) => startKey(r) === key);
      void n;
      return {
        key,
        name: att ? startName(key) : setupName(key),
        about: att ? startAbout(key) : "Where they stand at 1:30",
        rs,
        mix: M.mix(rs),
        won: of(rs, won),
        now: of(now, (r) => startKey(r) === key),
        old: of(old, (r) => startKey(r) === key),
      };
    });
    const every = att ? R.ATT : R.DEF;
    const profiles = new Map(M.them.lineup.map((name) => [name, V.profile(name, M.them, pool)]));
    const aloneShare = (name: string) => {
      const P = profiles.get(name)!;
      return P.known >= 20 ? P.alone / P.known : 0;
    };
    // defenders are often apart, so only the one who stands out counts as alone
    const usual = mean(M.them.lineup.map(aloneShare));
    const standsOut = (name: string) => aloneShare(name) >= 0.2 && aloneShare(name) >= usual * 1.4;
    const players: PlayerFacts[] = M.them.lineup.map((name) => {
      const P = profiles.get(name)!;
      const T0 = att ? 20 : 10;
      const there = P.rs.filter((r) => r.dur > T0 && M.aliveAt(r, P.slot(r), T0));
      const spots = P.spots(T0, there);
      const areas = count(there, (r) => M.zoneOf(r, T0, P.slot(r))).filter(([z]) => z !== "Spawn");
      const agent = M.agentNow(M.them, name);
      const deaths = count(P.deaths, (d) => M.names[M.floor.calloutAt(d.u, d.v)]);
      const duels: [number, number] = [P.duels.length, P.rs.length];
      const [area, inArea] = areas[0] ?? ["", 0];
      const mate = P.mates[0];
      const habit =
        P.rs.length < FEW
          ? `Only ${plural(P.rs.length, "round")} here`
          : standsOut(name)
            ? `Often alone: ${P.alone} of ${P.known} recorded moments`
            : duels[0] / Math.max(1, duels[1]) >= 0.24
              ? `Takes the first fight in ${duels[0]} of ${duels[1]} rounds`
              : inArea / Math.max(1, there.length) >= (att ? 0.5 : 0.4)
                ? `${inZoneName(area)} at ${clock(T0)} in ${inArea} of ${there.length} rounds`
                : mate && mate[1] / Math.max(1, P.known) >= 0.3
                  ? `Usually close to ${mate[0]}`
                  : areas.length
                    ? `Plays everywhere: ${areas
                        .slice(0, 3)
                        .map(([z, n]) => `${z} ${n}`)
                        .join(", ")}`
                    : "No fixed spot";
      return {
        name,
        agent,
        agentName: agentName(agent),
        agents: agentsOf(
          P.rs.map((r) => ({ agent: r.ag[P.slot(r)], recent: r.recent })),
          agent,
          since?.text ?? null,
        ),
        role: roleOf(agent),
        rounds: P.rs.length,
        spot: spots[0]
          ? { callout: spots[0][0], t: T0, k: spots[0][1], n: there.length, rs: there.filter((r) => M.spotOf(r, T0, P.slot(r)) === spots[0][0]) }
          : null,
        areas,
        alone: [P.alone, P.known],
        mate: P.mates[0] ?? null,
        fights: duels,
        fightsWon: [P.duelsWon.length, P.duels.length],
        deaths: deaths[0]
          ? {
              where: deaths[0][0],
              k: deaths[0][1],
              n: P.deaths.length,
              traded: P.deaths.filter((d) => d.traded).length,
              rs: [...new Set(P.deaths.filter((d) => M.names[M.floor.calloutAt(d.u, d.v)] === deaths[0][0]).map((d) => d.r))],
            }
          : null,
        habit,
      };
    });
    const top = M.topSite(mix);
    const best = finishes.find((f) => f.z === top)!;
    const by = (rs: Round[]) => M.mix(rs).by;
    /** the lineup of today does something else than the season as a whole */
    const turned = (now.length >= 2 * FEW && old.length >= FEW && since) || null;
    const nowTop = leaders(by(now));
    const finishFlip =
      turned && nowTop.length === 1 && !leaders(mix.by).includes(nowTop[0])
        ? `${turned.label}: ${nowTop[0]} most, ${by(now)[nowTop[0]]} of ${now.length}`
        : undefined;
    const at20 = () => 20;
    const plantAt = (r: Round) => r.pt ?? 30;

    // ---- the findings, most useful first
    const findings: Finding[] = [];
    findings.push({
      id: "finish",
      title: !best.rs.length ? "The spike never went down" : att ? `${T} finish at ${leadText(mix.by)}` : `Teams plant ${leadText(mix.by)}`,
      means: `Plant ${top}`,
      rs: pool,
      hit: endsAt(top),
      at: plantAt,
      k: best.rs.length,
      n: pool.length,
      detail: finishes
        .filter((f) => f.z !== top && f.rs.length)
        .map((f) => (f.z === "no" ? `${f.rs.length} without a plant` : `${f.rs.length} at ${f.z}`))
        .join(", "),
      flip: finishFlip,
    });
    const first = starts.find((s) => s.key !== "over" && s.key !== "Other set-ups") ?? starts[0];
    const named = starts.filter((s) => s.key !== "over" && s.key !== "Other set-ups");
    const firstNow = [...named].sort((a, b) => b.now[0] - a.now[0])[0];
    if (first)
      findings.push({
        id: "start",
        title: att ? `Most common start: ${lowerFirst(first.name)}` : `Usual set-up: ${first.name}`,
        means: att ? first.about : "This set-up at 1:30",
        rs: pool,
        hit: (r) => startKey(r) === first.key,
        at: att ? at20 : () => 10,
        k: first.rs.length,
        n: pool.length,
        detail: att
          ? `${first.about}. From there they plant ${M.topSite(first.mix)} in ${first.mix.by[M.topSite(first.mix)]}`
          : `${T} won ${say(first.won)} from it`,
        flip:
          turned && firstNow !== first && firstNow.now[0] >= first.now[0] + 3
            ? `${turned.label}: ${lowerFirst(firstNow.name)} most, ${say(firstNow.now)}`
            : undefined,
      });
    const moved =
      since && now.length >= FEW && old.length >= FEW
        ? finishes
            .filter((f) => f.z !== "no")
            .map((f) => ({ f, g: gap(f.now[0], f.now[1], f.old[0], f.old[1]) }))
            .filter((q) => q.g.clear || Math.abs(q.g.d) >= 0.1)
            .sort((a, b) => Math.abs(b.g.d) - Math.abs(a.g.d))[0]
        : undefined;
    if (moved && since) {
      const { f, g } = moved;
      findings.push({
        id: "new",
        title:
          g.d > 0
            ? f.old[0] <= f.old[1] * 0.08
              ? `${f.z} is new ${since.text}`
              : `${att ? "They go" : "Teams go"} ${f.z} more ${since.text}`
            : `${att ? "They go" : "Teams go"} ${f.z} less ${since.text}`,
        means: `Plant ${f.z}`,
        rs: now,
        hit: endsAt(f.z),
        at: plantAt,
        k: f.now[0],
        n: f.now[1],
        detail: `${say(f.old)} before${g.clear ? "" : ". Could still be chance"}`,
      });
    }
    const w = of(pool, won);
    // a share from a few rounds would name someone by chance
    const lone = players.filter((p) => p.alone[1] >= 60 && p.rounds >= 40).sort((a, b) => b.alone[0] / b.alone[1] - a.alone[0] / a.alone[1])[0];
    if (lone && standsOut(lone.name)) {
      const P = profiles.get(lone.name)!;
      findings.push({
        id: "alone",
        title: `${lone.name} is alone most often`,
        means: `${T} win the round`,
        rs: P.rs,
        hit: won,
        at: () => lone.spot?.t ?? 15,
        k: lone.alone[0],
        n: lone.alone[1],
        detail: "Recorded moments in the first 30 s with no teammate within 20 m",
      });
    }
    findings.push({
      id: "won",
      title: `${T} win ${pct(...w)}% of ${att ? "attack" : "defense"} rounds here`,
      means: `${T} win the round`,
      rs: pool,
      hit: won,
      at: at20,
      k: w[0],
      n: w[1],
      detail: since && now.length && old.length ? `${say(of(old, won))} before, ${say(of(now, won))} ${since.text}` : "All matches on this map",
    });

    // ---- results, match by match
    const matches = M.them.games.map((g, i) => {
      const rs = M.them.r.filter((r) => r.g === i);
      const k = rs.filter((r) => r.w).length;
      return { i, opp: g.opp, date: g.date, event: g.event, rs, w: k, l: rs.length - k, recent: since ? i >= since.from : true, us: g.oppId === M.us.id };
    });
    const both = (s: 0 | 1) =>
      of(
        M.them.r.filter((r) => r.s === s),
        won,
      );
    /** rounds and wins by what they could buy */
    const buys = [0, 1, 2, 3]
      .map((b) => ({
        key: b,
        name: BUYS[b],
        rs: pool.filter((r) => r.b === b),
        won: of(
          pool.filter((r) => r.b === b),
          won,
        ),
      }))
      .filter((b) => b.rs.length);
    const before = since ? new Set(matches.slice(0, since.from).flatMap((g) => g.rs[0]?.pn.slice(0, 5) ?? [])) : new Set<string>();
    return {
      att,
      T,
      since,
      pool,
      few,
      every,
      mix,
      top,
      finishes,
      starts,
      startKey,
      players,
      findings,
      matches,
      mapsWon: [matches.filter((g) => g.w > g.l).length, matches.length] as [number, number],
      attackWon: both(0),
      defenseWon: both(1),
      won: w,
      buys,
      now,
      old,
      us: matches.filter((g) => g.us).at(-1) ?? null,
      joined: since ? M.them.lineup.filter((p) => !before.has(p)) : [],
      left: since ? [...before].filter((p) => !M.them.lineup.includes(p)) : [],
    };
  }, [M, V, R, side, pool, few]);
}
export type OverviewFacts = ReturnType<typeof useOverview>;

/** The eight numbers worth comparing with the rest of the league, in plain words. Season-wide, over every map. */
const COMPARE: [key: string, label: string, about: string][] = [
  ["fk_atk", "First fights won on attack", "How often they get the first kill when they attack"],
  ["first_contact_atk", "Time of the first kill on attack", "Seconds after the barriers drop. Lower is faster"],
  ["plant_time", "Time of the plant", "Seconds after the barriers drop. Lower is faster"],
  ["util_atk", "Abilities used per attack round", ""],
  ["trade_rate", "Deaths that get traded", "A teammate kills the killer within a few seconds"],
  ["retake_wr", "Retakes won", "Rounds they still win on defense after the spike goes down"],
  ["op_rate_def", "Rounds with an Operator on defense", ""],
  ["post_plant_wr", "Rounds won after planting", ""],
  ["pistol_wr", "Pistol rounds won", ""],
  ["force_after_pistol_loss", "Force buys after losing pistol", ""],
  ["eco_wr", "Eco rounds won", ""],
];
export interface Compared {
  key: string;
  label: string;
  about: string;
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
  const { M } = usePlaycall();
  const { league, us, them } = useMatch();
  return useMemo(() => {
    if (!league || !them) return [];
    return COMPARE.flatMap(([key, label, about]) => {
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
  }, [league, us, them, M]);
}

// ---------------------------------------------------------------- Early-Round Signs

export interface Sign extends Group {
  id: string;
  read: Read;
  d: ReadData;
  judge: Judgement;
  /** when it can be noticed */
  when: string;
  t: number;
  /** what follows: "They plant C" */
  then: string;
  /** site it points at */
  z: string;
  k: number;
  n: number;
  base: number;
  /** enough rounds, and clearly different from normal */
  works: boolean;
  /** a player can notice it in the round, without video */
  live: boolean;
  kind: "place" | "utility" | "player" | "choice";
  /** where on the map to put its marker */
  spot: { u: number; v: number };
  callout: string | null;
  since: [number, number] | null;
  before: [number, number] | null;
}

/** The signs of the first 30 seconds. The first fight and everything after it belongs to Mid-Round Decisions. */
export function useSigns() {
  const { M, side, reads } = usePlaycall();
  const { att, def, pool } = useRounds();
  return useMemo(() => {
    const early = (x: Read) => x.side === side && (x.phase === "Setup" || x.phase === "Utility" || x.own);
    const list = reads
      .filter(early)
      .map((x): Sign => {
        const d = x.data(att, def);
        const p = x.cue[0];
        const c = p && "c" in p && p.c ? p.c[0] : null;
        const zone = p && "z" in p && p.z ? p.z : x.z;
        const casts = p?.k === "cast" ? M.casts(d.rs, (q) => q.own && q.a === p.a && q.t >= 0 && q.t <= p.t && M.floor.zoneAt(q.u, q.v) === p.z) : [];
        const i = c ? M.names.indexOf(c) : -1;
        const [u, v] = casts.length ? [median(casts.map((q) => q.u))!, median(casts.map((q) => q.v))!] : i >= 0 ? M.map.cen[i] : zoneSpot(M, zone);
        const j = d.judge;
        const works = !noRead(d) && j.verdict !== "few" && j.verdict !== "old";
        return {
          id: x.id,
          read: x,
          d,
          judge: j,
          // a sign of ours already says when we do it
          title: signName(x)
            .replace(/ (at|by) \d:\d\d$/, "")
            .replace(/^We show/, "Attackers show"),
          when: x.side === "def" ? (x.id === "empty" ? "at 1:30" : x.id.startsWith("show") ? "by 1:25" : "any time") : signTime(x),
          t: x.side === "def" ? d.t : signSecond(x),
          then: x.side === "def" ? x.want : !works ? "No site stands out" : oftenPlant(x.z, j.k, j.n, j.base),
          means: x.side === "att" ? `Plant ${x.z}` : x.want,
          z: x.z,
          rs: d.rs,
          hit: x.isHit,
          at: d.at,
          k: j.k,
          n: j.n,
          base: j.base,
          works,
          live: !x.prep,
          kind: x.side === "def" ? "choice" : p?.k === "cast" ? "utility" : p?.k === "man" ? "player" : "place",
          spot: { u, v },
          callout: c,
          since: M.them.since && j.now[1] ? j.now : null,
          before: M.them.since && j.old[1] ? j.old : null,
        };
      })
      .filter((s) => s.n > 0)
      .sort(
        (a, b) =>
          Number(b.works) - Number(a.works) ||
          Number(b.live) - Number(a.live) ||
          VERDICT_ORDER[a.judge.verdict] - VERDICT_ORDER[b.judge.verdict] ||
          b.k / b.n - b.base - (a.k / a.n - a.base),
      );
    return { all: list, works: list.filter((s) => s.works), rest: list.filter((s) => !s.works), pool, mix: M.mix(pool) };
  }, [M, side, reads, att, def, pool]);
}
type Model = ReturnType<typeof usePlaycall>["M"];
/** The middle of the approach to a zone rather than of its site, so a marker for "around A" does not cover the site letter. */
export function zoneSpot(M: Model, z: string): [number, number] {
  const ids = M.names.map((n, i) => ({ n, i })).filter(({ n, i }) => M.map.reg[i] === z && !n.endsWith("Site"));
  if (!ids.length) return M.zoneCenter(z);
  return [mean(ids.map(({ i }) => M.map.cen[i][0])), mean(ids.map(({ i }) => M.map.cen[i][1]))];
}

/** Two abilities from two players within four seconds of each other, again and again. */
export function usePairs() {
  const { M, V, Q } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(
    () =>
      V.sequences(pool)
        .filter((s) => s.n >= 4)
        .map((s) => {
          const z = M.topSite(s.mix);
          // a pair they started to use in June is compared with the matches since June
          const from = Math.min(...s.rs.map((r) => r.g));
          const same = pool.filter((r) => r.g >= from);
          return { ...s, z, judge: Q.judge(s.rs, endsAt(z), Q.share(same, z), same), now: s.rs.filter((r) => r.recent).length };
        })
        .sort((a, b) => b.now - a.now || b.n - a.n)
        .slice(0, 12),
    [M, V, Q, pool],
  );
}

/** How early a round names its site: rounds judged by the ones most like them, without their own match. */
export function useHowEarly(a: string, b: string) {
  const { Q, R } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(() => {
    const [A, B] = [endsAt(a), endsAt(b)];
    if (pool.filter(A).length < 6 || pool.filter(B).length < 6) return null;
    const look = R.look ? { c: R.look.callout, t: R.look.t } : undefined;
    // between two sites a guess is right at least half the time, also when the rounds left are lopsided the other way
    const fair = (list: ReturnType<typeof Q.recognise>) => list.map((p) => ({ ...p, guess: Math.max(p.guess, p.n / 2) }));
    const video = fair(Q.recognise(pool, A, B, "tape", look));
    const see = fair(Q.recognise(pool, A, B, "see", look));
    return { video, see, videoFrom: Q.beats(video) ?? null, seeFrom: Q.beats(see) ?? null, giveaways: Q.giveaways(pool, A, B, 25) };
  }, [Q, R.look, pool, a, b]);
}

// ---------------------------------------------------------------- Mid-Round Decisions

export interface Half extends Group {
  key: string;
  mix: Mix;
  won: [number, number];
  /** second of the event in every round */
  time: Map<string, number>;
  /** plants where most of them stood, plants somewhere else, no plant */
  stayed: Round[];
  switched: Round[];
  noPlant: Round[];
  /** who of today's five changes area in the next 15 s, most often first */
  movers: { name: string; n: number; way: string }[];
  toPlant: number | null;
  top: string;
  /** a site they plant this way far more often than usual */
  tilt: { z: string; k: number; n: number } | null;
}
export const SPAN = 15;

/** One moment both ways it can go. zone limits the first fight to one part of the map. */
export function useTurn(key: string, zone: string = "all") {
  const { M, V, side } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(() => {
    const words = turnOf(key);
    const T = M.them.name;
    const point = V.moments.find((m) => m.key === key);
    const planted = M.mix(pool).by;
    const make = (k: string | null | undefined, title: string): Half | null => {
      // a map without Mid has no such moment
      if (!k || !V.momentOf(k)) return null;
      const rows = V.when(k, pool).filter(({ r }) => {
        if ((k !== "won" && k !== "lost") || zone === "all") return true;
        const z = M.fight(r)?.zone;
        return z === zone || (zone === "Mid" && z === "Spawn");
      });
      const time = new Map(rows.map((x) => [x.r.id, x.t]));
      const rs = rows.map((x) => x.r);
      const after = V.after(rows, SPAN, side === "att" ? M.attackers : M.defenders);
      // for a first fight "there" is where it happened; for the rest, where most of the attackers stood
      const there = (r: Round) => {
        if (k === "won" || k === "lost") return M.fight(r)?.zone ?? null;
        return M.crowd(r, time.get(r.id) ?? 0)?.z ?? null;
      };
      const down = rs.filter((r) => r.site);
      const mix = M.mix(rs);
      return {
        key: k,
        title,
        means: `${T} win the round`,
        rs,
        hit: won,
        at: (r) => time.get(r.id) ?? 0,
        mix,
        won: of(rs, won),
        time,
        stayed: down.filter((r) => r.site === there(r)),
        switched: down.filter((r) => r.site !== there(r)),
        noPlant: rs.filter((r) => !r.site),
        movers: after.who
          .filter(([n]) => M.them.lineup.includes(n))
          .slice(0, 5)
          .map(([name, n]) => ({
            name,
            n,
            way:
              count(
                after.movers.filter((q) => q.name === name),
                (q) => `${q.from} to ${q.to}`,
              )[0]?.[0] ?? "",
          })),
        toPlant: median(after.toPlant),
        top: M.topSite(mix),
        tilt:
          M.sites
            .map((z) => ({ z, k: mix.by[z], n: planted[z] }))
            .filter((q) => q.n >= 6 && q.k / q.n >= 0.7 && q.k / q.n >= (1.4 * rs.length) / Math.max(1, pool.length))
            .sort((a, b) => b.k / b.n - a.k / a.n)[0] ?? null,
      };
    };
    return { key, words, yes: make(key, words.yes)!, no: make(point?.other, words.no) };
  }, [M, V, side, pool, key, zone]);
}
export type Turn = ReturnType<typeof useTurn>;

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

/** Where the first fights happen, and how they go. */
export function useFights() {
  const { M } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(() => {
    const zone = (r: Round) => {
      const z = M.fight(r)?.zone;
      return z === "Spawn" ? "Mid" : z;
    };
    const zones = [...new Set([...M.zones, ...M.sites])]
      .map((z) => {
        const rs = pool.filter((r) => zone(r) === z);
        const w = rs.filter((r) => M.fight(r)!.won);
        const spots = rs.map((r) => M.fight(r)!).map((f) => ({ u: (f.from[0] + f.to[0]) / 2, v: (f.from[1] + f.to[1]) / 2 }));
        return {
          z,
          name: z === "Mid" ? "In Mid" : `At ${z}`,
          rs,
          won: w,
          lost: rs.filter((r) => !w.includes(r)),
          t: median(rs.map((r) => M.fight(r)!.t)),
          spot: spots.length ? { u: median(spots.map((p) => p.u))!, v: median(spots.map((p) => p.v))! } : null,
        };
      })
      .filter((q) => q.rs.length);
    return { zones, all: pool.filter((r) => M.fight(r)), none: pool.filter((r) => !M.fight(r)) };
  }, [M, pool]);
}
export type FightZone = ReturnType<typeof useFights>["zones"][number];

/** After the plant: does the scouted team win the round, site by site? */
export function useAfterPlant() {
  const { M, side } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(
    () =>
      M.sites
        .map((z) => {
          const rs = pool.filter((r) => r.site === z);
          return { z, rs, won: of(rs, won), name: side === "att" ? `They hold ${z} after planting` : `They take ${z} back` };
        })
        .filter((q) => q.rs.length),
    [M, side, pool],
  );
}
