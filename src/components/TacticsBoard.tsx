"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { MapCanvas, MapFrame } from "./MapCanvas";
import { AbilityFootprint, zoneLabel } from "./AbilityFootprint";
import { ScaleCheck, ScaleBar, type Measure } from "./ScaleCheck";
import { Icon, Segmented } from "./ui";
import { useIcons } from "@/lib/icons";
import { abilitySpec, figures, geometryTier, mainZone, tierOf, wikiUrl, type AbilitySpec } from "@/lib/abilityData";
import { resolveCast, type Placement } from "@/lib/abilityGeometry";
import { MAP_BOX, UU_PER_METER, clampPan, dragTurn, fitZoom, screenToMap, turnTo, viewportCss, zoomAt, type MapTransform, type Vec2, type Viewport } from "@/lib/mapTransform";
import { useMapTransform } from "@/lib/useMapTransform";
import { useMapMeta } from "@/lib/useData";
import type { BoardTool } from "./board/Board3D";
import { wheelReader, wheelZoom } from "@/lib/wheel";
import { floorOutline, sight, useWalkGrid, withDoorsShut, type WalkGrid } from "@/lib/walk";
import { title } from "@/lib/format";
import { AGENT_FOV, EMPTY, THEM_C, US_C, boardKey as key, loadBoard as load, withLineup, type Armed, type BoardState, type Item, type Team } from "@/lib/board";

function abilityTitle(name: string) {
  const s = abilitySpec(name);
  const z = s && mainZone(s);
  return s ? `${name}: ${z ? `${z.label} (${zoneLabel(z)})` : s.category}${s.cast.range ? `, range ${s.cast.range.v} m` : ""}` : `${name}: no data`;
}

/** Whether there is floor at a map point or within `pad` grid cells of it: the grid is coarse and thin floors sit next to wall lines. */
function isFloor(g: WalkGrid | null, u: number, v: number, pad = 1) {
  if (!g) return true;
  const x = Math.floor(u * g.n);
  const y = Math.floor(v * g.n);
  for (let gy = Math.max(0, y - pad); gy <= Math.min(g.n - 1, y + pad); gy++) for (let gx = Math.max(0, x - pad); gx <= Math.min(g.n - 1, x + pad); gx++) if (g.ok[gy * g.n + gx]) return true;
  return false;
}

/** Why a placement is not possible in game, as far as the flat map can tell. */
function placementIssues(spec: AbilitySpec, place: Placement, caster: Item | null, tf: MapTransform, grid: WalkGrid | null): string[] {
  const out: string[] = [];
  if (caster && spec.cast.range) {
    const d = Math.hypot(place.x - caster.x, place.y - caster.y) / UU_PER_METER;
    if (d > spec.cast.range.v + 1e-6) out.push(`${d.toFixed(1)} m from ${title(caster.agent)}, beyond its ${spec.cast.range.v} m range`);
  }
  if (spec.cast.leash && caster) {
    const d = Math.hypot(place.x - caster.x, place.y - caster.y) / UU_PER_METER;
    if (d > spec.cast.leash.v) out.push(`Switches off: ${title(caster.agent)} is ${d.toFixed(1)} m away (limit ${spec.cast.leash.v} m)`);
  }
  if (spec.cast.surface === "horizontal") {
    const [u, v] = tf.worldToMap([place.x, place.y]);
    if (!isFloor(grid, u, v)) out.push("Needs floor to land on; the minimap shows a wall or nothing here");
  }
  return out;
}

/**
 * Planning board: pick an attack and a defense roster, drag agents and their abilities onto the map,
 * turn them to see what they cover and what they can see, and draw on top. Every ability is drawn at
 * its in-game size from the ability table (src/lib/abilityData.ts) through the map's own transform.
 */
/** The 3D view and three.js load only when someone opens it, never for the 2D board or other pages. */
/** The view survives a map switch (the board remounts per map) but a page load always starts in 2D. */
let lastView: "2d" | "3d" = "2d";

const Board3D = dynamic(() => import("./board/Board3D"), {
  ssr: false,
  loading: () => <div className="flex h-full w-full items-center justify-center bg-[#0B1120] text-[0.8125rem] text-slate-400">Loading the 3D view…</div>,
});

