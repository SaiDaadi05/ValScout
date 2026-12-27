"use client";

import Link from "next/link";
import { useMatch } from "../MatchContext";
import type { NavPage } from "../nav";
import { BUYS, DEFAULT_FILTERS, effectiveMap, mapsPlayed } from "@/lib/filters";
import { BUY_LABEL, title } from "@/lib/format";
import { day, plural } from "@/lib/playcall/math";
import type { Buy } from "@/lib/types";
import { EVERY_ROUND, type RoundFilter } from "@/lib/playcall/engine";
import { Transport } from "../board2d/Transport";
import { Pick, Row, type Option } from "./kit";
import { OperatorFilters } from "./OperatorFilters";
import { TreeFilters } from "./pages/operator/tree/TreeBars";
import { useFrame, usePlaycall, useRounds } from "./PlaycallContext";

/** Matches, buy and opponent: the quick filters of the map pages. `operator` puts the filters of its page in their row. */
function QuickFilters({ operator }: { operator?: boolean }) {
  const { M, filter, setFilter, side } = usePlaycall();
  const { pool } = useRounds();
  const T = M.them;
  const set = (patch: Partial<RoundFilter>) => setFilter({ ...filter, ...patch });
  const eras: Option<RoundFilter["era"]>[] = [["all", `All ${T.games.length}`]];
  if (T.since) eras.push(["now", `${T.since.label} (new lineup)`], ["old", T.since.before]);
  const on = filter.era !== "all" || filter.buy !== "all" || filter.opp !== "all" || (filter.op !== "all" && !operator);
  return (
    <Row gap={18} className="quick">
      <Pick label="Matches" value={filter.era} on={(era) => set({ era })} options={eras} />
      <Pick
        label="Buy"
        value={filter.buy}
        on={(buy) => set({ buy })}
        options={[
          ["all", "Any"],
          ["full", "Full buy"],
          ["half", "Half or eco"],
          ["pistol", "Pistol"],
        ]}
      />
      <Pick
        label="Against"
        value={filter.opp}
        on={(opp) => set({ opp })}
        options={[["all", "Everyone"], ...T.games.map((g, i): Option<string> => [String(i), `${g.opp}, ${day(g.date)}`])]}
      />
      {operator ? (
        <OperatorFilters on={on} />
      ) : (
        <>
          {pool.some((r) => r.O) && (
            <Pick
              label="Operator"
              value={filter.op}
              on={(op) => set({ op })}
              options={[
                ["all", "Any"],
                ["with", "They have one"],
                ["without", "They have none"],
              ]}
            />
          )}
          <span className="count">{plural(pool.length, side === "att" ? "attack round" : "defense round")}</span>
          {on && (
            <button className="link" onClick={() => setFilter(EVERY_ROUND)}>
              Clear
            </button>
          )}
        </>
      )}
    </Row>
  );
}

/** What the page counts, when it has no filters. */
function Coverage({ page }: { page: NavPage }) {
  const { M, map } = usePlaycall();
  const g = M.them.games;
  if (page.href === "/round") return <span className="faint">Solid ring: recorded. Dashed ring: estimated.</span>;
  const year = (d: string) => d.slice(0, 4);
  const [a, b] = [g[0].date, g[g.length - 1].date];
  return (
    <span className="faint">
      {M.them.name} on {title(map ?? "")}, {plural(g.length, "map")}, {day(a)}
      {year(a) !== year(b) ? ` ${year(a)}` : ""}
      {g.length > 1 ? ` to ${day(b)}` : ""} {year(b)}
    </span>
  );
}

/** Pages that scroll keep every filter they have today: the common ones here, the rest in the panel. */
function PageFilters({ page, open, setOpen }: { page: NavPage; open: boolean; setOpen: (o: boolean) => void }) {
  const { them, filters: f, setFilters, resetFilters } = useMatch();
  if (!them || !page.filters.length) return <span className="faint">Every map and match in the data.</span>;
  const has = (k: NavPage["filters"][number]) => page.filters.includes(k);
  const active = page.filters.filter((k) => JSON.stringify(f[k]) !== JSON.stringify(DEFAULT_FILTERS[k]) && !(k === "map" && page.singleMap));
  const more = active.filter((k) => !["map", "side", "buys"].includes(k)).length;
  const maps: Option<string>[] = mapsPlayed(them).map(([m, n]) => [m, title(m), n]);
  if (!page.singleMap) maps.unshift(["all", "All maps", them.games.length]);
  const buy = f.buys.length === 1 ? f.buys[0] : f.buys.length ? "some" : "any";
  return (
    <Row gap={18} className="quick">
      {has("map") && <Pick label="Map" value={page.singleMap ? (effectiveMap(them, f.map) ?? "") : f.map} on={(map) => setFilters({ map })} options={maps} />}
      {has("side") && (
        <Pick
          label="Side"
          value={f.side}
          on={(side) => setFilters({ side })}
          options={[
            ["both", "Both"],
            ["attacker", "Attack"],
            ["defender", "Defense"],
          ]}
        />
      )}
      {has("buys") && (
        <Pick
          label="Their buy"
          value={buy}
          on={(b) => b !== "some" && setFilters({ buys: b === "any" ? [] : [b as Buy] })}
          options={[
            ["any", "Any"],
            ...BUYS.map((b): Option<string> => [b, BUY_LABEL[b]]),
            ...(buy === "some" ? [["some", f.buys.map((b) => BUY_LABEL[b]).join(" or ")] as Option<string>] : []),
          ]}
        />
      )}
      <button className={open ? "link waiting" : "link"} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Close filters" : `All filters${more ? `, ${more} on` : ""}`}
      </button>
      {active.length > 0 && (
        <button className="link" onClick={() => resetFilters(page.filters.filter((k) => k !== "map" || !page.singleMap))}>
          Clear
        </button>
      )}
    </Row>
  );
}

export function BottomBar({ page, filtersOpen, setFiltersOpen }: { page: NavPage; filtersOpen: boolean; setFiltersOpen: (o: boolean) => void }) {
  const { engine, plan, calls } = useFrame();
  const ok = plan.filter((id) => calls(id).ok).length;
  if (page.href === "/coach") return <Transport />;
  return (
    <>
      {page.href === "/operator/map" ? (
        <TreeFilters />
      ) : page.screen === "scroll" ? (
        <PageFilters page={page} open={filtersOpen} setOpen={setFiltersOpen} />
      ) : !engine ? (
        <span />
      ) : page.quick ? (
        <QuickFilters operator={page.href === "/operator"} />
      ) : (
        <Coverage page={page} />
      )}
      {engine && (
        <Link className="plan-link" href="/brief" data-tip="The calls in the match brief|Blue until staff approve them">
          Plan: {plural(plan.length, "call")}, {ok} approved
        </Link>
      )}
    </>
  );
}
