"use client";

import { Seg } from "../../kit";
import { useOperator } from "../../OperatorContext";
import { Compare } from "./Compare";
import { FivePart } from "./Five";
import { SetupsPart } from "./Setups";

/** How the team plays around its Operator: what it throws, the set-ups it repeats, and where the other four stand. */
export function UtilityView() {
  const { pick, set } = useOperator();
  const parts = (
      <Seg
        label="Part"
        value={pick.part}
        on={(part) => set({ part })}
        options={[
          ["compare", "Utility"],
          ["setups", "Set-ups"],
          ["five", "The other four"],
        ]}
      />
  );
  return (
    <div className="op-utility">
      {pick.part !== "compare" && <div className="op-top">{parts}</div>}
      {pick.part === "compare" && <Compare parts={parts} />}
      {pick.part === "setups" && <SetupsPart />}
      {pick.part === "five" && <FivePart />}
    </div>
  );
}
