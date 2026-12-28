"use client";

/** The questions of a round in order, and the branches every answer opens. */
import { useMemo } from "react";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import type { Round } from "@/lib/playcall/model";
import { gap, plural } from "@/lib/playcall/math";
import { endsAt, FEW, leaders, leadText } from "../facts";
import { turnOf } from "../words";

export interface Branch {
  key: string;
  label: string;
  /** its name away from the question it answers */
  name?: string;
  rs: Round[];
}
export interface Level {
  ask: string;
  list: Branch[];
}
/** Moments about utility, named so that a branch makes sense on its own. */
const CLEAR: Record<string, { yes: string; no: string }> = {
  spend: { yes: "They use 6 or more abilities by 1:20", no: "They use 5 or fewer" },
  // A dot can only be in one place, so a round with both counts as up
  up: { yes: "One player up at some point", no: "One player down, never up" },
  quiet: { yes: "They face 4 or fewer abilities by 1:20", no: "They face 5 or more" },
};
/** Branches with fewer rounds than this share one node. */
const SMALL = 3;
const REST = "rest";
const wins = (rs: Round[]) => rs.filter((r) => r.w).length;

export function useBranches(turn: string) {
  const { M, V, side } = usePlaycall();
  return useMemo(() => {
    const att = side === "att";
    const T = M.them.name;
    const words = { ...turnOf(turn), ...CLEAR[turn] };
    const other = V.momentOf(turn)?.other ?? null;
    const fight = turn === "won";
    /** second of the moment, on either side of it */
    const second = (r: Round) => V.momentOf(turn).at(r) ?? (other ? V.momentOf(other).at(r) : null);
    const at = (r: Round) => Math.min(second(r) ?? 20, r.dur);
    const zone = (r: Round) => {
      const z = M.fight(r)?.zone;
      return z === "Spawn" ? "Mid" : (z ?? "none");
    };
    const place = (z: string) => (z === "Mid" ? "in Mid" : `at ${z}`);

    const fold = (list: Branch[]): Branch[] => {
      const big = list.filter((b) => b.rs.length >= SMALL);
      const small = list.filter((b) => b.rs.length && b.rs.length < SMALL);
      // one small branch keeps its name, and so do all of them when there is nothing else
      if (small.length < 2 || !big.length) return list.filter((b) => b.rs.length);
      const names = small.map((b) => b.label);
      const plants = names.every((x) => x.startsWith("They plant "));
      const label = plants
        ? `They plant ${names.map((x) => x.slice(11)).join(" or ")}`
        : names.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join(" or ");
      return [...big, { key: REST, label: names.length > 2 ? "Anywhere else" : label, rs: small.flatMap((b) => b.rs) }];
    };
    const finish = (rs: Round[]): Level => ({
      ask: att ? "Where do they finish?" : "Where do the attackers finish?",
      list: fold(
        [...M.sites, "no"]
          .map((z) => ({ key: `end:${z}`, label: z === "no" ? "No plant" : att ? `They plant ${z}` : `Planted at ${z}`, rs: rs.filter(endsAt(z)) }))
          .sort((a, b) => b.rs.length - a.rs.length),
      ),
    });
    const winner = (rs: Round[]): Level => ({
      ask: "Who wins the round?",
      list: [
        { key: "w", label: `${T} win`, rs: rs.filter((r) => r.w) },
        { key: "l", label: `${T} lose`, rs: rs.filter((r) => !r.w) },
      ].filter((b) => b.rs.length),
    });

    /** The next question for these rounds, or none at the end of a branch. */
    function level(path: string[], rs: Round[]): Level | null {
      const last = path.at(-1);
      if (!last) {
        const yes = rs.filter((r) => V.momentOf(turn).at(r) !== null);
        const no = other ? rs.filter((r) => V.momentOf(turn).at(r) === null && V.momentOf(other).at(r) !== null) : [];
        const never = rs.filter((r) => !yes.includes(r) && !no.includes(r));
        return {
          ask: fight ? "Who wins the first fight?" : words.name,
          list: [
            { key: "yes", label: fight ? `${T} win it` : words.yes, name: fight ? "First fight won" : words.yes, rs: yes },
            { key: "no", label: fight ? `${T} lose it` : words.no, name: fight ? "First fight lost" : words.no, rs: no },
            { key: "never", label: fight ? "No fight before the plant" : other ? "It never came up" : "Every other round", rs: never },
          ].filter((b) => b.rs.length),
        };
      }
      if (last === REST || last === "w" || last === "l") return null;
      if (last.startsWith("end:")) return winner(rs);
      if (fight && (last === "yes" || last === "no"))
        return {
          ask: "Where was it?",
          list: fold(
            [...new Set([...M.zones, ...M.sites])]
              .map((z) => ({ key: `in:${z}`, label: z === "Mid" ? "In Mid" : `At ${z}`, rs: rs.filter((r) => zone(r) === z) }))
              .sort((a, b) => b.rs.length - a.rs.length),
          ),
        };
      return finish(rs);
    }

    /** What the open branch says: a sentence, its counts, and the node it is about. */
    function finding(path: string[], rs: Round[], next: Level | null): { text: string; lead: string; key: string | null } {
      const last = path.at(-1);
      const n = rs.length;
      const top = [...(next?.list ?? [])].filter((b) => b.key !== REST).sort((a, b) => b.rs.length - a.rs.length)[0] ?? next?.list[0];
      const how = () => {
        if (!fight) return `${path[0] === "yes" ? words.yes : path[0] === "no" ? words.no : "Every other round"}:`;
        if (path[0] === "never") return "No fight before the plant:";
        const z = path[1]?.startsWith("in:") ? ` ${place(path[1].slice(3))}` : "";
        return `First fight ${path[0] === "yes" ? "won" : "lost"}${z}:`;
      };
      if (n < FEW && last !== "w" && last !== "l") return { text: n ? `Only ${plural(n, "round")}` : "No rounds left", lead: "", key: null };
      if (!last) {
        const [a, b] = [next!.list.find((x) => x.key === "yes")?.rs ?? [], next!.list.find((x) => x.key === "no")?.rs ?? []];
        const g = gap(wins(a), a.length, wins(b), b.length);
        const thin = b.length > 0 && Math.min(a.length, b.length) < FEW;
        const most = wins(a) / Math.max(1, a.length) > 0.5;
        const text = thin
          ? "Too few rounds to compare"
          : fight
            ? !g.clear
              ? `The first fight changes little for ${T}`
              : g.d > 0
                ? `${T} win ${most ? "most" : "more"} rounds when they win the first fight`
                : `${T} win more rounds when they lose the first fight`
            : !b.length
              ? `${words.yes}: ${T} win ${wins(a)} of ${a.length}`
              : !g.clear
                ? `${words.yes}: it changes little`
                : `${words.yes}: ${T} win ${g.d > 0 ? (most ? "most rounds" : "more rounds") : "fewer rounds"}`;
        return {
          text,
          lead: b.length
            ? fight
              ? `${thin || !g.clear ? `${T} win ` : ""}${wins(a)} of ${a.length}, and ${wins(b)} of ${b.length} when they lose it.`
              : `${T} win ${wins(a)} of ${a.length}. ${words.no}: ${wins(b)} of ${b.length}.`
            : "",
          key: a.length && !thin ? "yes" : null,
        };
      }
      if (!next)
        return {
          text:
            last === REST
              ? `${plural(n, "other round")}`
              : last === "w"
                ? `${T} won ${n === 1 ? "this round" : `these ${n} rounds`}`
                : `${T} lost ${n === 1 ? "this round" : `these ${n} rounds`}`,
          lead: "",
          key: last,
        };
      if (last.startsWith("end:")) {
        const k = wins(rs);
        const z = last.slice(4);
        const half = k / n;
        return {
          text: `${z === "no" ? "Without a plant" : `Once ${z} is planted`}, ${T} win ${k === n ? "every round" : k === 0 ? "none" : half > 0.5 ? "most rounds" : half === 0.5 ? "half" : "less than half"}`,
          lead: `${k} of ${n}.`,
          key: half >= 0.5 ? "w" : "l",
        };
      }
      const share = (top?.rs.length ?? 0) / n;
      if (next.ask === "Where was it?") {
        const near = Object.fromEntries([...new Set([...M.zones, ...M.sites])].map((z) => [z, rs.filter((r) => zone(r) === z).length]));
        const lead = leaders(near);
        return {
          text: `They ${last === "yes" ? "win" : "lose"} it ${lead
            .map(place)
            .join(" or ")
            .replace(/ or at /g, " or ")} ${share > 0.5 ? "in most rounds" : "most often"}`,
          lead: `${lead.map((z) => `${near[z]} of ${n} ${place(z)}`).join(", ")}.`,
          key: lead.length === 1 ? top!.key : null,
        };
      }
      // first whether they plant at all, then where
      const by = M.mix(rs).by;
      const down = rs.filter((r) => r.site).length;
      const who = att ? "they" : "attackers";
      if (down * 2 < n) return { text: `${how()} ${att ? "they do not plant" : "nobody plants"} in most rounds`, lead: `${n - down} of ${n}.`, key: "end:no" };
      const lead = leaders(by);
      return {
        text: `${how()} ${who} plant ${leadText(by)}`,
        lead: `${down} of ${n} planted, ${lead.map((z) => `${by[z]} at ${z}`).join(" and ")}.`,
        key: lead.length === 1 ? `end:${lead[0]}` : null,
      };
    }
    /** "First fight won at A": the last steps as one name */
    const nameOf = (steps: Branch[]) => {
      const last = steps.at(-1);
      const before = steps.at(-2);
      if (!last) return "";
      return last.key.startsWith("in:") && before ? `${before.name} ${place(last.key.slice(3))}` : (last.name ?? last.label);
    };
    return { att, T, fight, at, level, finding, nameOf };
  }, [M, V, side, turn]);
}
