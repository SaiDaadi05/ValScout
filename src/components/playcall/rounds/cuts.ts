"use client";

/** One thing you can notice early, and the two piles of rounds it makes: with it and without it. */
import { useMemo } from "react";
import { usePlaycall } from "../PlaycallContext";
import type { CuePart, Verdict } from "@/lib/playcall/cues";
import type { Round } from "@/lib/playcall/model";
import { clock, gap } from "@/lib/playcall/math";
import { inAt } from "@/lib/playcall/reads";
import { abilityName, inZone } from "@/lib/playcall/names";
import { endsAt, oftenPlant, type Sign } from "./facts";
import { signName } from "./words";

/** spot: click on the map. sign: found over the season, or an ability picked by hand. show: we stand three at a site. open: a site without defenders. */
export type Cond =
  | { k: "spot"; c: string; t: number }
  | { k: "sign"; id: string; name: string; cue: CuePart[]; /** site it points at, "" to find out */ z: string; t: number }
  | { k: "show"; z: string; t: number }
  | { k: "open"; z: string; t: number };
interface End {
  key: string;
  label: string;
  test: (r: Round) => boolean;
}
export type Pile = "yes" | "no";
interface Cut {
  cond: Cond;
  yes: Round[];
  no: Round[];
  name: Record<Pile, string>;
  when: string;
  ends: End[];
}
interface Weight {
  /** the ending this pile points at */
  z: string;
  k: number;
  n: number;
  verdict: Verdict;
  works: boolean;
  text: string;
  /** what the count counts, when the sentence above does not say it */
  what: string;
  /** what it is compared with */
  against: string;
}
const thin = (v: Verdict) => v === "few";
const strong = (v: Verdict) => v === "held" || v === "lean";

