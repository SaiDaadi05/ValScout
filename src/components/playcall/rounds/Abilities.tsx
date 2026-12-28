"use client";

/** The abilities of a side as things to notice: one row to pick from, and every throw of the picked one on the map. */
import { useMemo } from "react";
import type { CuePart } from "@/lib/playcall/cues";
import type { Round } from "@/lib/playcall/model";
import { clock, count, plural } from "@/lib/playcall/math";
import { abilityName, agentName } from "@/lib/playcall/names";
import { DEEP } from "../colors";
import { useScale } from "../field";
import { Ability } from "../kit";
import { usePlaycall } from "../PlaycallContext";
import type { Cond } from "./cuts";
import { Icon, press, usePopover, useRem, useRoundText } from "./kit";

type Cast = CuePart & { k: "cast" };
/** The throw a condition is about, if it is about one. */
export const castOf = (c: Cond | null) => (c?.k === "sign" ? c.cue.find((p): p is Cast => p.k === "cast") : undefined);
/** "Early Haunt at A", or anywhere without a zone */
export const castCond = (a: string, t: number, z?: string): Cond => ({
  k: "sign",
  id: `cast:${a}:${z ?? ""}`,
  name: `Early ${abilityName(a)}${z ? (z === "Mid" ? " in Mid" : ` at ${z}`) : ""}`,
  cue: [{ k: "cast", a, t, ...(z ? { z } : {}) }],
  z: "",
  t,
});

/** Abilities used in 8 rounds or more of the first 30 seconds, most used first. */
export function useAbilities(rs: Round[], until: number) {
  const { M } = usePlaycall();
  return useMemo(() => {
    const all = M.casts(rs, (c) => c.own && c.t >= 0 && c.t <= until);
    return count(all, (c) => c.a)
      .map(([a]) => ({ a, n: new Set(all.filter((c) => c.a === a).map((c) => c.r)).size }))
      .filter((q) => q.n >= 8)
      .sort((x, y) => y.n - x.n);
  }, [M, rs, until]);
}

const FIRST = 7;
export function AbilityRow({ list, on, onPick }: { list: { a: string; n: number }[]; on: string; onPick: (a: string) => void }) {
  const { M } = usePlaycall();
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const rem = useRem();
  // the picked one stays in the row, also when it came from the list
  const top = list.slice(0, FIRST);
  const row = top.some((q) => q.a === on) ? top : [...top.slice(0, FIRST - 1), ...list.filter((q) => q.a === on)];
  return (
    <div className="ability-row" ref={ref}>
      {row.map(({ a, n }) => (
        <button key={a} aria-pressed={a === on} aria-label={abilityName(a)} onClick={() => onPick(a)}>
          <Ability a={a} size={2.25 * rem} tip={`${abilityName(a)}, ${agentName(M.abilityAgent(a))}|Used early in ${plural(n, "round")}`} />
        </button>
      ))}
      {list.length > row.length && (
        <button className="more" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
          All {list.length}
          <Icon name="down" size={0.75} />
        </button>
      )}
      {open && (
        <div className="pop" role="dialog" aria-label="Every ability">
          {list.map(({ a, n }) => (
            <button key={a} aria-pressed={a === on} onClick={() => (onPick(a), setOpen(false))}>
              <Ability a={a} size={2 * rem} />
              <b>{abilityName(a)}</b>
              <i>{n}</i>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Where a player stood at every early throw. Diamonds, because a dot is always a whole round. */
export function Throws({ cast, rs, onPick }: { cast: Cast; rs: Round[]; onPick: (r: Round) => void }) {
  const { M } = usePlaycall();
  const text = useRoundText();
  const r = (0.34 * useRem()) / useScale();
  const list = useMemo(() => M.casts(rs, (c) => c.own && c.a === cast.a && c.t >= 0 && c.t <= cast.t), [M, rs, cast.a, cast.t]);
  return list.map((c, i) => {
    const off = !!cast.z && M.floor.zoneAt(c.u, c.v) !== cast.z;
    const x = text(c.r);
    return (
      <path
        key={i}
        d={`M0 ${-r * 1.3}L${r * 1.3} 0L0 ${r * 1.3}L${-r * 1.3} 0z`}
        transform={`translate(${c.u * 1000} ${c.v * 1000})`}
        className="throw"
        fill="#EAF0F9"
        stroke={DEEP}
        strokeWidth={r * 0.35}
        opacity={off ? 0.35 : 0.9}
        data-tip={`${c.player} at ${clock(c.t)}|${x.match}, ${x.date}, round ${x.round}. ${x.end}. Click to watch`}
        {...press(() => onPick(c.r), `${c.player} at ${clock(c.t)}, round ${x.round}`)}
      />
    );
  });
}
