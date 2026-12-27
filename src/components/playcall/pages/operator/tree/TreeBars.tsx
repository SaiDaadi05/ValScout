"use client";

import { filtered, NO_FILTERS, type Filters } from "@/lib/operator/tree/nodes";
import { plural } from "@/lib/playcall/math";
import { useMatch } from "../../../../MatchContext";
import { Pick, Row, Seg, type Option } from "../../../kit";
import { set, setFilters, useOpenTeam, useStore } from "./store";

/** Filters of the Operator map, in the bottom bar. They count over every map of the team. */
export function TreeFilters() {
  const { themId } = useMatch();
  return useOpenTeam() === themId ? <Open /> : <span />;
}
function Open() {
  const team = useStore((s) => s.team);
  const f = useStore((s) => s.filters);
  const n = useStore((s) => s.tree.n);
  const all = team.maps.reduce((q, m) => q + m.sides[0].rounds.length + m.sides[1].rounds.length, 0);
  const one = <K extends keyof Filters>(k: K) => ({ value: f[k], on: (v: Filters[K]) => setFilters({ [k]: v }) });
  return (
    <Row gap={18} className="quick">
      <Pick
        label="Matches"
        {...one("last")}
        options={[
          [0, "All"],
          [25, "Last 25 maps"],
          [10, "Last 10 maps"],
        ]}
      />
      <Pick label="Carried by" {...one("player")} options={[["all", "Anyone"], ...team.players.map((p): Option<string> => [p.name, p.name, p.n])]} />
      <Pick
        label="Got it"
        {...one("how")}
        options={[
          ["all", "Any way"],
          ["new", "New this round"],
          ["carried", "Kept from before"],
        ]}
      />
      <Pick
        label="Result"
        {...one("result")}
        options={[
          ["all", "Any"],
          ["won", "They won"],
          ["lost", "They lost"],
        ]}
      />
      <span className="count">{filtered(f) ? `Only ${n} of ${all} Operator rounds` : plural(n, "Operator round")}</span>
      {filtered(f) && (
        <button className="link" onClick={() => setFilters(NO_FILTERS)}>
          Clear
        </button>
      )}
    </Row>
  );
}

/** The same rounds as a coach reads them, or as a player needs them. */
export function TreeReading() {
  const { themId } = useMatch();
  return useOpenTeam() === themId ? <Reading /> : null;
}
function Reading() {
  const player = useStore((s) => s.player);
  return (
    <Seg
      label="Reading"
      value={player}
      on={(v) => set({ player: v })}
      options={[
        [false, "Coach"],
        [true, "Player"],
      ]}
    />
  );
}
