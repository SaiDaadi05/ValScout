"use client";

import { useMemo } from "react";
import { Board } from "@/components/board2d/Board";
import { useMatch } from "@/components/MatchContext";
import { useFrame } from "@/components/playcall/PlaycallContext";
import { boardMap } from "@/lib/plan/maps";
import type { Slot } from "@/lib/plan/types";
import { shortTeam } from "@/lib/playcall/names";

/** The tactics board. It works without match data too: every map and agent is there, only scouting is not. */
export default function BoardPage() {
  const { us, them, filters } = useMatch();
  const { map, side, engine } = useFrame();
  const at = boardMap(filters.map, map);
  const fives = useMemo(() => {
    const M = engine?.M;
    const slots = (T: NonNullable<typeof M>["them"]): Slot[] => T.lineup.map((name) => ({ name, agent: M!.agentNow(T, name) })).filter((s, i, all) => s.agent && all.findIndex((x) => x.agent === s.agent) === i);
    const here = !!M && map === at;
    return {
      us: here ? slots(M.us) : [],
      them: here ? slots(M.them) : [],
      usName: us ? shortTeam(us.team.name) : undefined,
      against: them ? { id: them.team.id, name: shortTeam(them.team.name) } : undefined,
      side: side === "att" ? ("def" as const) : ("atk" as const),
    };
  }, [engine, map, at, us, them, side]);
  return <Board map={at} fives={fives} />;
}
