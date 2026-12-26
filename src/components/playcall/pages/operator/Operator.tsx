"use client";

import { createPortal } from "react-dom";
import { plural } from "@/lib/playcall/math";
import { cx } from "../../kit";
import { useBriefing, useOperator, useOpFrame, VIEWS } from "../../OperatorContext";
import { useFrame, usePlaycall } from "../../PlaycallContext";
import { Safe } from "../../Stage";
import { LibraryView } from "./Library";
import { OverviewView } from "./Overview";
import { Quiet } from "./parts";
import { PositionsView } from "./Positions";
import { RotationsView } from "./Rotations";
import { OperatorBrief } from "./Briefing";
import { CounterplayView } from "./Counterplay";
import { EconomyView } from "./Economy";
import { TellsView } from "./Tells";
import { UtilityView } from "./Utility";

/** Everything about their Operator: eight views on one set of rounds. */
export function Operator() {
  const { O, error } = useOpFrame();
  const { presenting, present } = useFrame();
  if (error)
    return (
      <div className="message">
        {error === "missing" ? "There is no Operator data for this team yet. Run this once, then load the page again." : "The Operator data could not be loaded."}
        <code>{error === "missing" ? "npm run operator" : error}</code>
      </div>
    );
  if (!O) return <div className="message">Following every Operator round by round</div>;
  return (
    <>
      <Views />
      {presenting && createPortal(<OperatorBrief close={() => present(false)} />, document.body)}
    </>
  );
}

function Views() {
  const { M, side, present } = usePlaycall();
  const brief = useBriefing();
  const { view, show, B, O } = useOperator();
  const known = B.all.length - B.unknown;
  return (
    <div className="op-page">
      <div className="op-tabs" role="tablist" aria-label="Operator views">
        {VIEWS.map((v) => (
          <button key={v.key} role="tab" aria-selected={view === v.key} className={cx(view === v.key && "on")} onClick={() => show(v.key)}>
            {v.label}
          </button>
        ))}
        {known > 0 && (
          <button className="op-tabs-brief" onClick={() => present(true)} data-tip={`Player brief|${brief.suggested ? "The best findings are suggested until you pick your own" : `${brief.list.length} picked${brief.gone ? `, ${brief.gone} more that these rounds no longer show` : ""}`}`}>
            Player brief <b>{brief.list.length}</b>
          </button>
        )}
      </div>
      {!O.data.games.length || !known ? (
        <Quiet title="No inventories for these rounds">
          The feed has {plural(B.all.length, "round")} here, but none says who carried what. That is not the same as no Operator. {O.data.missing ? "Run npm run operator, then load the page again." : ""}
        </Quiet>
      ) : !B.op.length && view !== "economy" && view !== "rounds" ? (
        <Quiet title={`${M.them.name} had no Operator in these ${plural(B.all.length, side === "def" ? "defense round" : "attack round")}`}>
          {B.unknown ? `${plural(B.unknown, "round")} without inventories could hide one. ` : ""}Pick the other side at the top, or clear the filters at the bottom.
        </Quiet>
      ) : (
        <Safe key={view}>
          {view === "overview" && <OverviewView />}
          {view === "positions" && <PositionsView />}
          {view === "utility" && <UtilityView />}
          {view === "tells" && <TellsView />}
          {view === "rotations" && <RotationsView />}
          {view === "economy" && <EconomyView />}
          {view === "counterplay" && <CounterplayView />}
          {view === "rounds" && <LibraryView />}
        </Safe>
      )}
    </div>
  );
}
