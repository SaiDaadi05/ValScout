"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MapCanvas } from "./MapCanvas";
import { AbilityFootprint, zoneLabel } from "./AbilityFootprint";
import { ScaleCheck, ScaleBar, type Measure } from "./ScaleCheck";
import { Icon, Segmented } from "./ui";
import { useIcons } from "@/lib/icons";
import { abilitySpec, figures, geometryTier, mainZone, tierOf, wikiUrl, type AbilitySpec } from "@/lib/abilityData";
import { resolveCast, type Placement } from "@/lib/abilityGeometry";
import { MAP_BOX, UU_PER_METER, clampPan, zoomAt, type MapTransform, type Vec2, type Viewport } from "@/lib/mapTransform";
import { useMapTransform } from "@/lib/useMapTransform";
import { sight, useWalkGrid, type WalkGrid } from "@/lib/walk";
import { title } from "@/lib/format";

type Team = "atk" | "def";

/** Board items live in world space: game units (cm) and a world yaw, so they keep their size and spot whatever the map image does. */
interface Item {
  id: number;
  kind: "agent" | "ability";
  team: Team;
  agent: string;
  /** ability name, for abilities */
  ability?: string;
  x: number;
  y: number;
  /** world yaw in degrees */
  yaw: number;
  vision: boolean;
}

interface Stroke {
  c: string;
  /** world points, game units */
  pts: Vec2[];
}

interface BoardState {
  v: 2;
  items: Item[];
  strokes: Stroke[];
  rosters: Record<Team, string[]>;
  us: Team;
}

/** Version 1, saved before this overhaul: map units (0..1), facing in degrees clockwise from up, strokes in the 1000 box. */
interface LegacyItem {
  id: number;
  kind: "agent" | "ability";
  team: Team;
  agent: string;
  ability?: string;
  u: number;
  v: number;
  rot: number;
  vision: boolean;
}

type Armed = Pick<Item, "kind" | "team" | "agent" | "ability">;

const US_C = "#38BDF8";
const THEM_C = "#FB7185";
const EMPTY: BoardState = { v: 2, items: [], strokes: [], rosters: { atk: [], def: [] }, us: "def" };
const key = (map: string) => `scout.board.${map}`;
/** Agent field of view in degrees (VALORANT's horizontal FOV at 16:9). */
const AGENT_FOV = 103;

/**
 * Saved boards from before world coordinates are converted with the map's transform. The old copy
 * is kept under `<key>.v1` so nothing is lost if the conversion ever needs redoing.
 */
export function migrateBoard(raw: unknown, tf: MapTransform): BoardState {
  const s = (raw ?? {}) as Omit<Partial<BoardState>, "items" | "strokes" | "v"> & { v?: number; items?: (Item | LegacyItem)[]; strokes?: { c: string; pts: Vec2[] }[] };
  if (s.v === 2) return { ...EMPTY, ...(s as Partial<BoardState>), v: 2, rosters: rostersOf(s.rosters) };
  const items: Item[] = (s.items ?? []).map((i) => {
    if ("x" in i) return i as Item;
    const l = i as LegacyItem;
    const [x, y] = tf.mapToWorld([l.u, l.v]);
    return { id: l.id, kind: l.kind, team: l.team, agent: l.agent, ability: l.ability, vision: l.vision, x, y, yaw: tf.mapHeadingToYaw(l.rot ?? 0) };
  });
  const strokes: Stroke[] = (s.strokes ?? []).map((st) => ({ c: st.c, pts: st.pts.map((p) => tf.boxToWorld(p)) }));
  return { v: 2, items, strokes, rosters: rostersOf(s.rosters), us: s.us === "atk" ? "atk" : "def" };
}

/** Saved rosters can be partial or hand-edited: always hand back both teams as string lists. */
function rostersOf(r: unknown): Record<Team, string[]> {
  const o = (r ?? {}) as Partial<Record<Team, unknown>>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((a): a is string => typeof a === "string") : []);
  return { atk: list(o.atk), def: list(o.def) };
}

