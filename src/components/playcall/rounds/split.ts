"use client";

/** The ways to split rounds, what each split says in words, and what sets a group apart. */
import { useMemo } from "react";
import { usePlaycall } from "../PlaycallContext";
import type { Round } from "@/lib/playcall/model";
import { clock, count, day, gap, plural } from "@/lib/playcall/math";
import { BUYS } from "@/lib/playcall/names";
import { endsAt, FEW, leaders, leadText } from "./facts";
import { setupName, startName } from "./words";

export type By = "finish" | "start" | "match" | "buy" | "foe" | "result" | "era" | `player:${string}`;
export interface Grp {
  key: string;
  label: string;
  /** a second line under the label */
  sub: string;
  rs: Round[];
}
export interface Step {
  by: By;
  key: string;
}
/** One thing that sets rounds apart from the others, with both counts. */
export interface Apart {
  text: string;
  own: [number, number];
  other: [number, number];
}
/** One sentence about a split, its count, and the rounds it is about. */
interface Finding {
  text: string;
  key: string | null;
  k: number;
  n: number;
  of: string;
  says: (r: Round) => boolean;
}
export const playerOf = (by: By) => (by.startsWith("player:") ? by.slice(7) : null);
/** what the other team could buy, after "against" */
const FOE = ["a pistol buy", "an eco", "a half buy", "a full buy"];
const wins = (rs: Round[]) => rs.filter((r) => r.w).length;
const low = (s: string) => (/^(They|Most|Teams|No |All |Attackers|The )/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export function useSplits() {
  const { M, V, side } = usePlaycall();
  return useMemo(() => {
    const att = side === "att";
    const T = M.them.name;
    const since = M.them.since;
    /** the second at which starts and set-ups are taken */
    const T0 = att ? 20 : 10;
    const startOf = (r: Round) => (att ? r.opening : V.setup(r));
    /** leftovers stand last, however many there are */
    const rest = (key: string) => key === "over" || key === "Other set-ups";
    const startLabel = (key: string) => (att ? startName(key) : setupName(key));
    const areaOf = (name: string) => (r: Round) => {
      const j = V.slotOf(r, name);
      if (r.dur <= T0 || !M.aliveAt(r, j, T0)) return "down";
      const z = M.zoneOf(r, T0, j);
      return !z || z === "Spawn" ? "back" : z;
    };
    const areaLabel = (z: string) => (z === "down" ? `Down by ${clock(T0)}` : z === "back" ? "Still at the back" : z === "Mid" ? "In Mid" : `Around ${z}`);

    const ends = (rs: Round[]) =>
      [...M.sites, "no"]
        .map((z) => [z, rs.filter(endsAt(z)).length] as const)
        .filter(([, n]) => n)
        .map(([z, n]) => (z === "no" ? `${n} no plant` : `${z} ${n}`))
        .join(", ");
    /** the rounds a split is about: a player's own rounds, or all of them */
    const among = (by: By, rs: Round[]) => {
      const p = playerOf(by);
      return p ? rs.filter((r) => V.slotOf(r, p) >= 0) : rs;
    };
    function groups(by: By, all: Round[]): Grp[] {
      const rs = among(by, all);
      const make = (key: string, label: string, q: Round[], sub = `won ${wins(q)}`): Grp => ({ key, label, rs: q, sub });
      const p = playerOf(by);
      const out: Grp[] = p
        ? [...M.zones, "back", "down"].map((z) => {
            const q = rs.filter((r) => areaOf(p)(r) === z);
            return make(z, z === "down" && q.some((r) => r.dur <= T0) ? `Down or over by ${clock(T0)}` : areaLabel(z), q);
          })
        : by === "finish"
          ? [...M.sites, "no"].map((z) => make(z, z === "no" ? "No plant" : att ? `Plant ${z}` : `Planted at ${z}`, rs.filter(endsAt(z))))
          : by === "start"
            ? count(rs, startOf)
                .map(([k]) => k)
                .sort((a, b) => Number(rest(a)) - Number(rest(b)))
                .map((k) =>
                  make(
                    k,
                    startLabel(k),
                    rs.filter((r) => startOf(r) === k),
                  ),
                )
            : by === "match"
              ? M.them.games.map((g, i) =>
                  make(
                    String(i),
                    g.opp,
                    rs.filter((r) => r.g === i),
                    `${day(g.date)}, won ${rs.filter((r) => r.g === i && r.w).length}`,
                  ),
                )
              : by === "buy"
                ? BUYS.map((b, i) =>
                    make(
                      String(i),
                      b,
                      rs.filter((r) => r.b === i),
                    ),
                  )
                : by === "foe"
                  ? BUYS.map((_, i) =>
                      make(
                        String(i),
                        `Against ${FOE[i]}`,
                        rs.filter((r) => r.o === i),
                      ),
                    )
                  : by === "result"
                  ? [
                      make(
                        "won",
                        `${T} won`,
                        rs.filter((r) => r.w),
                        "",
                      ),
                      make(
                        "lost",
                        `${T} lost`,
                        rs.filter((r) => !r.w),
                        "",
                      ),
                    ]
                  : since
                    ? [
                        make(
                          "old",
                          since.before,
                          rs.filter((r) => !r.recent),
                          ends(rs.filter((r) => !r.recent)),
                        ),
                        make(
                          "now",
                          since.label,
                          rs.filter((r) => r.recent),
                          ends(rs.filter((r) => r.recent)),
                        ),
                      ]
                    : [];
      return out.filter((g) => g.rs.length);
    }

    /** "Plant A" as the start of a sentence about those rounds */
    const scope = ({ by, key }: Step) => {
      const p = playerOf(by);
      if (p)
        return `With ${p} ${areaLabel(key)
          .toLowerCase()
          .replace(/ ([a-c])$/, (s) => s.toUpperCase())
          .replace("mid", "Mid")}`;
      if (by === "finish")
        return att ? (key === "no" ? "When they do not plant" : `When they plant ${key}`) : key === "no" ? "When nobody plants" : `When attackers plant ${key}`;
      if (by === "start")
        return att
          ? key === "over"
            ? "When it is over early"
            : key === "spread"
              ? "When they start spread out"
              : `When they start ${startName(key)
                  .toLowerCase()
                  .replace(/ ([a-c])$/, (s) => s.toUpperCase())
                  .replace("mid", "Mid")}`
          : `With ${setupName(key)}`;
      if (by === "match") return `Against ${M.them.games[+key].opp}`;
      if (by === "buy") return key === "3" ? "On full buys" : key === "0" ? "On pistol rounds" : key === "1" ? "On ecos" : "On half buys";
      if (by === "foe") return `Against ${FOE[+key]}`;
      if (by === "result") return key === "won" ? "When they win" : "When they lose";
      return key === "now" ? since!.label : since!.before;
    };
    /** the group left after every step */
    const follow = (steps: Step[], all: Round[]) =>
      steps.reduce<{ key: string; label: string; rs: Round[] }[]>((out, s) => {
        const g = groups(s.by, out.at(-1)?.rs ?? all).find((x) => x.key === s.key);
        return [...out, { key: s.key, label: g?.label ?? "Nothing left", rs: g?.rs ?? [] }];
      }, []);

    function finding(by: By, list: Grp[], rs: Round[], steps: Step[]): Finding {
      const n = among(by, rs).length;
      const p = playerOf(by);
      const say = (text: string, key: string | null, k: number, m = n, of = "rounds", says?: (r: Round) => boolean): Finding => ({
        text: steps.length
          ? `${steps.map((s, i) => (i ? low(scope(s)).replace(/^When|^With|^On|^Against/, (x) => x.toLowerCase()) : scope(s))).join(", ")}, ${low(text)}`
          : text,
        key,
        k,
        n: m,
        of,
        says: says ?? ((r) => !!list.find((g) => g.key === key)?.rs.includes(r)),
      });
      if (!n) return say("No rounds left", null, 0);
      if (n < FEW) return { ...say("", null, n), text: `Only ${plural(n, "round")}` };
      const big = (skip: string[]) => list.filter((g) => !skip.includes(g.key)).sort((a, b) => b.rs.length - a.rs.length)[0] ?? list[0];
      const most = (g: Grp) => g.rs.length / n > 0.5;
      // a few rounds more is no lead
      const level = (g: Grp, skip: string[]) => list.filter((x) => !skip.includes(x.key) && g.rs.length - x.rs.length <= Math.max(1, n * 0.05));
      const both = (gs: Grp[]) => (r: Round) => gs.some((g) => g.rs.includes(r));
      if (p) {
        const g = big(["down"]);
        const even = level(g, ["down"]);
        // the same count as on the other pages: rounds they are still in
        const there = n - (list.find((x) => x.key === "down")?.rs.length ?? 0);
        const of = "rounds they are still in then";
        if (even.length > 1) return say(`No spot stands out for ${p} at ${clock(T0)}`, null, g.rs.length, there, `${of}, at most`, both(even));
        const where = g.key === "back" ? "is still at the back" : g.key === "Mid" ? "is in Mid" : `is around ${g.key}`;
        return say(`${p} ${where} ${most(g) ? "in most rounds" : "most often"} at ${clock(T0)}`, g.key, g.rs.length, there, of);
      }
      if (by === "finish") {
        const g = big(["no"]);
        if (g.key === "no") return say(att ? "They never plant" : "Attackers never plant", g.key, g.rs.length);
        const by = Object.fromEntries(M.sites.map((z) => [z, rs.filter(endsAt(z)).length]));
        const top = leaders(by);
        if (top.length > 1) {
          const even = list.filter((x) => top.includes(x.key));
          const k = even.reduce((a, x) => a + x.rs.length, 0);
          return say(
            att ? `${steps.length ? "they" : T} finish at ${leadText(by)}` : `Attackers plant ${leadText(by)}`,
            null,
            k,
            n,
            `rounds, ${even.map((x) => `${x.rs.length} at ${x.key}`).join(" and ")}`,
            both(even),
          );
        }
        return say(
          att
            ? steps.length
              ? `They finish at ${g.key} most`
              : `${T} finish at ${g.key} most`
            : steps.length
              ? `Attackers plant ${g.key} most`
              : `Attackers plant ${g.key} most against ${T}`,
          g.key,
          g.rs.length,
        );
      }
      if (by === "start") {
        const g = big(["over", "Other set-ups"]);
        const even = level(g, ["over", "Other set-ups"]);
        if (even.length > 1) return say(att ? "No start stands out" : "No set-up stands out", null, g.rs.length, n, "rounds at most", both(even));
        const how = att
          ? g.key === "spread"
            ? "start spread out"
            : g.key === "over"
              ? "are over early"
              : `start ${g.key === "Mid" ? "through Mid" : `toward ${g.key}`}`
          : `start with ${g.label}`;
        const who = att ? "They" : T;
        return say(most(g) ? `Most rounds ${how}` : `${who} ${how} most often`, g.key, g.rs.length);
      }
      if (by === "match") {
        // single matches are too short for a claim about one of them, so this counts matches
        const good = list.filter((g) => wins(g.rs) / g.rs.length > 0.5);
        const text =
          list.length === 1
            ? `All of these are against ${list[0].label}`
            : `${T} won most of ${steps.length ? "these" : `their ${att ? "attack" : "defense"}`} rounds in ${good.length} of ${list.length} matches`;
        return say(text, null, 0, 0, "", (r) => good.some((g) => g.rs.includes(r)));
      }
      if (by === "buy") {
        const g = list.find((x) => x.key === "3") ?? big([]);
        return say(
          g.key === "3"
            ? steps.length
              ? "most rounds are full buys"
              : `${T} win ${wins(g.rs) / g.rs.length > 0.5 ? "most of" : "fewer than half of"} their full buys`
            : `${T} rarely have a full buy`,
          g.key,
          steps.length ? g.rs.length : wins(g.rs),
          steps.length ? n : g.rs.length,
          steps.length ? "rounds" : "full buys won",
        );
      }
      if (by === "foe") {
        const g = big([]);
        const k = wins(g.rs);
        return say(`${T} win ${k / g.rs.length > 0.5 ? "most" : k / g.rs.length === 0.5 ? "half" : "fewer than half"} of them against ${FOE[+g.key]}`, g.key, k, g.rs.length, "won");
      }
      if (by === "result") {
        const k = wins(rs);
        return say(
          `${T} win ${k / n > 0.5 ? "more than half" : k / n === 0.5 ? "half" : "fewer than half"} of ${steps.length ? "them" : `their ${att ? "attack" : "defense"} rounds`}`,
          k / n >= 0.5 ? "won" : "lost",
          k / n >= 0.5 ? k : n - k,
          n,
          k / n >= 0.5 ? "won" : "lost",
        );
      }
      const now = rs.filter((r) => r.recent);
      const old = rs.filter((r) => !r.recent);
      const moved = M.sites
        .map((z) => ({ z, k: now.filter(endsAt(z)).length, o: old.filter(endsAt(z)).length }))
        .map((q) => ({ ...q, g: gap(q.k, now.length, q.o, old.length) }))
        .filter((q) => q.g.clear)
        .sort((a, b) => Math.abs(b.g.d) - Math.abs(a.g.d))[0];
      if (!moved) return say(`No clear change ${since?.text ?? ""}`, null, now.length, n, `rounds ${since?.text ?? ""}`);
      return say(
        `${att ? "They go" : "Teams go"} ${moved.z} ${moved.g.d > 0 ? "more" : "less"} ${since!.text}`,
        null,
        moved.k,
        now.length,
        `rounds, ${moved.o} of ${old.length} before`,
        endsAt(moved.z),
      );
    }

    /** What the picked rounds do clearly more or less often than the others. */
    function apart(own: Round[], other: Round[], used: By[]): Apart[] {
      const fought = (r: Round) => !!M.fight(r);
      const list: { by: By | "fight"; text: string; yes: (r: Round) => boolean; in?: (r: Round) => boolean }[] = [
        ...M.sites.map((z) => ({ by: "finish" as const, text: att ? `plant ${z}` : `end with a plant at ${z}`, yes: endsAt(z) })),
        { by: "finish", text: "end without a plant", yes: endsAt("no") },
        ...count(own, startOf)
          .filter(([k]) => k !== "over" && k !== "Other set-ups")
          .slice(0, 4)
          .map(([k]) => ({
            by: "start" as const,
            text: att ? (k === "spread" ? "start spread out" : k === "Mid" ? "start through Mid" : `start toward ${k}`) : `start with ${setupName(k)}`,
            yes: (r: Round) => startOf(r) === k,
          })),
        { by: "fight", text: "begin with a won first fight", yes: (r) => !!M.fight(r)?.won, in: fought },
        { by: "result", text: "are won", yes: (r) => !!r.w },
        { by: "buy", text: "are full buys", yes: (r) => r.b === 3 },
        ...(since ? [{ by: "era" as const, text: `were played ${since.text}`, yes: (r: Round) => r.recent }] : []),
      ];
      return list
        .filter((q) => q.by === "fight" || !used.includes(q.by))
        .map((q) => {
          const [a, b] = [own, other].map((rs) => rs.filter(q.in ?? (() => true)));
          const A: [number, number] = [a.filter(q.yes).length, a.length];
          const B: [number, number] = [b.filter(q.yes).length, b.length];
          const g = gap(...A, ...B);
          return { text: `${g.d > 0 ? "More" : "Fewer"} ${q.text}`, own: A, other: B, g };
        })
        .filter((q) => q.g.clear && Math.abs(q.g.d) >= 0.12)
        .sort((x, y) => Math.abs(y.g.d) - Math.abs(x.g.d))
        .slice(0, 3);
    }

    const options: [By, string][] = [
      ["finish", att ? "Finish" : "Site"],
      ["start", att ? "Start" : "Set-up"],
      ["match", "Match"],
      ["buy", "Buy"],
      ["foe", "The other team's buy"],
      ["result", "Result"],
      ...(since ? [["era", since.label] as [By, string]] : []),
    ];
    const about: Partial<Record<By, string>> = {
      finish: att ? "Where they plant" : "Where attackers plant",
      start: att ? `Where three or more stand at ${clock(20)}` : `How they stand at ${clock(10)}`,
      match: "One group for every match",
      buy: "What they could buy",
      foe: "What the other team could buy in the same rounds",
      result: "Rounds won and lost",
      era: since ? `Before and ${since.text}, when the lineup changed` : "",
    };
    return { att, T, T0, since, among, groups, scope, follow, finding, apart, options, about };
  }, [M, V, side]);
}