export function TacticsBoard({ map, theirComp, theirName }: { map: string; theirComp?: string[]; theirName: string }) {
  const icons = useIcons();
  const walk = useWalkGrid(map);
  const grid = useMemo(() => (walk ? withDoorsShut(map, walk) : null), [map, walk]);
  const tf = useMapTransform(map);
  const { data: meta } = useMapMeta(map);
  const [view, setViewState] = useState<"2d" | "3d">(lastView);
  const setView = useCallback((v: "2d" | "3d") => {
    lastView = v;
    setViewState(v);
  }, []);
  const [no3d, setNo3d] = useState<string | null>(null);
  const [st, setSt] = useState<BoardState>(EMPTY);
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (!tf) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSt(load(map, tf));
    setLoaded(map);
    // a plan drawn by Ask AI replaces the saved board for its map
    const reload = () => setSt(load(map, tf));
    window.addEventListener("scout-board", reload);
    return () => window.removeEventListener("scout-board", reload);
  }, [map, tf]);
  useEffect(() => {
    if (loaded === map) localStorage.setItem(key(map), JSON.stringify(st));
  }, [st, map, loaded]);

  const [team, setTeam] = useState<Team>("def");
  const [tool, setTool] = useState<BoardTool>("move");
  const [sel, setSel] = useState<number | null>(null);
  const [armed, setArmed] = useState<Armed | null>(null);
  const [hover, setHover] = useState<Vec2 | null>(null);
  /** Space held over the board: the left button turns the map and moves things, whatever tool is picked */
  const [hold, setHold] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const actTool: BoardTool = hold ? "move" : tool;
  const actArmed = hold ? null : armed;
  const [penColor, setPen] = useState("#F1F5F9");
  const [debug, setDebug] = useState(false);
  const [gridM, setGridM] = useState(10);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [vp, setVp] = useState<Viewport>({ sizePx: 600, zoom: 1, panX: 0, panY: 0, rotationDeg: 0 });
  const mapTurn = vp.rotationDeg ?? 0;
  const outline = useMemo(() => (grid ? floorOutline(grid) : undefined), [grid]);
  const minZoom = fitZoom(mapTurn, outline);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "rotate" | "draw" | "pan" | "turn" | "measure"; id?: number; sx?: number; sy?: number; px?: number; py?: number; last?: Vec2; moved?: boolean } | null>(null);
  const color = (t: Team) => (t === st.us ? US_C : THEM_C);
  const selected = st.items.find((i) => i.id === sel) ?? null;
  const all = icons.agents();
  const roster = st.rosters[team];

  useEffect(() => {
    // debug overlay is off unless asked for: ?debug=scale
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (new URLSearchParams(window.location.search).get("debug") === "scale") setDebug(true);
  }, []);

  // the frame's on-screen size, so zoom and pan stay in CSS pixels whatever the window does
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const size = e.contentRect.width;
      setVp((v) => (size && size !== v.sizePx ? clampPan({ ...v, sizePx: size, panX: (v.panX * size) / v.sizePx, panY: (v.panY * size) / v.sizePx }) : v));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);
  const zoomed = useCallback(
    (v: Viewport, f: number, at: Vec2): Viewport => {
      const fit = fitZoom(v.rotationDeg ?? 0, outline);
      const next = zoomAt(v, f, at, fit);
      // all the way out: the whole map, centred
      const pan = (v.sizePx * (1 - fit)) / 2;
      return next.zoom <= fit + 1e-6 ? { ...next, panX: pan, panY: pan } : next;
    },
    [outline],
  );
  const zoomBy = (f: number) => setVp((v) => zoomed(v, f, [v.sizePx / 2, v.sizePx / 2]));
  const resetView = () => setVp((v) => ({ ...v, zoom: 1, panX: 0, panY: 0, rotationDeg: 0 }));
  // the wheel or a pinch zooms about the cursor and a two-finger swipe slides, as in 3D; when there is
  // nothing left to zoom out or slide, the page scrolls as usual
  const vpNow = useRef(vp);
  useEffect(() => {
    vpNow.current = vp;
  }, [vp]);
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const read = wheelReader();
    let used = -Infinity;
    const onWheel = (e: WheelEvent) => {
      const v = vpNow.current;
      const r = el.getBoundingClientRect();
      const slide = read(e) === "slide";
      const next = slide ? clampPan({ ...v, panX: v.panX - e.deltaX, panY: v.panY - e.deltaY }) : zoomed(v, wheelZoom(e), [e.clientX - r.left, e.clientY - r.top]);
      const moved = Math.abs(next.zoom - v.zoom) > 1e-6 || Math.hypot(next.panX - v.panX, next.panY - v.panY) > 0.01;
      if (moved) used = e.timeStamp;
      // a sideways swipe or a pinch must never leave or zoom the page
      else if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) <= Math.abs(e.deltaY) && e.timeStamp - used > 400) return;
      e.preventDefault();
      if (!moved) return;
      vpNow.current = next;
      setVp(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [view, zoomed]);

  /** Pointer position in CSS pixels inside the frame. */
  const framePos = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = frameRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  /** Pointer position in map units (0..1), through the zoomed and turned frame. */
  const pos = (e: { clientX: number; clientY: number }): Vec2 => screenToMap(vp, framePos(e));
  /** Off the map: nothing to draw or place there, so a drag turns the map. */
  const offMap = ([u, v]: Vec2) => !!grid && !isFloor(grid, u, v, Math.round((4 / (tf?.mapSideMeters() ?? 140)) * grid.n));
  const toWorld = (uv: Vec2): Vec2 => tf!.mapToWorld(uv);
  const headingYaw = (heading: number) => (tf ? tf.mapHeadingToYaw(heading) : 0);
  const defaultYaw = (t: Team) => headingYaw(t === "def" ? 180 : 0);
  const update = (f: (s: BoardState) => BoardState) => setSt((s) => f(s));
  const casterFor = (it: { team: Team; agent: string }, items = st.items) => items.find((i) => i.kind === "agent" && i.team === it.team && i.agent === it.agent) ?? null;

  /** Where an armed or dropped ability actually lands: cast from its agent if one is on the board. */
  const castFrom = (it: Armed, at: Vec2) => {
    const spec = it.kind === "ability" ? abilitySpec(it.ability) : null;
    const caster = casterFor(it);
    if (!spec) return { place: { x: at[0], y: at[1], yaw: defaultYaw(it.team) }, distanceM: null, outOfRange: false, travelSeconds: null };
    return resolveCast(spec, caster ? { x: caster.x, y: caster.y, yaw: caster.yaw } : null, at, defaultYaw(it.team));
  };

  const place = (it: Armed, at: Vec2, lift?: number, yaw?: number) => {
    if (!tf) return;
    const id = st.items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
    const { place: p } = castFrom(it, at);
    update((s) => {
      // an agent dragged straight from the palette joins that side's lineup, so its abilities show up
      const r = s.rosters[it.team];
      const rosters = it.kind === "agent" && !r.includes(it.agent) ? { ...s.rosters, [it.team]: [...r, it.agent] } : s.rosters;
      const item: Item = { ...it, id, x: p.x, y: p.y, yaw: it.kind === "agent" ? defaultYaw(it.team) : (yaw ?? p.yaw), vision: it.kind === "agent" ? false : true };
      // standing on a box (3D only); an ability cast from its agent lands on the floor
      if (lift && (it.kind === "agent" || (p.x === at[0] && p.y === at[1]))) item.lift = lift;
      return { ...s, rosters, items: [...s.items, item] };
    });
    setSel(id);
  };
  const setItem = (id: number, f: (i: Item) => Item) => update((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? f(i) : i)) }));
  /** Changes a lineup; whoever is left out also leaves the board, the selection and the cursor. */
  const setLineup = (t: Team, agents: string[]) => {
    update((s) => withLineup(s, t, agents));
    if (selected?.team === t && !agents.includes(selected.agent)) setSel(null);
    if (armed?.team === t && !agents.includes(armed.agent)) setArmed(null);
  };
  const dropFromLineup = (t: Team, agentKey: string) => setLineup(t, st.rosters[t].filter((a) => a !== agentKey));
  const remove = (id: number) => {
    update((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }));
    setSel(null);
  };
  const turn = (i: Item, deltaHeading: number): Item => (tf ? { ...i, yaw: tf.mapHeadingToYaw(tf.yawToMapHeading(i.yaw) + deltaHeading) } : i);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sel === null || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "Delete" || e.key === "Backspace") remove(sel);
      if (e.key === "[" || e.key === "]") setItem(sel, (i) => turn(i, e.key === "]" ? 15 : -15));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, tf]);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || (t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range"));
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space" && boardRef.current?.matches(":hover")) {
        e.preventDefault(); // no page scroll, no press of the last clicked button
        setHold(true);
      } else if (e.key.toLowerCase() === "r" && view === "2d") resetView();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      if (boardRef.current?.matches(":hover") && !typing(e)) e.preventDefault();
      setHold(false);
    };
    const off = () => setHold(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", off);
    };
  }, [view]);

  const toggleRoster = (agentKey: string) => (roster.includes(agentKey) ? dropFromLineup(team, agentKey) : update((s) => ({ ...s, rosters: { ...s.rosters, [team]: [...s.rosters[team], agentKey] } })));

  const shapes = useMemo(() => {
    const out: ReactNode[] = [];
    if (!tf) return out;
    for (const it of st.items) {
      if (it.kind === "agent") {
        if (!it.vision || !grid) continue;
        const [u, v] = tf.worldToMap([it.x, it.y]);
        // agents see until a wall or the map edge: there is no range limit on sight
        const pts = sight(grid, u, v, tf.yawToMapHeading(it.yaw), AGENT_FOV, null);
        out.push(<polygon key={`s${it.id}`} points={pts.map(([a, b]) => `${a * MAP_BOX},${b * MAP_BOX}`).join(" ")} fill={color(it.team)} fillOpacity={0.14} stroke={color(it.team)} strokeOpacity={0.5} strokeWidth={1.5} style={{ pointerEvents: "none" }} />);
        continue;
      }
      const spec = abilitySpec(it.ability);
      if (!spec) continue;
      const bad = placementIssues(spec, it, casterFor(it), tf, grid).length > 0;
      out.push(<AbilityFootprint key={`s${it.id}`} spec={spec} place={it} tf={tf} grid={grid} color={color(it.team)} variant={bad ? "invalid" : "placed"} labels={debug} textScale={1 / vp.zoom} />);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.items, st.us, tf, grid, debug, vp.zoom]);

  // cast range from the caster, the projectile's line and the preview of where it will land
  const guides = useMemo(() => {
    const out: ReactNode[] = [];
    if (!tf) return out;
    const ring = (c: Item, rM: number, label: string, col: string, dash: string, k: string) => {
      const [lx, ly] = tf.worldToBox([c.x, c.y + rM * UU_PER_METER]);
      out.push(
        <g key={k} style={{ pointerEvents: "none" }}>
          <g transform={tf.svgMatrix()}>
            <circle cx={c.x} cy={c.y} r={rM * UU_PER_METER} fill="none" stroke={col} strokeOpacity={0.8} strokeWidth={1.5} strokeDasharray={dash} style={{ vectorEffect: "non-scaling-stroke" }} />
          </g>
          <text x={lx} y={ly} textAnchor="middle" fontSize={13 / vp.zoom} fontWeight={700} fill={col} stroke="#0B1120" strokeWidth={4 / vp.zoom} paintOrder="stroke">
            {label}
          </text>
        </g>,
      );
    };
    const show = (spec: AbilitySpec, it: Armed, p: Placement | null, k: string) => {
      const caster = casterFor(it);
      if (caster && spec.cast.range) ring(caster, spec.cast.range.v, `${spec.name} range ${spec.cast.range.v} m`, "#FACC15", "7 6", `${k}r`);
      if (caster && spec.cast.fixed) ring(caster, spec.cast.fixed.v, `${spec.name} lands ${spec.cast.fixed.v} m ahead`, "#FACC15", "2 5", `${k}f`);
      if (p && spec.cast.leash) ring({ ...(it as Item), x: p.x, y: p.y }, spec.cast.leash.v, `works while ${title(it.agent)} is within ${spec.cast.leash.v} m`, "#A78BFA", "3 6", `${k}l`);
      if (caster && p && spec.cast.mode !== "self" && spec.cast.mode !== "fixed-forward") {
        const a = tf.worldToBox([caster.x, caster.y]);
        const b = tf.worldToBox([p.x, p.y]);
        const d = Math.hypot(p.x - caster.x, p.y - caster.y) / UU_PER_METER;
        const tt = spec.cast.speed ? ` · ${(d / spec.cast.speed.v).toFixed(2)} s travel` : "";
        out.push(
          <g key={`${k}line`} style={{ pointerEvents: "none" }}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#FACC15" strokeOpacity={0.7} strokeWidth={1.5 / vp.zoom} strokeDasharray="4 4" />
            <text x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 6 / vp.zoom} textAnchor="middle" fontSize={12 / vp.zoom} fontWeight={700} fill="#FDE68A" stroke="#0B1120" strokeWidth={4 / vp.zoom} paintOrder="stroke">
              {d.toFixed(1)} m{tt}
            </text>
          </g>,
        );
      }
    };
    if (selected?.kind === "ability") {
      const spec = abilitySpec(selected.ability);
      if (spec) show(spec, selected, selected, "sel");
    }
    if (armed?.kind === "ability" && hover && !hold) {
      const spec = abilitySpec(armed.ability);
      if (spec) {
        const res = castFrom(armed, hover);
        show(spec, armed, res.place, "arm");
        const bad = placementIssues(spec, res.place, casterFor(armed), tf, grid).length > 0;
        out.push(<AbilityFootprint key="ghost" spec={spec} place={res.place} tf={tf} grid={grid} color={color(armed.team)} variant={bad ? "invalid" : "ghost"} labels={debug} textScale={1 / vp.zoom} />);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, armed, hold, hover, st.items, tf, grid, vp.zoom, debug, st.us]);

  const dragPayload = (it: Armed) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => e.dataTransfer.setData("text/plain", JSON.stringify(it)),
    onClick: () => setArmed((a) => (a && a.agent === it.agent && a.ability === it.ability && a.kind === it.kind ? null : it)),
  });

  const unavailable = useCallback(
    (reason: string) => {
      setNo3d(reason);
      setView("2d");
      setTool((t) => (t === "sight" ? "move" : t));
    },
    [setView],
  );

  const selSpec = selected?.kind === "ability" ? abilitySpec(selected.ability) : null;
  const selIssues = selected && selSpec && tf ? placementIssues(selSpec, selected, casterFor(selected), tf, grid) : [];
  const heading = selected && tf ? Math.round(tf.yawToMapHeading(selected.yaw)) % 360 : 0;
  const mk = 1 / vp.zoom; // markers keep their on-screen size when zoomed; footprints don't

  return (
    <div className="grid gap-5 lg:grid-cols-[18.75rem_minmax(0,1fr)]">
      {/* left: teams, agents, abilities */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-[0.8125rem] font-medium text-slate-500">Team you are placing</span>
          <div className="grid grid-cols-2 gap-1.5">
            {(["atk", "def"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTeam(t)}
                className={`flex flex-col items-start rounded-lg px-3 py-2 text-left ${team === t ? "bg-slate-200" : "bg-canvas hover:bg-slate-100"}`}
                style={{ boxShadow: team === t ? `inset 0 0 0 2px ${color(t)}` : undefined }}
              >
                <span className="flex items-center gap-1.5 text-[0.8438rem] font-semibold text-slate-950">
                  <Icon name={t === "atk" ? "sword" : "shield"} size={14} />
                  {t === "atk" ? "Attack" : "Defense"}
                </span>
                <span className="text-[0.7188rem]" style={{ color: color(t) }}>
                  {t === st.us ? "Your team" : theirName}
                </span>
              </button>
            ))}
          </div>
          <button onClick={() => update((s) => ({ ...s, us: s.us === "atk" ? "def" : "atk" }))} className="self-start text-[0.75rem] text-slate-400 underline">
            Swap sides (you play {st.us === "atk" ? "defense" : "attack"})
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[0.8125rem] font-medium text-slate-500">{team === "atk" ? "Attack" : "Defense"} lineup, {roster.length}</span>
            <span className="sr-only">Click an agent to add it, or drag it straight onto the map.</span>
            {team !== st.us && theirComp && theirComp.length === 5 && (
              <button onClick={() => setLineup(team, theirComp.map((a) => a.toLowerCase()))} className="text-[0.75rem] font-medium text-sky-300 hover:underline">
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
                  title={on ? `${a.name}: click to take out of the lineup and off the map` : `${a.name}: click to add to the lineup, or drag onto the map`}
                  className={`aspect-square cursor-grab overflow-hidden rounded-md ${on ? "" : "opacity-50 grayscale hover:opacity-100 hover:grayscale-0"}`} style={{ boxShadow: on ? `inset 0 0 0 2px ${color(team)}` : undefined }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.src} alt={a.name} className="h-full w-full" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[0.8125rem] font-medium text-slate-500">Drag onto the map</span>
          {roster.length === 0 && <span className="text-[0.7812rem] text-slate-500">Click agents above to build the lineup, or drag one straight onto the map. Their abilities appear here.</span>}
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
                <span className="w-16 truncate text-[0.7812rem] font-medium text-slate-800">{a.name}</span>
                <div className="flex gap-1">
                  {a.abilities.map((ab) => {
                    const it = { kind: "ability" as const, team, agent: k, ability: ab.name };
                    const on = armed?.kind === "ability" && armed.ability === ab.name && armed.team === team;
                    return (
                      <button key={ab.slot} {...dragPayload(it)} title={abilityTitle(ab.name)} className={`flex h-8 w-8 cursor-grab items-center justify-center rounded-md ${on ? "bg-slate-300 ring-2 ring-white" : "bg-slate-100 hover:bg-slate-200"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {ab.src && <img src={ab.src} alt={ab.name} className="h-5 w-5" />}
                      </button>
                    );
                  })}
                </div>
                <button onClick={() => dropFromLineup(team, k)} title={`Take ${a.name} out of the lineup and off the map`} aria-label={`Take ${a.name} out of the lineup`} className="ml-auto flex h-7 w-7 flex-none items-center justify-center rounded-md text-[1rem] leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-900">
                  ×
                </button>
              </div>
            );
          })}
          {armed && <span className="text-[0.75rem] text-sky-300">Click on the map to place {armed.ability ?? title(armed.agent)}.</span>}
        </div>
      </div>

      {/* right: board */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={view}
            onChange={(v) => {
              if (v === "3d" && no3d) return;
              setView(v);
              setArmed(null);
              if (v === "2d" && tool === "sight") setTool("move");
              if (v === "3d" && tool === "measure") setTool("move");
            }}
            options={[
              { value: "2d", label: <span data-testid="view-2d">2D</span> },
              { value: "3d", label: <span data-testid="view-3d" title={no3d ?? "Interactive 3D view of the same plan"}>3D</span> },
            ]}
          />
          <Segmented
            value={tool}
            onChange={(t) => { setTool(t); setArmed(null); }}
            options={[
              { value: "move", label: <span className="flex items-center gap-1.5"><Icon name="arrow" size={14} /> Move</span> },
              { value: "pen", label: <span className="flex items-center gap-1.5"><Icon name="pen" size={14} /> Draw</span> },
              ...(debug && view === "2d" ? [{ value: "measure" as const, label: <span className="flex items-center gap-1.5"><Icon name="scope" size={14} /> Measure</span> }] : []),
              ...(view === "3d" ? [{ value: "sight" as const, label: <span className="flex items-center gap-1.5"><Icon name="scope" size={14} /> Sightline</span> }] : []),
            ]}
          />
          {tool === "pen" &&
            ["#F1F5F9", US_C, THEM_C, "#FACC15"].map((c) => (
              <button key={c} onClick={() => setPen(c)} aria-label={`Pen color ${c}`} className="h-6 w-6 rounded-full border-2" style={{ background: c, borderColor: c === penColor ? "#F1F5F9" : "#111A2D", boxShadow: "0 0 0 1px #475569" }} />
            ))}
          <div className="ml-auto flex gap-1.5">
            <button onClick={() => update((s) => ({ ...s, strokes: s.strokes.slice(0, -1) }))} className="rounded-md bg-canvas px-2.5 py-1.5 text-[0.7812rem] font-medium text-slate-600 hover:text-slate-900">
              Undo drawing
            </button>
            <button onClick={() => { update((s) => ({ ...s, items: [], strokes: [] })); setSel(null); }} className="rounded-md bg-canvas px-2.5 py-1.5 text-[0.7812rem] font-medium text-slate-600 hover:text-slate-900">
              Clear board
            </button>
            <button
              onClick={() => { setDebug((d) => !d); if (tool === "measure") setTool("move"); }}
              title="Scale check: grid, scale bar, distance tool and the transform behind the map"
              className={`rounded-md px-2.5 py-1.5 text-[0.7812rem] font-medium ${debug ? "bg-slate-900 text-[#0a1220]" : "bg-canvas text-slate-600 hover:text-slate-900"}`}
            >
              Scale check
            </button>
          </div>
        </div>

        {no3d && <p className="rounded-lg bg-amber-400/10 px-3 py-2 text-[0.7812rem] text-amber-300">{no3d} The 2D board still works as usual.</p>}
        <div className={view === "3d" ? "flex flex-col gap-3" : "grid items-start gap-6 xl:grid-cols-[minmax(0,calc(100dvh_-_16rem))_minmax(16rem,1fr)]"}>
        <div ref={boardRef}>
        {view === "3d" && tf && meta ? (
          <div className="relative h-[max(28rem,calc(100dvh_-_16rem))] w-full overflow-hidden rounded-2xl border border-edge" data-testid="board-3d">
            <Board3D
              map={map}
              tf={tf}
              meta={meta}
              state={st}
              selected={sel}
              armed={armed}
              tool={tool}
              hold={hold}
              penColor={penColor}
              mapTurn={mapTurn}
              colorOf={color}
              agentIcon={(a) => icons.agent(a)}
              abilityIcon={(a) => icons.ability(a)?.src ?? null}
              resolve={(it, at) => castFrom(it, at).place}
              casterFor={(it) => casterFor(it)}
              onSelect={setSel}
              onPlace={place}
              onMove={(id, [x, y], lift, yaw) => setItem(id, (i) => ({ ...i, x, y, lift, yaw: yaw ?? i.yaw }))}
              onYaw={(id, yaw) => setItem(id, (i) => ({ ...i, yaw }))}
              onStrokeStart={(w) => update((s) => ({ ...s, strokes: [...s.strokes, { c: penColor, pts: [w] }] }))}
              onStrokeAdd={(w) =>
                update((s) => {
                  const last = s.strokes[s.strokes.length - 1];
                  return last ? { ...s, strokes: [...s.strokes.slice(0, -1), { ...last, pts: [...last.pts, w] }] } : s;
                })
              }
              onDisarm={() => setArmed(null)}
              onUnavailable={unavailable}
            />
          </div>
        ) : (
        <div ref={frameRef} className="relative aspect-square w-full overflow-hidden rounded-2xl">
          <MapFrame>
          <div className="map-turned absolute inset-0" data-testid="board-2d-map" style={{ transform: viewportCss(vp), transformOrigin: "0 0", "--map-turn": `${mapTurn}deg` } as CSSProperties}>
            <MapCanvas map={map} callouts bare />
            <svg
              viewBox="0 0 1000 1000"
              className={`absolute inset-0 h-full w-full touch-none overflow-visible ${actTool !== "move" || actArmed ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
              onContextMenu={(e) => e.preventDefault()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!tf) return;
                try {
                  const it = JSON.parse(e.dataTransfer.getData("text/plain"));
                  place(it, toWorld(pos(e)));
                } catch {}
              }}
              onPointerLeave={() => setHover(null)}
              onPointerDown={(e) => {
                if (!tf) return;
                const uv = pos(e);
                const w = toWorld(uv);
                const turnMap = () => {
                  (e.target as Element).setPointerCapture(e.pointerId);
                  drag.current = { mode: "turn", sx: e.clientX, sy: e.clientY, last: framePos(e), moved: false };
                };
                // whatever tool is picked: a middle drag turns, a right or Shift + drag slides, and so
                // does a drag that starts off the map turn (more than ~4 m from any floor, as in 3D)
                if (e.button === 1) {
                  e.preventDefault();
                  turnMap();
                  return;
                }
                if (e.button !== 0 || e.shiftKey) {
                  e.preventDefault();
                  (e.target as Element).setPointerCapture(e.pointerId);
                  drag.current = { mode: "pan", sx: e.clientX, sy: e.clientY, px: vp.panX, py: vp.panY, moved: false };
                  return;
                }
                if (actTool !== "measure" && offMap(uv)) {
                  turnMap();
                  return;
                }
                if (actArmed) {
                  place(actArmed, w);
                  setArmed(null);
                  setHover(null);
                  return;
                }
                (e.target as Element).setPointerCapture(e.pointerId);
                if (actTool === "pen") {
                  drag.current = { mode: "draw" };
                  update((s) => ({ ...s, strokes: [...s.strokes, { c: penColor, pts: [w] }] }));
                  return;
                }
                if (actTool === "measure") {
                  drag.current = { mode: "measure" };
                  setMeasure({ a: w, b: w });
                  return;
                }
                // anywhere empty: grab the map and turn it
                turnMap();
              }}
              onPointerMove={(e) => {
                if (!tf) return;
                const uv = pos(e);
                const w = toWorld(uv);
                if (armed || debug) setHover(w);
                const d = drag.current;
                if (!d) e.currentTarget.style.cursor = (actArmed || actTool === "pen") && offMap(uv) ? "grab" : "";
                if (!d) return;
                if (d.mode === "draw")
                  update((s) => {
                    const last = s.strokes[s.strokes.length - 1];
                    return { ...s, strokes: [...s.strokes.slice(0, -1), { ...last, pts: [...last.pts, w] }] };
                  });
                else if (d.mode === "measure") setMeasure((m) => (m ? { ...m, b: w } : m));
                else if (d.mode === "pan") {
                  const dx = e.clientX - d.sx!;
                  const dy = e.clientY - d.sy!;
                  if (Math.hypot(dx, dy) > 3) d.moved = true;
                  if (d.moved) setVp((v) => clampPan({ ...v, panX: d.px! + dx, panY: d.py! + dy }));
                } else if (d.mode === "turn") {
                  if (Math.hypot(e.clientX - d.sx!, e.clientY - d.sy!) > 3) d.moved = true;
                  if (!d.moved) return;
                  const at = framePos(e);
                  const by = dragTurn(vp.sizePx, d.last!, at);
                  d.last = at;
                  setVp((v) => turnTo(v, (v.rotationDeg ?? 0) + by, outline));
                } else if (d.mode === "move" && d.id !== undefined) {
                  const [u, v] = pos(e);
                  const [x, y] = toWorld([Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))]);
                  // the flat map can't tell what it stands on, so a moved item goes back to the floor
                  setItem(d.id, (i) => ({ ...i, x, y, lift: undefined }));
                } else if (d.mode === "rotate" && d.id !== undefined) {
                  const [u, v] = pos(e);
                  setItem(d.id, (i) => {
                    const [iu, iv] = tf.worldToMap([i.x, i.y]);
                    return { ...i, yaw: tf.mapHeadingToYaw(Math.round((Math.atan2(u - iu, -(v - iv)) * 180) / Math.PI)) };
                  });
                }
              }}
              onPointerUp={() => {
                const d = drag.current;
                if (d?.mode === "turn" && !d.moved) setSel(null);
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
            >
              <defs>
                <clipPath id="tb-circle" clipPathUnits="objectBoundingBox">
                  <circle cx="0.5" cy="0.5" r="0.5" />
                </clipPath>
              </defs>
              {debug && tf && <ScaleCheck.Grid tf={tf} spacingM={gridM} zoom={vp.zoom} />}
              {tf &&
                st.strokes.map((s, i) => (
                  <polyline key={i} points={s.pts.map((p) => tf.worldToBox(p).join(",")).join(" ")} fill="none" stroke={s.c} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} style={{ pointerEvents: "none" }} />
                ))}
              {shapes}
              {guides}
              {tf &&
                st.items.map((it) => {
                  const isSel = it.id === sel;
                  const src = it.kind === "agent" ? icons.agent(it.agent) : icons.ability(it.ability)?.src;
                  const r = (it.kind === "agent" ? 13 : 10) * mk;
                  const [x, y] = tf.worldToBox([it.x, it.y]);
                  const a = (tf.yawToMapHeading(it.yaw) * Math.PI) / 180;
                  // facing notch: a small chevron on the ring's edge, pointing the way they face
                  const R = r + 2 * mk;
                  const tip = R + (isSel ? 10 : 7) * mk;
                  const half = 0.42;
                  const pt = (ang: number, d: number) => `${x + Math.sin(ang) * d},${y - Math.cos(ang) * d}`;
                  const notch = `${pt(a - half, R - mk)} ${pt(a, tip)} ${pt(a + half, R - mk)}`;
                  const directional = it.kind === "agent" || (abilitySpec(it.ability)?.zones.some((z) => z.geo.type !== "circle" && z.geo.type !== "sight" && z.geo.type !== "global") ?? false);
                  return (
                    <g key={it.id}>
                      <g
                        className={actTool === "move" ? "cursor-move" : ""}
                        onPointerDown={(e) => {
                          if (actTool !== "move" || actArmed || e.button !== 0 || e.shiftKey) return;
                          e.stopPropagation();
                          (e.target as Element).setPointerCapture(e.pointerId);
                          setSel(it.id);
                          drag.current = { mode: "move", id: it.id };
                        }}
                      >
                        {directional && (
                          <polygon
                            points={notch}
                            fill={isSel ? "#F8FAFC" : color(it.team)}
                            stroke="#0B1120"
                            strokeWidth={mk}
                            strokeLinejoin="round"
                            className="cursor-grab"
                            onPointerDown={(e) => {
                              if (actArmed || e.button !== 0 || e.shiftKey) return;
                              e.stopPropagation();
                              (e.target as Element).setPointerCapture(e.pointerId);
                              setSel(it.id);
                              drag.current = { mode: "rotate", id: it.id };
                            }}
                          >
                            <title>Drag to turn</title>
                          </polygon>
                        )}
                        <circle cx={x} cy={y} r={R} fill="#0B1120" stroke={color(it.team)} strokeWidth={(isSel ? 3.5 : 2) * mk} onDoubleClick={() => remove(it.id)} />
                        {src && <image className="map-upright" href={src} x={x - r * (it.kind === "agent" ? 1 : 0.75)} y={y - r * (it.kind === "agent" ? 1 : 0.75)} width={r * (it.kind === "agent" ? 2 : 1.5)} height={r * (it.kind === "agent" ? 2 : 1.5)} clipPath={it.kind === "agent" ? "url(#tb-circle)" : undefined} style={{ pointerEvents: "none" }} />}
                      </g>
                      {isSel && (
                        <g
                          transform={`rotate(${-mapTurn} ${x} ${y})`}
                          className="cursor-pointer"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            remove(it.id);
                          }}
                        >
                          <title>Remove</title>
                          <circle cx={x + r + 6 * mk} cy={y - r - 6 * mk} r={8 * mk} fill="#F1F5F9" stroke="#0B1120" strokeWidth={1.5 * mk} />
                          <path d={`M${x + r + 3 * mk} ${y - r - 9 * mk}l${6 * mk} ${6 * mk}M${x + r + 9 * mk} ${y - r - 9 * mk}l${-6 * mk} ${6 * mk}`} stroke="#0B1120" strokeWidth={2 * mk} strokeLinecap="round" />
                        </g>
                      )}
                    </g>
                  );
                })}
              {debug && tf && <ScaleCheck.MeasureLine tf={tf} m={measure} zoom={vp.zoom} />}
            </svg>
          </div>
          </MapFrame>
          <div className="pointer-events-none absolute right-2 top-2 flex flex-col gap-1">
            <button onClick={() => zoomBy(1.5)} aria-label="Zoom in" className="pointer-events-auto h-7 w-7 rounded-md bg-[#0B1120]/80 text-[1rem] font-semibold text-[#E2E8F0] hover:bg-[#0B1120]">+</button>
            <button onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out" className="pointer-events-auto h-7 w-7 rounded-md bg-[#0B1120]/80 text-[1rem] font-semibold text-[#E2E8F0] hover:bg-[#0B1120]">−</button>
            {(mapTurn !== 0 || Math.abs(vp.zoom - minZoom) > 1e-6) && (
              <button onClick={resetView} aria-label="Reset view" title="Back to the whole map, attackers at the bottom" className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-md bg-[#0B1120]/80 text-[#E2E8F0] hover:bg-[#0B1120]">
                <Icon name="reset" size={14} />
              </button>
            )}
          </div>
          {tf && <ScaleBar tf={tf} vp={vp} />}
        </div>
        )}
        </div>
        <div className="flex flex-col gap-4">
        <Controls busy={tool !== "move" || !!armed} />
        {!tf && <p className="text-[0.7812rem] text-slate-500">Waiting for this map&apos;s layout. Abilities are placed in game coordinates, so the board needs the map&apos;s transform first.</p>}

        {debug && tf && <ScaleCheck.Panel tf={tf} map={map} vp={vp} hover={hover} gridM={gridM} setGridM={setGridM} measure={measure} clearMeasure={() => setMeasure(null)} />}

        {selected ? (
          <div className="flex flex-col gap-2 rounded-lg bg-canvas px-3 py-2.5 text-[0.8125rem]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-900">
                {selected.kind === "agent" ? title(selected.agent) : selected.ability}
                {selSpec && mainZone(selSpec) && <span className="ml-1.5 font-normal text-slate-500">{mainZone(selSpec)!.label}</span>}
              </span>
              <label className="flex items-center gap-2 text-slate-600">
                Facing
                <input type="range" min={0} max={359} value={heading} onChange={(e) => tf && setItem(selected.id, (i) => ({ ...i, yaw: tf.mapHeadingToYaw(+e.target.value) }))} className="w-32" />
                <span className="w-9 tabular-nums">{heading}°</span>
              </label>
              {selected.lift ? (
                <span className="flex items-center gap-2 text-slate-600">
                  {selected.lift.toFixed(1)} m above the floor
                  <button onClick={() => setItem(selected.id, (i) => ({ ...i, lift: undefined }))} className="rounded-md bg-slate-100 px-2 py-0.5 text-[0.75rem] font-medium text-slate-600 hover:text-slate-900">
                    Drop to floor
                  </button>
                </span>
              ) : null}
              {selected.kind === "agent" && (
                <button onClick={() => setItem(selected.id, (i) => ({ ...i, vision: !i.vision }))} className={`rounded-md px-2.5 py-1 font-medium ${selected.vision ? "bg-slate-900 text-[#0a1220]" : "bg-slate-100 text-slate-600"}`}>
                  {selected.vision ? "Hide" : "Show"} what they see
                </button>
              )}
              <button onClick={() => remove(selected.id)} className="ml-auto rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-600 hover:text-slate-900">
                Remove
              </button>
            </div>
            {selSpec && <AbilityFacts spec={selSpec} issues={selIssues} hasCaster={!!casterFor(selected)} debug={debug} />}
          </div>
        ) : (
          view === "3d" ? (
          <p className="text-[0.7812rem] text-slate-500">
            Same plan as the 2D board, in 3D. Click an agent or ability on the left, then click the map to place it (on a box top to stand on it). Cameras, sensors and tripwires go on the wall you click, at that height, up to its top. Drag a token to move it and the white ball in front of a selected one to turn it. F focuses the selection, T looks straight down, Esc deselects. Sightline checks whether two spots can see each other. Floor and wall heights are estimates; see Accuracy.
          </p>
          ) : (
          <p className="text-[0.7812rem] text-slate-500">
            Drag an agent or ability onto the map (or click it, then click the map). With the agent on the board, an ability shows its cast range and lands where that agent can cast it. Click something to move it, turn it by dragging the notch on its edge, with the Facing slider or the [ and ] keys, and remove it with the ×, a double-click, or Delete. Sizes come from the game wiki and are drawn to scale for this map. The board is saved per map in this browser.
          </p>
          )
        )}
        </div>
        </div>
      </div>
    </div>
  );
}

/** The map controls in one line: the same in 2D and 3D. `busy` = drawing or placing, when Space hands the mouse back to the map. */
function Controls({ busy }: { busy: boolean }) {
  const rows: [string, string][] = [
    busy ? ["Hold Space + drag", "turn the map or move things"] : ["Drag", "turn the map"],
    ["Right drag or two fingers", "slide"],
    ["Wheel or pinch", "zoom"],
    ["R", "reset"],
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] text-slate-500" data-testid="board-controls">
      {rows.map(([k, what]) => (
        <span key={what}>
          <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[0.7188rem] font-semibold text-slate-800">{k}</kbd> {what}
        </span>
      ))}
    </div>
  );
}

/** Size, range and source of the selected ability, with what the flat map can't show. */
function AbilityFacts({ spec, issues, hasCaster, debug }: { spec: AbilitySpec; issues: string[]; hasCaster: boolean; debug: boolean }) {
  const z = mainZone(spec);
  const tier = geometryTier(spec);
  const badge: Record<string, string> = {
    verified: "bg-emerald-400/20 text-emerald-300",
    "community-tested": "bg-sky-400/20 text-sky-300",
    derived: "bg-sky-400/20 text-sky-300",
    unverified: "bg-amber-400/20 text-amber-300",
    unknown: "bg-rose-400/20 text-rose-300",
  };
  return (
    <div className="flex flex-col gap-1.5 text-[0.7812rem] text-slate-600">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {z && <span>{zoneLabel(z).replace(/ ·.*$/, "")}</span>}
        {spec.cast.range && <span>cast range {spec.cast.range.v} m</span>}
        {spec.cast.fixed && <span>lands {spec.cast.fixed.v} m ahead</span>}
        {spec.timing.duration && <span>{spec.timing.duration.v} s</span>}
        <span className={`rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold ${badge[tier]}`} title="How the size is known: verified = game files or a Riot patch note">
          size {tier}
        </span>
        {spec.behaviour !== "drawn" && <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-amber-300">{spec.behaviour === "approximate" ? "approximation" : "marker only"}</span>}
        <a href={wikiUrl(spec)} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
          source
        </a>
      </div>
      {issues.map((m) => (
        <span key={m} className="text-rose-300">{m}</span>
      ))}
      {!hasCaster && (spec.cast.range || spec.cast.fixed) && <span className="text-slate-500">Place {spec.agentName} on the board to check the cast range.</span>}
      {(spec.limitations.length > 0 || debug) && (
        <details className="text-slate-500">
          <summary className="cursor-pointer">What the map can&apos;t show{debug ? ", and every figure" : ""}</summary>
          <ul className="ml-4 list-disc">
            {spec.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
            {spec.missing?.map((l) => (
              <li key={l}>Missing: {l}</li>
            ))}
          </ul>
          {debug && (
            <table className="mt-1 text-[0.7188rem]">
              <tbody>
                {figures(spec).map(({ what, f }) => (
                  <tr key={what}>
                    <td className="pr-3">{what}</td>
                    <td className="pr-3 tabular-nums">{f ? f.v : "unknown"}</td>
                    <td className="pr-3">{tierOf(f)}</td>
                    <td>{f ? [f.s, f.ref, f.note].filter(Boolean).join(" · ") : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>
      )}
    </div>
  );
}
