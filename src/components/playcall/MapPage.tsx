"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useMatch } from "../MatchContext";
import { title } from "@/lib/format";
import { useFrame } from "./PlaycallContext";
import { Safe } from "./Stage";

/** Waits for the rounds of the picked matchup, then draws the page on them. */
export function MapPage({ children }: { children: ReactNode }) {
  const { engine, error, map, side } = useFrame();
  const { error: matchError, usId, themId } = useMatch();
  const path = usePathname();
  if (error || matchError)
    return (
      <div className="message">
        {(error ?? matchError) === "missing"
          ? "There are no built rounds for this matchup yet. Run the pipeline, then load the page again."
          : "The rounds could not be loaded."}
        <code>{(error ?? matchError) === "missing" ? "npm run pipeline" : (error ?? matchError)}</code>
      </div>
    );
  if (!engine) return <div className="message">{map ? `Reading every round on ${title(map)}` : "Loading the teams"}</div>;
  if (!engine.M.them.r.length)
    return (
      <div className="message">
        No rounds of {engine.M.them.name} on {title(map ?? "")}. Pick another map at the top.
      </div>
    );
  return <Safe key={`${path}|${usId}|${themId}|${map}|${side}`}>{children}</Safe>;
}