export function useCuts() {
  const { M, Q, side } = usePlaycall();
  return useMemo(() => {
    const att = side === "att";
    const T = M.them.name;
    const sites: End[] = [...M.sites, "no"].map((z) => ({ key: z, label: z === "no" ? "No plant" : z, test: endsAt(z) }));
    const result: End[] = [
      { key: "lost", label: "Attackers win", test: (r) => !r.w },
      { key: "won", label: `${T} win`, test: (r) => !!r.w },
    ];
    /** a defender crosses to the site in the 15 s after we show there */
    const leaves = (z: string, t: number) => (r: Round) =>
      M.defenders(r).some((j) => {
        const a = M.zoneOf(r, t, j);
        return !!a && a !== z && a !== "Spawn" && [5, 10, 15].some((s) => M.zoneOf(r, t + s, j) === z);
      });
    const own = (r: Round) => (att ? M.attackers(r) : M.defenders(r));
    const stands = (r: Round, c: string, t: number) => own(r).some((j) => M.spotOf(r, t, j) === c);

    function fromSign(s: Sign): Cond {
      if (s.read.side === "def") return s.id === "empty" ? { k: "open", z: s.z, t: 10 } : { k: "show", z: s.z, t: s.t };
      const p = s.read.cue[0];
      if (s.read.cue.length === 1 && p.k === "spot" && p.c.length === 1 && !p.n) return { k: "spot", c: p.c[0], t: p.t };
      return { k: "sign", id: s.id, name: signName(s.read), cue: s.read.cue, z: s.z, t: s.t };
    }
    const retime = (c: Cond, t: number): Cond => (c.k === "sign" ? { ...c, t, cue: c.cue.map((p) => ("t" in p ? { ...p, t } : p)) } : { ...c, t });
    const same = (a: Cond | null, b: Cond | null) =>
      !!a &&
      !!b &&
      a.k === b.k &&
      (a.k === "sign" && b.k === "sign" ? a.id === b.id : a.k === "spot" && b.k === "spot" ? a.c === b.c : a.k !== "spot" && b.k !== "spot" && a.z === b.z);

    function without(c: Cond & { k: "sign" }): string {
      const p = c.cue[0];
      if (c.cue.length > 1) return "Every other round";
      if (p.k === "near") return `Fewer than ${p.n === 3 ? "three" : p.n} ${inZone(p.z)}`;
      if (p.k === "seen") return `Nobody seen ${inZone(p.z)}`;
      if (p.k === "unseen") return `Someone seen ${inZone(p.z)}`;
      if (p.k === "cast") return `No early ${abilityName(p.a)}${p.z ? " there" : ""}`;
      if (p.k === "man") return `${p.p} is somewhere else`;
      return "Every other round";
    }
    function cut(cond: Cond, scope: Round[]): Cut {
      const t = cond.t;
      const live = scope.filter((r) => M.live(r, t));
      const split = (rs: Round[], f: (r: Round) => boolean) => ({ yes: rs.filter(f), no: rs.filter((r) => !f(r)) });
      if (cond.k === "spot") {
        const place = `${inAt(cond.c)} ${cond.c}`;
        return {
          cond,
          ...split(live, (r) => stands(r, cond.c, t)),
          name: att ? { yes: `Someone ${place}`, no: `Nobody ${place}` } : { yes: `A defender ${place}`, no: `No defender ${place}` },
          when: `at ${clock(t)}`,
          ends: att ? sites : result,
        };
      }
      if (cond.k === "sign") {
        const by = cond.cue.some((p) => p.k === "cast" || p.k === "seen" || p.k === "unseen");
        // without its agent an ability cannot be used, so those rounds are on neither side
        const agents = cond.cue.flatMap((p) => (p.k === "cast" ? [M.abilityAgent(p.a)] : []));
        const played = (r: Round) => agents.every((a) => r.ag.slice(0, 5).includes(a));
        return {
          cond,
          ...split(
            scope.filter((r) => Q.holds(r, cond.cue) || (M.live(r, t) && played(r))),
            (r) => Q.holds(r, cond.cue),
          ),
          name: { yes: cond.name, no: without(cond) },
          when: `${by ? "by" : "at"} ${clock(t)}`,
          ends: att ? sites : result,
        };
      }
      if (cond.k === "open")
        return {
          cond,
          ...split(live, (r) => M.nearDef(r, t, cond.z) === 0),
          name: { yes: `Nobody on ${cond.z}`, no: `Someone on ${cond.z}` },
          when: `at ${clock(t)}`,
          ends: result,
        };
      return {
        cond,
        ...split(live, (r) => M.near(r, t, cond.z) >= 3),
        name: { yes: `Three attackers around ${cond.z}`, no: `Fewer than three around ${cond.z}` },
        when: `at ${clock(t)}`,
        ends: [
          { key: "leaves", label: "One rotates", test: leaves(cond.z, t) },
          { key: "stays", label: "Nobody rotates", test: (r) => !leaves(cond.z, t)(r) },
        ],
      };
    }

    /** A pile as a cue the call sheet can count, or null when no cue says it. */
    const cueOf = (c: Cond, side: Pile): CuePart[] | null =>
      c.k === "spot" ? [side === "yes" ? { k: "spot", c: [c.c], t: c.t } : { k: "empty", c: [c.c], t: c.t }] : c.k === "sign" && side === "yes" ? c.cue : null;

    /** Does this pile end differently from the rounds it was taken from? */
    function weigh(c: Cut, side: Pile, scope: Round[]): Weight {
      const rs = c[side];
      if (c.ends === sites) {
        const base = (z: string) => Q.share(scope, z);
        const options = M.sites.map((z) => ({ z, k: rs.filter(endsAt(z)).length }));
        const z =
          c.cond.k === "sign" && c.cond.z && side === "yes"
            ? c.cond.z
            : options.sort((a, b) => b.k / Math.max(1, rs.length) - base(b.z) - (a.k / Math.max(1, rs.length) - base(a.z)))[0].z;
        const j = Q.judge(rs, endsAt(z), base(z), scope);
        const works = strong(j.verdict) && j.rate > j.base;
        // without a pattern, the site they plant most says more than the one that differs most
        const show = works ? z : [...options].sort((a, b) => b.k - a.k)[0].z;
        return {
          z: show,
          k: rs.filter(endsAt(show)).length,
          n: j.n,
          verdict: j.verdict === "lean" && !works ? "none" : j.verdict,
          works,
          text: thin(j.verdict) ? "too few rounds to tell" : !works ? "no site stands out" : oftenPlant(z, j.k, j.n, j.base).replace("They", "they"),
          what: works && j.rate >= 0.5 ? "" : `They plant ${show} in `,
          against: `normally ${scope.filter(endsAt(show)).length} of ${scope.length}`,
        };
      }
      const rest = c[side === "yes" ? "no" : "yes"];
      const hit = c.ends[0].test;
      const k = rest.filter(hit).length;
      const j = Q.judge(rs, hit, k / Math.max(1, rest.length), rest);
      const works = strong(j.verdict) && gap(j.k, j.n, k, rest.length).clear;
      const up = j.rate > j.base;
      const z = up ? c.ends[0].key : c.ends[1].key;
      const text =
        c.cond.k === "show"
          ? !works
            ? "it changes little"
            : up
              ? `a defender ${j.rate >= 0.5 ? "" : "often "}rotates to ${c.cond.z}`
              : `nobody rotates to ${c.cond.z}`
          : !works
            ? "it changes little"
            : up
              ? "attackers win more often"
              : `${T} win more often`;
      const flip = works && !up;
      return {
        z,
        k: flip ? j.n - j.k : j.k,
        n: j.n,
        verdict: strong(j.verdict) && !works ? "none" : j.verdict,
        works,
        text,
        what: c.cond.k === "show" ? (flip ? "Nobody rotates in " : "A defender rotates in ") : flip ? `${T} win ` : "Attackers win ",
        against: `${flip ? rest.length - k : k} of ${rest.length} in the other rounds`,
      };
    }

    /** How much a look at each callout says about how the round ends, 0 to 1. Only looks with 6 rounds on both sides count. */
    function worth(scope: Round[], t: number): Map<string, number> {
      const L = scope.filter((r) => M.live(r, t));
      const out = new Map<string, number>();
      const top = (rs: Round[]) => Math.max(...M.sites.map((z) => rs.filter(endsAt(z)).length));
      const all = top(L);
      for (const c of M.names) {
        if (c.endsWith("Spawn")) continue;
        const yes = L.filter((r) => stands(r, c, t));
        const no = L.filter((r) => !yes.includes(r));
        if (yes.length < 6 || no.length < 6) continue;
        const says = att
          ? (top(yes) + top(no) - all) / L.length / 0.2
          : Math.abs(yes.filter((r) => r.w).length / yes.length - no.filter((r) => r.w).length / no.length) / 0.45;
        out.set(c, Math.max(0, Math.min(1, says)));
      }
      return out;
    }
    return { att, T, cut, weigh, worth, fromSign, retime, same, stands, cueOf };
  }, [M, Q, side]);
}
