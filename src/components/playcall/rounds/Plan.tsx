"use client";

import Link from "next/link";
import type { CuePart } from "@/lib/playcall/cues";
import { usePlaycall } from "../PlaycallContext";
import { Icon } from "./kit";

/** What a sign becomes in the plan: one we already count, or one of our own. */
export type Planned = { id: string } | { name: string; cue: CuePart[]; z: string; n: number };

/** Puts what the page shows into the plan, with what we say when it happens. A second click takes it out again. */
export function AddToPlan({ x }: { x: Planned }) {
  const { M, R, reads, plan, toggle, addOwn, calls } = usePlaycall();
  if ("id" in x && plan.includes(x.id))
    return (
      <span className="in-plan">
        <button className="more" aria-pressed onClick={() => toggle(x.id)} data-tip="Take it out of the plan">
          <Icon name="check" size={0.9} />
          In the plan
        </button>
        <Link href="/call-sheet" data-tip="Change it in the call sheet">
          We say “{calls(x.id).say}”
        </Link>
      </span>
    );
  return (
    <button
      className="more"
      onClick={() =>
        "id" in x
          ? toggle(x.id)
          : addOwn({
              id: `own${reads.filter((r) => r.own).length + 1}-${x.n}`,
              name: x.name,
              cue: x.cue,
              z: x.z,
              say: `Lean ${x.z}.`,
              act: "Our own sign, added by staff",
              to: R.flex ?? M.us.lineup[0] ?? null,
            })
      }
    >
      <Icon name="plus" size={0.9} />
      Add to the plan
    </button>
  );
}
