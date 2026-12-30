"use client";

import { MotionConfig } from "motion/react";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { Team } from "@/lib/operator/tree/types";
import { useIcons } from "@/lib/icons";
import { useMatch } from "../../../../MatchContext";
import { useFrame } from "../../../PlaycallContext";
import { FOOTER, HEADER, useFrameScale } from "../../../Stage";
import { useStored } from "../../../useStored";
import { supply } from "./assets";
import { Controls, Crumbs, Legend, Tip, useKeys, usePlayback, Zoom } from "./Chrome";
import { NO_NOTES, NotesContext } from "./notes";
import { Panel } from "./Panel";
import { Stage } from "./Stage";
import { get, go, open, useOpenTeam, useStore } from "./store";
import { useTeam } from "./useTeam";

/** The Operator of a team as one network: team, map, side, position, round. Every round plays where it happened. */
export default function OperatorTree() {
  const { themId, usId } = useMatch();
  const { map } = useFrame();
  const { team, error, done, of } = useTeam(themId, usId, map);
  const icons = useIcons();
  const { ready } = icons;
  const there = useOpenTeam();
  // the rounds can be here before the app knows which map is picked
  const picked = !!map;
  useEffect(() => {
    if (!team || !picked) return;
    supply(team, icons);
    open(team, map);
    // a new team opens on the map that is picked, after that the two follow each other below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team, ready, picked]);
  if (error)
    return (
      <Say>
        {error === "missing" ? "There is no Operator data for this team yet. Run this once, then load the page again." : "The Operator rounds could not be loaded."}
        <code>{error === "missing" ? "npm run operator" : error}</code>
      </Say>
    );
  if (team && !team.maps.length) return <Say>No match of {team.name} has a round with an Operator.</Say>;
  if (!team || there !== team.id) return <Say>{of ? `Following every Operator, map ${Math.min(of, done + 1)} of ${of}` : "Following every Operator round by round"}</Say>;
  return <Open team={team} us={usId} />;
}

const Say = ({ children }: { children: ReactNode }) => (
  <div className="pc">
    <div className="message">{children}</div>
  </div>
);

function Open({ team, us }: { team: Team; us: string }) {
  const notes = useStored(`scout.operator.map.${us}.${team.id}`, NO_NOTES);
  const { s, w, h, zoom } = useFrameScale();
  const ui = Math.max(1, s);
  // zoomed in, the picture is drawn for the room it has without zoom, so that the zoom makes it larger
  const full = { w: zoom > 1 ? w * zoom - (w * zoom > 1180 ? 388 : 348) * ui : 0, h: zoom > 1 ? h * zoom - (HEADER + FOOTER) * s : 0 };
  usePlayback();
  useKeys();
  useSameMap();
  return (
    <NotesContext value={notes}>
      <MotionConfig reducedMotion="user">
        <div className="optree" style={{ "--ui": ui } as CSSProperties}>
          <div className={full.w ? "canvas over" : "canvas"}>
            <Stage ui={ui} fullW={full.w} fullH={full.h} />
            <Crumbs />
            <Controls />
            <Legend />
            <Zoom />
            <Tip />
          </div>
          <Panel />
        </div>
      </MotionConfig>
    </NotesContext>
  );
}

/** The map picked at the top and the map that is open here are the same one, whichever of the two is changed. */
function useSameMap() {
  const { setFilters } = useMatch();
  const { map } = useFrame();
  const here = useStore((s) => s.byId.get(s.focus)!.part?.map ?? null);
  useEffect(() => {
    const s = get();
    const at = s.byId.get(s.focus)!.part?.map;
    if (map && at && at !== map) go(s.byId.has(`t/${map}`) ? `t/${map}` : "t");
  }, [map]);
  useEffect(() => {
    // read again: the effect above may just have moved
    const s = get();
    const at = s.byId.get(s.focus)!.part?.map;
    if (at && at !== map) setFilters({ map: at });
  }, [here, map, setFilters]);
}
