"use client";

import { plural } from "@/lib/playcall/math";
import { useOperator, useOperatorHere } from "../../OperatorContext";
import { Icon } from "../../rounds/kit";

/** Way into the signs of the Operator from the list with all the others. */
export function OperatorTells() {
  const { O } = useOperatorHere();
  return O ? <TellsLink /> : null;
}
function TellsLink() {
  const { B, show } = useOperator();
  const n = B.tells.tells.length;
  return n ? (
    <button className="more" onClick={() => show("tells")}>
      {n === 1 ? "The sign" : `${n} signs`} of their Operator
      <Icon name="right" size={0.8} />
    </button>
  ) : null;
}

/** Rounds in which a player starts with the Operator, for their page. */
export function OperatorRounds({ name }: { name: string }) {
  return useOperatorHere().O ? <RoundsLink name={name} /> : null;
}
function RoundsLink({ name }: { name: string }) {
  const { O, B, show } = useOperator();
  const n = B.op.filter((o) => o.start.some((c) => O.H.name(o, c) === name)).length;
  return n ? (
    <button className="more" onClick={() => show("positions", { player: name, spot: null })}>
      With the Operator, {plural(n, "round")}
      <Icon name="right" size={0.8} />
    </button>
  ) : null;
}
