"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MapCanvas } from "./MapCanvas";
import { useUnitScale } from "./MapFx";
import { Icon, Segmented } from "./ui";
import { useIcons } from "@/lib/icons";
import { AGENT_FOV, shapeOf } from "@/lib/abilityShapes";
import { sight, useWalkGrid, type WalkGrid } from "@/lib/walk";
import { title } from "@/lib/format";

type Team = "atk" | "def";

interface Item {
  id: number;
  kind: "agent" | "ability";
  team: Team;
  agent: string;
  /** ability name, for abilities */
  ability?: string;
  u: number;
  v: number;
  /** facing in degrees, 0 = up the map, clockwise */
  rot: number;
  vision: boolean;
}

interface Stroke {
  c: string;
  pts: [number, number][];
}

interface BoardState {
  items: Item[];
  strokes: Stroke[];
  rosters: Record<Team, string[]>;
  us: Team;
}

const US_C = "#38BDF8";
const THEM_C = "#FB7185";
const EMPTY: BoardState = { items: [], strokes: [], rosters: { atk: [], def: [] }, us: "def" };
const key = (map: string) => `scout.board.${map}`;

function load(map: string): BoardState {
  try {
    const s = localStorage.getItem(key(map));
    return s ? { ...EMPTY, ...JSON.parse(s) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

/**
 * Planning board: pick an attack and a defense roster, drag agents and their abilities onto the map,
 * turn them to see what they cover and what they can see, and draw on top.
 */
export function TacticsBoard({ map, theirComp, theirName }: { map: string; theirComp?: string[]; theirName: string }) {
  const icons = useIcons();
  const grid = useWalkGrid(map);
  const scale = useUnitScale(map);
  const [st, setSt] = useState<BoardState>(EMPTY);
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSt(load(map));
    setLoaded(map);
    // a plan drawn by Ask AI replaces the saved board for its map
    const reload = () => setSt(load(map));
    window.addEventListener("scout-board", reload);
    return () => window.removeEventListener("scout-board", reload);
  }, [map]);
  useEffect(() => {
    if (loaded === map) localStorage.setItem(key(map), JSON.stringify(st));
  }, [st, map, loaded]);

  const [team, setTeam] = useState<Team>("def");
  const [tool, setTool] = useState<"move" | "pen">("move");
  const [sel, setSel] = useState<number | null>(null);
  const [armed, setArmed] = useState<Omit<Item, "id" | "u" | "v" | "rot" | "vision"> | null>(null);
  const [penColor, setPen] = useState("#F1F5F9");
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ mode: "move" | "rotate" | "draw"; id?: number } | null>(null);
  const color = (t: Team) => (t === st.us ? US_C : THEM_C);
  const selected = st.items.find((i) => i.id === sel) ?? null;
  const all = icons.agents();
  const roster = st.rosters[team];

  const pos = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const update = (f: (s: BoardState) => BoardState) => setSt((s) => f(s));
  const place = (it: Omit<Item, "id" | "u" | "v" | "rot" | "vision">, u: number, v: number) => {
    const id = st.items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
    // face the other side's spawn by default: defenders look down, attackers look up
    update((s) => {
      // an agent dragged straight from the palette joins that side's lineup, so its abilities show up
      const r = s.rosters[it.team];
      const rosters = it.kind === "agent" && !r.includes(it.agent) ? { ...s.rosters, [it.team]: [...r, it.agent] } : s.rosters;
      return { ...s, rosters, items: [...s.items, { ...it, id, u, v, rot: it.team === "def" ? 180 : 0, vision: it.kind === "agent" ? false : true }] };
    });
    setSel(id);
  };
  const setItem = (id: number, f: (i: Item) => Item) => update((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? f(i) : i)) }));
  const dropFromLineup = (t: Team, agentKey: string) =>
    update((s) => ({ ...s, rosters: { ...s.rosters, [t]: s.rosters[t].filter((a) => a !== agentKey) } }));
  const remove = (id: number) => {
    update((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }));
    setSel(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sel === null || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "Delete" || e.key === "Backspace") remove(sel);
      if (e.key === "[" || e.key === "]") setItem(sel, (i) => ({ ...i, rot: (i.rot + (e.key === "]" ? 15 : -15) + 360) % 360 }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);

  const toggleRoster = (agentKey: string) =>
    update((s) => {
      const r = s.rosters[team];
      const next = r.includes(agentKey) ? r.filter((a) => a !== agentKey) : [...r, agentKey];
      return { ...s, rosters: { ...s.rosters, [team]: next } };
    });

  const shapes = useMemo(() => {
    const out: ReactNode[] = [];
    for (const it of st.items) out.push(<ItemShape key={`s${it.id}`} it={it} color={color(it.team)} scale={scale} grid={grid} />);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.items, st.us, scale, grid]);

  const dragPayload = (it: Omit<Item, "id" | "u" | "v" | "rot" | "vision">) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => e.dataTransfer.setData("text/plain", JSON.stringify(it)),
    onClick: () => setArmed((a) => (a && a.agent === it.agent && a.ability === it.ability && a.kind === it.kind ? null : it)),
  });

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* left: teams, agents, abilities */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Team you are placing</span>
          <div className="grid grid-cols-2 gap-1.5">
            {(["atk", "def"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTeam(t)}
                className={`flex flex-col items-start rounded-lg px-3 py-2 text-left ${team === t ? "bg-slate-200" : "bg-canvas hover:bg-slate-100"}`}
                style={{ boxShadow: team === t ? `inset 0 0 0 2px ${color(t)}` : undefined }}
              >
                <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-slate-950">
                  <Icon name={t === "atk" ? "sword" : "shield"} size={14} />
                  {t === "atk" ? "Attack" : "Defense"}
                </span>
                <span className="text-[11.5px]" style={{ color: color(t) }}>
                  {t === st.us ? "Your team" : theirName}
                </span>
              </button>
            ))}
          </div>
          <button onClick={() => update((s) => ({ ...s, us: s.us === "atk" ? "def" : "atk" }))} className="self-start text-[12px] text-slate-400 underline">
            Swap sides (you play {st.us === "atk" ? "defense" : "attack"})
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">{team === "atk" ? "Attack" : "Defense"} lineup · {roster.length}</span>
            <span className="sr-only">Click an agent to add it, or drag it straight onto the map.</span>
            {team !== st.us && theirComp && theirComp.length === 5 && (
              <button onClick={() => update((s) => ({ ...s, rosters: { ...s.rosters, [team]: theirComp.map((a) => a.toLowerCase()) } }))} className="text-[12px] font-medium text-sky-300 hover:underline">
                Use {theirName}&apos;s comp
              </button>
            )}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {all.map((a) => {
              const on = roster.includes(a.key);
              return (
                <button
                  key={a.key}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "agent", team, agent: a.key }))}
                  onClick={() => toggleRoster(a.key)}
                  title={`${a.name}: click to add to the lineup, or drag onto the map`}
                  className={`aspect-square cursor-grab overflow-hidden rounded-md ${on ? "" : "opacity-50 grayscale hover:opacity-100 hover:grayscale-0"}`} style={{ boxShadow: on ? `inset 0 0 0 2px ${color(team)}` : undefined }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.src} alt={a.name} className="h-full w-full" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Drag onto the map</span>
          {roster.length === 0 && <span className="text-[12.5px] text-slate-500">Click agents above to build the lineup, or drag one straight onto the map. Their abilities appear here.</span>}
          {roster.map((k) => {
            const a = all.find((x) => x.key === k);
            if (!a) return null;
            const agentIt = { kind: "agent" as const, team, agent: k };
            const armedAgent = armed?.kind === "agent" && armed.agent === k && armed.team === team;
            return (
              <div key={k} className="flex items-center gap-1.5 rounded-lg bg-canvas p-1.5">
                <button {...dragPayload(agentIt)} title={`Place ${a.name}`} className={`h-9 w-9 flex-none cursor-grab overflow-hidden rounded-full ${armedAgent ? "ring-2 ring-white" : ""}`} style={{ boxShadow: `0 0 0 2px ${color(team)}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.src} alt="" className="h-full w-full" />
                </button>
                <span className="w-16 truncate text-[12.5px] font-medium text-slate-800">{a.name}</span>
                <div className="flex gap-1">
                  {a.abilities.map((ab) => {
                    const it = { kind: "ability" as const, team, agent: k, ability: ab.name };
                    const on = armed?.kind === "ability" && armed.ability === ab.name && armed.team === team;
                    return (
                      <button key={ab.slot} {...dragPayload(it)} title={`${ab.name}${shapeOf(ab.name).label ? `: ${shapeOf(ab.name).label}` : ""}`} className={`flex h-8 w-8 cursor-grab items-center justify-center rounded-md ${on ? "bg-slate-300 ring-2 ring-white" : "bg-slate-100 hover:bg-slate-200"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {ab.src && <img src={ab.src} alt={ab.name} width={20} height={20} />}
                      </button>
                    );
                  })}
                </div>
                <button onClick={() => dropFromLineup(team, k)} title={`Take ${a.name} out of the lineup`} aria-label={`Take ${a.name} out of the lineup`} className="ml-auto flex h-7 w-7 flex-none items-center justify-center rounded-md text-[16px] leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-900">
                  ×
                </button>
              </div>
            );
          })}
          {armed && <span className="text-[12px] text-sky-300">Click on the map to place {armed.ability ?? title(armed.agent)}.</span>}
        </div>
      </div>

      {/* right: board */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={tool}
            onChange={(t) => { setTool(t); setArmed(null); }}
            options={[
              { value: "move", label: <span className="flex items-center gap-1.5"><Icon name="arrow" size={14} /> Move</span> },
              { value: "pen", label: <span className="flex items-center gap-1.5"><Icon name="pen" size={14} /> Draw</span> },
            ]}
          />
          {tool === "pen" &&
            ["#F1F5F9", US_C, THEM_C, "#FACC15"].map((c) => (
              <button key={c} onClick={() => setPen(c)} aria-label={`Pen color ${c}`} className="h-6 w-6 rounded-full border-2" style={{ background: c, borderColor: c === penColor ? "#F1F5F9" : "#111A2D", boxShadow: "0 0 0 1px #475569" }} />
            ))}
          <div className="ml-auto flex gap-1.5">
            <button onClick={() => update((s) => ({ ...s, strokes: s.strokes.slice(0, -1) }))} className="rounded-md bg-canvas px-2.5 py-1.5 text-[12.5px] font-medium text-slate-600 hover:text-slate-900">
              Undo drawing
            </button>
            <button onClick={() => { update((s) => ({ ...s, items: [], strokes: [] })); setSel(null); }} className="rounded-md bg-canvas px-2.5 py-1.5 text-[12.5px] font-medium text-slate-600 hover:text-slate-900">
              Clear board
            </button>
          </div>
        </div>

        <div className="relative">
          <MapCanvas map={map} callouts />
          <svg
            ref={svgRef}
            viewBox="0 0 1000 1000"
            className={`absolute inset-0 h-full w-full touch-none ${tool === "pen" || armed ? "cursor-crosshair" : ""}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              try {
                const it = JSON.parse(e.dataTransfer.getData("text/plain"));
                const [u, v] = pos(e);
                place(it, u, v);
              } catch {}
            }}
            onPointerDown={(e) => {
              const [u, v] = pos(e);
              if (armed) {
                place(armed, u, v);
                setArmed(null);
                return;
              }
              if (tool === "pen") {
                drag.current = { mode: "draw" };
                (e.target as Element).setPointerCapture(e.pointerId);
                update((s) => ({ ...s, strokes: [...s.strokes, { c: penColor, pts: [[u * 1000, v * 1000]] }] }));
                return;
              }
              setSel(null);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              const [u, v] = pos(e);
              if (d.mode === "draw")
                update((s) => {
                  const last = s.strokes[s.strokes.length - 1];
                  return { ...s, strokes: [...s.strokes.slice(0, -1), { ...last, pts: [...last.pts, [u * 1000, v * 1000]] }] };
                });
              else if (d.mode === "move" && d.id !== undefined) setItem(d.id, (i) => ({ ...i, u: Math.min(1, Math.max(0, u)), v: Math.min(1, Math.max(0, v)) }));
              else if (d.mode === "rotate" && d.id !== undefined)
                setItem(d.id, (i) => ({ ...i, rot: Math.round(((Math.atan2(u - i.u, -(v - i.v)) * 180) / Math.PI + 360) % 360) }));
            }}
            onPointerUp={() => (drag.current = null)}
          >
            <defs>
              <clipPath id="tb-circle" clipPathUnits="objectBoundingBox">
                <circle cx="0.5" cy="0.5" r="0.5" />
              </clipPath>
            </defs>
            {st.strokes.map((s, i) => (
              <polyline key={i} points={s.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={s.c} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} style={{ pointerEvents: "none" }} />
            ))}
            {shapes}
            {st.items.map((it) => {
              const isSel = it.id === sel;
              const src = it.kind === "agent" ? icons.agent(it.agent) : icons.ability(it.ability)?.src;
              const r = it.kind === "agent" ? 19 : 15;
              const x = it.u * 1000;
              const y = it.v * 1000;
              const a = (it.rot * Math.PI) / 180;
              // facing notch: a small chevron on the ring's edge, pointing the way they face
              const R = r + 3;
              const tip = R + (isSel ? 13 : 10);
              const half = 0.42;
              const pt = (ang: number, d: number) => `${x + Math.sin(ang) * d},${y - Math.cos(ang) * d}`;
              const notch = `${pt(a - half, R - 1)} ${pt(a, tip)} ${pt(a + half, R - 1)}`;
              return (
                <g key={it.id}>

                  <g
                    className={tool === "move" ? "cursor-move" : ""}
                    onPointerDown={(e) => {
                      if (tool !== "move" || armed) return;
                      e.stopPropagation();
                      (e.target as Element).setPointerCapture(e.pointerId);
                      setSel(it.id);
                      drag.current = { mode: "move", id: it.id };
                    }}
                  >
                    {it.kind === "agent" && <polygon
                      points={notch}
                      fill={isSel ? "#F8FAFC" : color(it.team)}
                      stroke="#0B1120"
                      strokeWidth={1.5}
                      strokeLinejoin="round"
                      className="cursor-grab"
                      onPointerDown={(e) => {
                        if (armed) return;
                        e.stopPropagation();
                        (e.target as Element).setPointerCapture(e.pointerId);
                        setSel(it.id);
                        drag.current = { mode: "rotate", id: it.id };
                      }}
                    >
                      <title>Drag to turn</title>
                    </polygon>}
                    <circle cx={x} cy={y} r={r + 3} fill="#0B1120" stroke={color(it.team)} strokeWidth={isSel ? 5 : 3} onDoubleClick={() => remove(it.id)} />
                    {src && <image href={src} x={x - r * (it.kind === "agent" ? 1 : 0.75)} y={y - r * (it.kind === "agent" ? 1 : 0.75)} width={r * (it.kind === "agent" ? 2 : 1.5)} height={r * (it.kind === "agent" ? 2 : 1.5)} clipPath={it.kind === "agent" ? "url(#tb-circle)" : undefined} style={{ pointerEvents: "none" }} />}
                  </g>
                  {isSel && (
                    <g
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        remove(it.id);
                      }}
                    >
                      <title>Remove</title>
                      <circle cx={x + r + 6} cy={y - r - 6} r={11} fill="#F1F5F9" stroke="#0B1120" strokeWidth={2} />
                      <path d={`M${x + r + 2} ${y - r - 10}l8 8M${x + r + 10} ${y - r - 10}l-8 8`} stroke="#0B1120" strokeWidth={2.5} strokeLinecap="round" />
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {selected ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-canvas px-3 py-2.5 text-[13px]">
            <span className="font-semibold text-slate-900">
              {selected.kind === "agent" ? title(selected.agent) : selected.ability}
              {selected.kind === "ability" && shapeOf(selected.ability).label && <span className="ml-1.5 font-normal text-slate-500">{shapeOf(selected.ability).label}</span>}
            </span>
            <label className="flex items-center gap-2 text-slate-600">
              Facing
              <input type="range" min={0} max={359} value={selected.rot} onChange={(e) => setItem(selected.id, (i) => ({ ...i, rot: +e.target.value }))} className="w-32" />
              <span className="w-9 tabular-nums">{selected.rot}°</span>
            </label>
            {selected.kind === "agent" && (
              <button onClick={() => setItem(selected.id, (i) => ({ ...i, vision: !i.vision }))} className={`rounded-md px-2.5 py-1 font-medium ${selected.vision ? "bg-sky-400 text-[#0B1120]" : "bg-slate-100 text-slate-600"}`}>
                {selected.vision ? "Hide" : "Show"} what they see
              </button>
            )}
            <button onClick={() => remove(selected.id)} className="ml-auto rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-600 hover:text-slate-900">
              Remove
            </button>
          </div>
        ) : (
          <p className="text-[12.5px] text-slate-500">
            Drag an agent or ability onto the map (or click it, then click the map). Click something on the map to move it, turn an agent by dragging the small notch on its edge, and turn anything with the Facing slider or the [ and ] keys, and remove it with the × that appears when it is selected, a double-click, or Delete. Lineups can have any number of agents. Sizes follow the game wiki. The board is saved per map in this browser.
          </p>
        )}
      </div>
    </div>
  );
}

/** What a placed item covers: smoke and molly circles, walls, strips, and line-of-sight areas cut by walls. */
function ItemShape({ it, color, scale, grid }: { it: Item; color: string; scale: number; grid: WalkGrid | null }) {
  const x = it.u * 1000;
  const y = it.v * 1000;
  const a = (it.rot * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const poly = (pts: [number, number][]) => pts.map(([u, v]) => `${u * 1000},${v * 1000}`).join(" ");
  if (it.kind === "agent") {
    if (!it.vision || !grid) return null;
    const pts = sight(grid, it.u, it.v, it.rot, AGENT_FOV, 6000 * scale);
    return <polygon points={poly(pts)} fill={color} fillOpacity={0.14} stroke={color} strokeOpacity={0.5} strokeWidth={1.5} style={{ pointerEvents: "none" }} />;
  }
  const s = shapeOf(it.ability);
  const len = s.size * scale * 1000;
  const style = { pointerEvents: "none" as const };
  switch (s.kind) {
    case "circle":
      return <circle cx={x} cy={y} r={len} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={2} style={style} />;
    case "wall":
      return <line x1={x} y1={y} x2={x + dx * len} y2={y + dy * len} stroke={color} strokeOpacity={0.75} strokeWidth={Math.max(6, (s.width ?? 120) * scale * 1000)} strokeLinecap="round" style={style} />;
    case "line": {
      const w = ((s.width ?? 300) * scale * 1000) / 2;
      const px = -dy * w;
      const py = dx * w;
      const pts = `${x + px},${y + py} ${x + dx * len + px},${y + dy * len + py} ${x + dx * len - px},${y + dy * len - py} ${x - px},${y - py}`;
      return <polygon points={pts} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={2} strokeDasharray="8 5" style={style} />;
    }
    case "cone":
    case "sight": {
      if (!grid || !s.size) return null;
      const pts = sight(grid, it.u, it.v, it.rot, s.kind === "sight" ? 360 : s.fov ?? 90, s.size * scale);
      return <polygon points={poly(pts)} fill={color} fillOpacity={0.16} stroke={color} strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray={s.kind === "sight" ? "6 4" : undefined} style={style} />;
    }
    default:
      return null;
  }
}