function load(map: string, tf: MapTransform): BoardState {
  try {
    const raw = localStorage.getItem(key(map));
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw);
    if (parsed?.v !== 2) localStorage.setItem(`${key(map)}.v1`, raw);
    return migrateBoard(parsed, tf);
  } catch {
    return EMPTY;
  }
}

function abilityTitle(name: string) {
  const s = abilitySpec(name);
  const z = s && mainZone(s);
  return s ? `${name}: ${z ? `${z.label} (${zoneLabel(z)})` : s.category}${s.cast.range ? `, range ${s.cast.range.v} m` : ""}` : `${name}: no data`;
}

function isFloor(g: WalkGrid | null, u: number, v: number) {
  if (!g) return true;
  const x = Math.floor(u * g.n);
  const y = Math.floor(v * g.n);
  if (x < 0 || y < 0 || x >= g.n || y >= g.n) return false;
  // a cell or its neighbours: the grid is coarse and thin floors sit next to wall lines
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g.ok[Math.min(g.n - 1, Math.max(0, y + dy)) * g.n + Math.min(g.n - 1, Math.max(0, x + dx))]) return true;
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
export function TacticsBoard({ map, theirComp, theirName }: { map: string; theirComp?: string[]; theirName: string }) {
  const icons = useIcons();
  const grid = useWalkGrid(map);
  const tf = useMapTransform(map);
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
  const [tool, setTool] = useState<"move" | "pen" | "measure">("move");
  const [sel, setSel] = useState<number | null>(null);
  const [armed, setArmed] = useState<Armed | null>(null);
  const [hover, setHover] = useState<Vec2 | null>(null);
  const [penColor, setPen] = useState("#F1F5F9");
  const [debug, setDebug] = useState(false);
  const [gridM, setGridM] = useState(10);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [vp, setVp] = useState<Viewport>({ sizePx: 600, zoom: 1, panX: 0, panY: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "rotate" | "draw" | "pan" | "measure"; id?: number; sx?: number; sy?: number; px?: number; py?: number; moved?: boolean } | null>(null);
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
  }, []);
  // ctrl / cmd + wheel (and trackpad pinch) zooms about the cursor; plain wheel keeps scrolling the page
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setVp((v) => zoomAt(v, Math.exp(-e.deltaY * 0.002), [e.clientX - r.left, e.clientY - r.top]));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  const zoomBy = (f: number) => setVp((v) => zoomAt(v, f, [v.sizePx / 2, v.sizePx / 2]));

  /** Pointer position in map units (0..1), through the zoomed frame. */
  const pos = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = svgRef.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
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

  const place = (it: Armed, at: Vec2) => {
    if (!tf) return;
    const id = st.items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
    const { place: p } = castFrom(it, at);
    update((s) => {
      // an agent dragged straight from the palette joins that side's lineup, so its abilities show up
      const r = s.rosters[it.team];
      const rosters = it.kind === "agent" && !r.includes(it.agent) ? { ...s.rosters, [it.team]: [...r, it.agent] } : s.rosters;
      return { ...s, rosters, items: [...s.items, { ...it, id, x: p.x, y: p.y, yaw: it.kind === "agent" ? defaultYaw(it.team) : p.yaw, vision: it.kind === "agent" ? false : true }] };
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

  const toggleRoster = (agentKey: string) =>
    update((s) => {
      const r = s.rosters[team];
      const next = r.includes(agentKey) ? r.filter((a) => a !== agentKey) : [...r, agentKey];
      return { ...s, rosters: { ...s.rosters, [team]: next } };
    });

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
    if (armed?.kind === "ability" && hover) {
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
  }, [selected, armed, hover, st.items, tf, grid, vp.zoom, debug, st.us]);

  const dragPayload = (it: Armed) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => e.dataTransfer.setData("text/plain", JSON.stringify(it)),
    onClick: () => setArmed((a) => (a && a.agent === it.agent && a.ability === it.ability && a.kind === it.kind ? null : it)),
  });

  const selSpec = selected?.kind === "ability" ? abilitySpec(selected.ability) : null;
  const selIssues = selected && selSpec && tf ? placementIssues(selSpec, selected, casterFor(selected), tf, grid) : [];
  const heading = selected && tf ? Math.round(tf.yawToMapHeading(selected.yaw)) % 360 : 0;
  const mk = 1 / vp.zoom; // markers keep their on-screen size when zoomed; footprints don't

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
                      <button key={ab.slot} {...dragPayload(it)} title={abilityTitle(ab.name)} className={`flex h-8 w-8 cursor-grab items-center justify-center rounded-md ${on ? "bg-slate-300 ring-2 ring-white" : "bg-slate-100 hover:bg-slate-200"}`}>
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
              ...(debug ? [{ value: "measure" as const, label: <span className="flex items-center gap-1.5"><Icon name="scope" size={14} /> Measure</span> }] : []),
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
            <button
              onClick={() => { setDebug((d) => !d); if (tool === "measure") setTool("move"); }}
              title="Scale check: grid, scale bar, distance tool and the transform behind the map"
              className={`rounded-md px-2.5 py-1.5 text-[12.5px] font-medium ${debug ? "bg-sky-400 text-[#0B1120]" : "bg-canvas text-slate-600 hover:text-slate-900"}`}
            >
              Scale check
            </button>
          </div>
        </div>

        <div ref={frameRef} className="relative aspect-square w-full overflow-hidden rounded-2xl">
          <div className="absolute inset-0" style={{ transform: `translate(${vp.panX}px, ${vp.panY}px) scale(${vp.zoom})`, transformOrigin: "0 0" }}>
            <MapCanvas map={map} callouts />
            <svg
              ref={svgRef}
              viewBox="0 0 1000 1000"
              className={`absolute inset-0 h-full w-full touch-none ${tool !== "move" || armed ? "cursor-crosshair" : vp.zoom > 1 ? "cursor-grab" : ""}`}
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
                if (armed) {
                  place(armed, w);
                  setArmed(null);
                  setHover(null);
                  return;
                }
                (e.target as Element).setPointerCapture(e.pointerId);
                if (tool === "pen") {
                  drag.current = { mode: "draw" };
                  update((s) => ({ ...s, strokes: [...s.strokes, { c: penColor, pts: [w] }] }));
                  return;
                }
                if (tool === "measure") {
                  drag.current = { mode: "measure" };
                  setMeasure({ a: w, b: w });
                  return;
                }
                drag.current = { mode: "pan", sx: e.clientX, sy: e.clientY, px: vp.panX, py: vp.panY, moved: false };
              }}
              onPointerMove={(e) => {
                if (!tf) return;
                const w = toWorld(pos(e));
                if (armed || debug) setHover(w);
                const d = drag.current;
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
                } else if (d.mode === "move" && d.id !== undefined) {
                  const [u, v] = pos(e);
                  const [x, y] = toWorld([Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))]);
                  setItem(d.id, (i) => ({ ...i, x, y }));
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
                if (d?.mode === "pan" && !d.moved) setSel(null);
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
                  const r = (it.kind === "agent" ? 19 : 15) * mk;
                  const [x, y] = tf.worldToBox([it.x, it.y]);
                  const a = (tf.yawToMapHeading(it.yaw) * Math.PI) / 180;
                  // facing notch: a small chevron on the ring's edge, pointing the way they face
                  const R = r + 3 * mk;
                  const tip = R + (isSel ? 13 : 10) * mk;
                  const half = 0.42;
                  const pt = (ang: number, d: number) => `${x + Math.sin(ang) * d},${y - Math.cos(ang) * d}`;
                  const notch = `${pt(a - half, R - mk)} ${pt(a, tip)} ${pt(a + half, R - mk)}`;
                  const directional = it.kind === "agent" || (abilitySpec(it.ability)?.zones.some((z) => z.geo.type !== "circle" && z.geo.type !== "sight" && z.geo.type !== "global") ?? false);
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
                        {directional && (
                          <polygon
                            points={notch}
                            fill={isSel ? "#F8FAFC" : color(it.team)}
                            stroke="#0B1120"
                            strokeWidth={1.5 * mk}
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
                          </polygon>
                        )}
                        <circle cx={x} cy={y} r={r + 3 * mk} fill="#0B1120" stroke={color(it.team)} strokeWidth={(isSel ? 5 : 3) * mk} onDoubleClick={() => remove(it.id)} />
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
                          <circle cx={x + r + 6 * mk} cy={y - r - 6 * mk} r={11 * mk} fill="#F1F5F9" stroke="#0B1120" strokeWidth={2 * mk} />
                          <path d={`M${x + r + 2 * mk} ${y - r - 10 * mk}l${8 * mk} ${8 * mk}M${x + r + 10 * mk} ${y - r - 10 * mk}l${-8 * mk} ${8 * mk}`} stroke="#0B1120" strokeWidth={2.5 * mk} strokeLinecap="round" />
                        </g>
                      )}
                    </g>
                  );
                })}
              {debug && tf && <ScaleCheck.MeasureLine tf={tf} m={measure} zoom={vp.zoom} />}
            </svg>
          </div>
          <div className="pointer-events-none absolute right-2 top-2 flex flex-col gap-1">
            <button onClick={() => zoomBy(1.5)} aria-label="Zoom in" className="pointer-events-auto h-7 w-7 rounded-md bg-[#0B1120]/80 text-[16px] font-semibold text-slate-200 hover:bg-[#0B1120]">+</button>
            <button onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out" className="pointer-events-auto h-7 w-7 rounded-md bg-[#0B1120]/80 text-[16px] font-semibold text-slate-200 hover:bg-[#0B1120]">−</button>
            {vp.zoom > 1 && (
              <button onClick={() => setVp((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 }))} aria-label="Reset zoom" title="Reset zoom" className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-md bg-[#0B1120]/80 text-slate-200 hover:bg-[#0B1120]">
                <Icon name="reset" size={14} />
              </button>
            )}
          </div>
          {tf && <ScaleBar tf={tf} vp={vp} />}
        </div>
        {!tf && <p className="text-[12.5px] text-slate-500">Waiting for this map&apos;s layout. Abilities are placed in game coordinates, so the board needs the map&apos;s transform first.</p>}

        {debug && tf && <ScaleCheck.Panel tf={tf} map={map} vp={vp} hover={hover} gridM={gridM} setGridM={setGridM} measure={measure} clearMeasure={() => setMeasure(null)} />}

        {selected ? (
          <div className="flex flex-col gap-2 rounded-lg bg-canvas px-3 py-2.5 text-[13px]">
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
              {selected.kind === "agent" && (
                <button onClick={() => setItem(selected.id, (i) => ({ ...i, vision: !i.vision }))} className={`rounded-md px-2.5 py-1 font-medium ${selected.vision ? "bg-sky-400 text-[#0B1120]" : "bg-slate-100 text-slate-600"}`}>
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
          <p className="text-[12.5px] text-slate-500">
            Drag an agent or ability onto the map (or click it, then click the map). With the agent on the board, an ability shows its cast range and lands where that agent can cast it. Click something to move it, turn it by dragging the notch on its edge, with the Facing slider or the [ and ] keys, and remove it with the ×, a double-click, or Delete. Zoom with the + and − buttons or Ctrl and the scroll wheel, and drag the map to pan. Sizes come from the game wiki and are drawn to scale for this map. The board is saved per map in this browser.
          </p>
        )}
      </div>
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
    <div className="flex flex-col gap-1.5 text-[12.5px] text-slate-600">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {z && <span>{zoneLabel(z).replace(/ ·.*$/, "")}</span>}
        {spec.cast.range && <span>cast range {spec.cast.range.v} m</span>}
        {spec.cast.fixed && <span>lands {spec.cast.fixed.v} m ahead</span>}
        {spec.timing.duration && <span>{spec.timing.duration.v} s</span>}
        <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${badge[tier]}`} title="How the size is known: verified = game files or a Riot patch note">
          size {tier}
        </span>
        {spec.behaviour !== "drawn" && <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">{spec.behaviour === "approximate" ? "approximation" : "marker only"}</span>}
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
            <table className="mt-1 text-[11.5px]">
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
