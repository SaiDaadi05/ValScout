"use client";

import { useRouter } from "next/navigation";
import { MapCanvas } from "./MapCanvas";
import { useMatch } from "./MatchContext";
import { useIcons } from "@/lib/icons";
import { title } from "@/lib/format";
import { incomingKey } from "@/lib/plan/persist";
import type { Drawing } from "@/lib/coach/protocol";

const US_C = "#38BDF8";
const THEM_C = "#FB7185";
export const BOARD_EVENT = "scout-board";

/** The drawing as a flat board, which the tactics board turns into a plan. */
function toBoard(d: Drawing) {
  const planSide = d.side === "attack" ? "atk" : "def";
  const other = planSide === "atk" ? "def" : "atk";
  const usSide = d.for === "us" ? planSide : other;
  const sideOf = (t: "us" | "them") => (t === "us" ? usSide : usSide === "atk" ? "def" : "atk");
  let id = 0;
  const items = [
    ...d.agents.map((a) => ({ id: ++id, kind: "agent", team: sideOf(a.team), agent: a.agent, u: a.u, v: a.v, rot: sideOf(a.team) === "def" ? 180 : 0, vision: false })),
    ...d.utility.map((a) => ({ id: ++id, kind: "ability", team: sideOf(a.team), agent: a.agent, ability: a.ability, u: a.u, v: a.v, rot: sideOf(a.team) === "def" ? 180 : 0, vision: true })),
  ];
  const roster = (t: "us" | "them") => [...new Set(d.agents.filter((a) => a.team === t).map((a) => a.agent))].slice(0, 5);
  const rosters = { atk: [] as string[], def: [] as string[] };
  rosters[sideOf("us")] = roster("us");
  rosters[sideOf("them")] = roster("them");
  const strokes = d.paths.map((p) => ({ c: p.team === "us" ? US_C : THEM_C, pts: p.pts.map(([u, v]) => [u * 1000, v * 1000]) }));
  return { items, strokes, rosters, us: usSide };
}

export function CoachDrawing({ d }: { d: Drawing }) {
  const icons = useIcons();
  const router = useRouter();
  const { setFilters } = useMatch();
  const color = (t: "us" | "them") => (t === "us" ? US_C : THEM_C);

  const openOnBoard = () => {
    // the board opens it as a plan of its own, next to the ones already there
    localStorage.setItem(incomingKey(d.map), JSON.stringify({ board: toBoard(d), name: d.title }));
    window.dispatchEvent(new Event(BOARD_EVENT));
    setFilters({ map: d.map });
    router.push("/coach");
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-canvas p-2">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <span className="text-[0.7812rem] font-semibold text-slate-900">{d.title}</span>
        <span className="flex-none text-[0.6875rem] text-slate-400">
          {title(d.map)} · {d.side === "attack" ? "Attack" : "Defense"}
        </span>
      </div>
      <MapCanvas map={d.map} showSites>
        <defs>
          <clipPath id="coach-clip" clipPathUnits="objectBoundingBox">
            <circle cx="0.5" cy="0.5" r="0.5" />
          </clipPath>
          <marker id="coach-arr-us" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill={US_C} />
          </marker>
          <marker id="coach-arr-them" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill={THEM_C} />
          </marker>
        </defs>
        {d.paths.map((p, i) => (
          <polyline
            key={`p${i}`}
            points={p.pts.map(([u, v]) => `${u * 1000},${v * 1000}`).join(" ")}
            fill="none"
            stroke={color(p.team)}
            strokeWidth={6}
            strokeDasharray="14 9"
            strokeLinecap="round"
            strokeLinejoin="round"
            markerEnd={`url(#coach-arr-${p.team})`}
            opacity={0.9}
          />
        ))}
        {d.utility.map((a, i) => {
          const src = icons.ability(a.ability)?.src;
          return (
            <g key={`u${i}`}>
              <circle cx={a.u * 1000} cy={a.v * 1000} r={17} fill="#0B1120" stroke={color(a.team)} strokeWidth={3} strokeDasharray="4 3" />
              {src && <image href={src} x={a.u * 1000 - 11} y={a.v * 1000 - 11} width={22} height={22} />}
              <title>{`${title(a.agent)} ${a.ability} at ${a.at}`}</title>
            </g>
          );
        })}
        {d.agents.map((a, i) => {
          const src = icons.agent(a.agent);
          return (
            <g key={`a${i}`}>
              <circle cx={a.u * 1000} cy={a.v * 1000} r={24} fill="#0B1120" stroke={color(a.team)} strokeWidth={5} />
              {src ? (
                <image href={src} x={a.u * 1000 - 20} y={a.v * 1000 - 20} width={40} height={40} clipPath="url(#coach-clip)" />
              ) : (
                <text x={a.u * 1000} y={a.v * 1000 + 12} textAnchor="middle" fontSize="35" fontWeight="700" fill="#F1F5F9">
                  {a.agent.slice(0, 2).toUpperCase()}
                </text>
              )}
              <title>{`${title(a.agent)} at ${a.at}${a.note ? `: ${a.note}` : ""}`}</title>
            </g>
          );
        })}
      </MapCanvas>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[0.6875rem] text-slate-400">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: US_C }} /> Us
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: THEM_C }} /> Them
        </span>
        <button onClick={openOnBoard} className="ml-auto rounded-md px-2 py-1 text-[0.75rem] font-medium text-sky-300 hover:bg-slate-100">
          Edit on tactics board
        </button>
      </div>
      {d.notes.length > 0 && (
        <ol className="flex list-decimal flex-col gap-0.5 pl-6 pr-1 text-[0.7812rem] leading-snug text-slate-700">
          {d.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
