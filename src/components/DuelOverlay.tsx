"use client";

import type { ReactNode } from "react";
import { ACCENT, LOSS, title, WIN } from "@/lib/format";
import { trail, type WalkGrid } from "@/lib/walk";
import type { DuelPt } from "@/lib/types";

export const OTHER_C = "#E2E8F0";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/**
 * Opening duels drawn as the shot: a line from the shooter to the player who died, with an arrow
 * at the victim. With `paths`, also the route each player took in the 10 seconds before.
 */
export function duelSvg(duels: DuelPt[], names: Record<string, string>, grid: WalkGrid | null, paths: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  const pathEls: ReactNode[] = [];
  const few = duels.length <= 40;
  duels.forEach((d, i) => {
    const [, t, , won, weapon, ours, , ouv, tuv, oa, ta] = d;
    if (!ouv || !tuv) return;
    const shooter = won ? ouv : tuv;
    const victim = won ? tuv : ouv;
    // the shot line says who won: green they won it, red they lost it
    const color = won ? WIN : LOSS;
    if (paths) {
      for (const [f, c, dash] of [
        [oa, ACCENT, undefined],
        [ta, OTHER_C, "6 5"],
      ] as const) {
        if (f.length < 6) continue;
        const pts = trail(f, -10, 0, grid, 0.4);
        if (pts)
          pathEls.push(<path key={`p${i}${c}`} d={pts} fill="none" stroke={c} strokeWidth={2.5} strokeOpacity={0.55} strokeDasharray={dash} strokeLinejoin="round" />);
      }
    }
    const who = `${clock(t)} ${won ? names[ours] ?? "" : "Opponent"} killed ${won ? "an opponent" : names[ours] ?? ""}${weapon ? ` (${title(weapon)})` : ""}`;
    out.push(
      <g key={`d${i}`} opacity={few ? 1 : 0.8}>
        <title>{who}</title>
        <line x1={shooter[0] * 1000} y1={shooter[1] * 1000} x2={victim[0] * 1000} y2={victim[1] * 1000} stroke={color} strokeWidth={few ? 3 : 2} strokeOpacity={few ? 0.9 : 0.5} markerEnd="url(#arr)" />
        {/* their player: filled where they shot from, ring where they died */}
        <circle cx={ouv[0] * 1000} cy={ouv[1] * 1000} r={few ? 8 : 6} fill={won ? ACCENT : "#0B1120"} stroke={won ? "#0B1120" : ACCENT} strokeWidth={won ? 1.5 : 3} />
        <circle cx={tuv[0] * 1000} cy={tuv[1] * 1000} r={few ? 6 : 4.5} fill={won ? "#0B1120" : OTHER_C} stroke={won ? OTHER_C : "#0B1120"} strokeWidth={won ? 2.5 : 1.5} />
      </g>,
    );
  });
  return [...pathEls, ...out];
}
