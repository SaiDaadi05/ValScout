"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EVERY_OP, filtersOn, type OpFilter } from "@/lib/operator/engine";
import { EVERY_ROUND } from "@/lib/playcall/engine";
import { count, monthOf, plural } from "@/lib/playcall/math";
import { agentName, inZone } from "@/lib/playcall/names";
import { cx, Pick, type Option } from "./kit";
import { useOperator, useOpFrame } from "./OperatorContext";
import { usePlaycall } from "./PlaycallContext";

/** The filters only the Operator page has, and how much of the season is left under all of them. */
export function OperatorFilters({ on }: { on: boolean }) {
  const { O } = useOpFrame();
  return O ? <Filters on={on} /> : null;
}

function Filters({ on }: { on: boolean }) {
  const { M, setFilter: setRounds } = usePlaycall();
  const { O, B, s, filter, setFilter } = useOperator();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);
  const op = useMemo(() => O.H.all.filter((o) => o.r.s === s && o.start.length), [O, s]);
  const all = useMemo(() => O.H.all.filter((o) => o.r.s === s), [O, s]);
  const rows = <T extends string>(list: [string, number][], name: (k: string) => string): Option<T>[] => list.map(([k, n]) => [k as T, name(k), n]);
  const set = <K extends keyof OpFilter>(k: K) => ({ value: filter[k], on: (v: OpFilter[K]) => setFilter({ [k]: v }) });
  const more = filtersOn(filter).filter((k) => k !== "player");
  const any = on || filtersOn(filter).length > 0;
  const months = [...new Set(M.them.games.map((g) => g.date.slice(0, 7)))];
  return (
    <>
      <Pick label="Carried by" {...set("player")} options={[["all", "Anyone"], ...rows(O.H.players(op), (n) => n)]} />
      <span className="op-more" ref={box}>
        <button className={cx("link", more.length > 0 && "waiting")} aria-expanded={open} onClick={() => setOpen(!open)}>
          {more.length ? `More filters, ${more.length} on` : "More filters"}
        </button>
        {open && (
          <span className="op-more-box">
            <Pick
              label="Got it"
              {...set("how")}
              options={[
                ["all", "Any way"],
                ["new", "New this round"],
                ["carried", "Kept from before"],
              ]}
            />
            <Pick
              label="Opens"
              {...set("zone")}
              options={[
                ["all", "Anywhere"],
                ...rows(
                  count(
                    op.flatMap((o) => O.P.zones(o) ?? []),
                    (z) => z,
                  ),
                  inZone,
                ),
              ]}
            />
            <Pick
              label="Agent"
              {...set("agent")}
              options={[
                ["all", "Any"],
                ...rows(
                  count(
                    op.flatMap((o) => o.start.map((c) => O.H.agent(o, c))),
                    (a) => a,
                  ),
                  agentName,
                ),
              ]}
            />
            <Pick
              label="Result"
              {...set("result")}
              options={[
                ["all", "Any"],
                ["won", "They won"],
                ["lost", "They lost"],
              ]}
            />
            <Pick label="Event" {...set("event")} options={[["all", "Every event"], ...rows(count(all, (o) => o.game?.event), (e) => e)]} />
            <Pick label="Patch" {...set("patch")} options={[["all", "Every patch"], ...rows(count(all, (o) => o.game?.patch).sort((a, b) => +b[0] - +a[0]), (x) => x)]} />
            <Pick label="From" {...set("from")} options={[["all", "The first match"], ...months.map((m): Option<string> => [m, `${monthOf(m)} ${m.slice(0, 4)}`])]} />
          </span>
        )}
      </span>
      <span className={cx("count", any && "op-narrow")} tabIndex={any ? 0 : undefined} data-tip={any ? "Counted on part of the season|Every number on these views uses only the rounds that pass the filters" : undefined}>
        {any ? `Only ${B.op.length} of ${op.length} Operator rounds` : plural(B.op.length, "Operator round")}
      </span>
      {any && (
        <button
          className="link"
          onClick={() => {
            setRounds(EVERY_ROUND);
            setFilter(EVERY_OP);
          }}
        >
          Clear
        </button>
      )}
    </>
  );
}
