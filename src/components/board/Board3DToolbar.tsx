"use client";

import { useState, type ReactNode } from "react";
import type { MapModel } from "@/lib/board3d/types";
import type { BoardTool, SightReport } from "./Board3D";

export type CameraPreset = "top" | "iso" | "perspective" | "reset" | "focus" | "agent" | `site:${string}`;

export interface Board3DSettings {
  callouts: boolean;
  agentLabels: boolean;
  vision: boolean;
  abilities: boolean;
  grid: boolean;
  walls: "full" | "cutaway";
  wallOpacity: number;
  quality: "high" | "low";
  /** hybrid = clean reconstructed map (default); classic = the first 3D board, kept for comparison */
  look: "hybrid" | "classic";
  roofs: "ghost" | "hidden" | "solid";
  /** fade walls between the camera and the middle of the view */
  xray: boolean;
  /** show one level solid and the rest faded (multi-level maps) */
  level: "all" | "upper" | "ground";
  /** bomb doors, breakable walls and panels */
  doors: "open" | "closed" | "destroyed";
  /** rotating doors (Lotus), degrees from closed */
  rotation: number;
}

// v2: the Hybrid look became the default; older saved settings would keep the classic full walls
const KEY = "scout.board3d.v2";
const DEFAULTS: Board3DSettings = { callouts: true, agentLabels: false, vision: true, abilities: true, grid: false, walls: "cutaway", wallOpacity: 1, quality: "high", look: "hybrid", roofs: "ghost", xray: true, level: "all", doors: "closed", rotation: 0 };

export function loadSettings(): Board3DSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    // integrated graphics and small machines start on the light setting
    const lowEnd = typeof navigator !== "undefined" && (navigator.hardwareConcurrency ?? 8) <= 4;
    return { ...DEFAULTS, ...(lowEnd ? { quality: "low" } : {}), ...(raw ?? {}) };
  } catch {
    return DEFAULTS;
  }
}

export function saveSettings(s: Board3DSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

const btn = "rounded-md px-2 py-1 text-[11.5px] font-semibold text-[#CBD5E1] hover:bg-white/10 hover:text-white disabled:opacity-35 disabled:hover:bg-transparent";

/** Compact controls over the 3D view: camera shots, layer toggles and what is estimated. */
export function Board3DToolbar({
  settings,
  setSettings,
  go,
  sites,
  hasSelection,
  model,
  elevationKnown,
  tool,
  sight,
}: {
  sight: SightReport | null;
  settings: Board3DSettings;
  setSettings: (f: (s: Board3DSettings) => Board3DSettings) => void;
  go: (p: CameraPreset) => void;
  sites: string[];
  hasSelection: boolean;
  model: MapModel;
  elevationKnown: boolean;
  tool: BoardTool;
}) {
  const [open, setOpen] = useState<"view" | "info" | null>(null);
  const set = <K extends keyof Board3DSettings>(k: K, v: Board3DSettings[K]) => setSettings((s) => ({ ...s, [k]: v }));
  const cfg = model.config;
  const d = cfg.detail;
  const hasDoors = !!d && ((d.doors ?? []).some((x) => x.type === "shutter") || (d.panels ?? []).some((x) => x.type !== "glass"));
  const hasRotating = !!d && (d.doors ?? []).some((x) => x.type === "rotating");
  const multiLevel = !!d && (d.zones ?? []).some((z) => Math.abs(z.y) >= 0.6);
  return (
    <>
      <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap items-center gap-1">
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-lg bg-[#0B1120]/85 p-0.5 backdrop-blur" role="group" aria-label="Camera">
          <button className={btn} onClick={() => go("top")} title="Top-down, like the 2D board (T)">
            Top
          </button>
          <button className={btn} onClick={() => go("iso")} title="Isometric">
            Iso
          </button>
          <button className={btn} onClick={() => go("perspective")} title="Perspective from the attacker side (R resets here)">
            3/4
          </button>
          <span className="mx-0.5 h-4 w-px bg-white/15" />
          {sites.map((s) => (
            <button key={s} className={btn} onClick={() => go(`site:${s}`)} title={`Focus ${s} site`}>
              {s}
            </button>
          ))}
          <span className="mx-0.5 h-4 w-px bg-white/15" />
          <button className={btn} disabled={!hasSelection} onClick={() => go("focus")} title="Focus the selected item (F)">
            Focus
          </button>
          <button className={btn} disabled={!hasSelection} onClick={() => go("agent")} title="Look from the selected item at eye height, where it faces">
            Eye view
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute right-2 top-2 flex flex-col items-end gap-1">
        <div className="pointer-events-auto flex gap-0.5 rounded-lg bg-[#0B1120]/85 p-0.5 backdrop-blur">
          <button className={`${btn} ${open === "view" ? "bg-white/10 text-white" : ""}`} onClick={() => setOpen((o) => (o === "view" ? null : "view"))} aria-expanded={open === "view"}>
            Layers
          </button>
          <button className={`${btn} ${open === "info" ? "bg-white/10 text-white" : ""}`} onClick={() => setOpen((o) => (o === "info" ? null : "info"))} aria-expanded={open === "info"}>
            Accuracy
          </button>
        </div>
        {open === "view" && (
          <div className="pointer-events-auto w-56 rounded-lg bg-[#0B1120]/92 p-2.5 text-[12px] text-[#CBD5E1] shadow-xl backdrop-blur">
            <Check on={settings.callouts} set={(v) => set("callouts", v)}>Map labels</Check>
            <Check on={settings.agentLabels} set={(v) => set("agentLabels", v)}>Agent names</Check>
            <Check on={settings.vision} set={(v) => set("vision", v)}>Vision</Check>
            <Check on={settings.abilities} set={(v) => set("abilities", v)}>Ability coverage</Check>
            <Check on={settings.grid} set={(v) => set("grid", v)}>5 m grid</Check>
            <Check on={settings.walls === "cutaway"} set={(v) => set("walls", v ? "cutaway" : "full")}>{settings.look === "hybrid" ? "Cut walls at 2.6 m" : "Cutaway walls (1.2 m)"}</Check>
            {settings.look === "hybrid" && (
              <>
                <Check on={settings.xray} set={(v) => set("xray", v)}>X-ray walls in the way</Check>
                <Row label="Roofs">
                  <select value={settings.roofs} onChange={(e) => set("roofs", e.target.value as Board3DSettings["roofs"])} className={sel} aria-label="Roofs">
                    <option value="ghost">Ghost</option>
                    <option value="hidden">Hidden</option>
                    <option value="solid">Solid</option>
                  </select>
                </Row>
                {multiLevel && (
                  <Row label="Levels">
                    <select value={settings.level} onChange={(e) => set("level", e.target.value as Board3DSettings["level"])} className={sel} aria-label="Levels">
                      <option value="all">All</option>
                      <option value="upper">Upper only</option>
                      <option value="ground">Ground only</option>
                    </select>
                  </Row>
                )}
              </>
            )}
            {hasDoors && (
              <Row label="Doors and walls">
                <select value={settings.doors} onChange={(e) => set("doors", e.target.value as Board3DSettings["doors"])} className={sel} aria-label="Doors and breakable walls">
                  <option value="closed">Closed</option>
                  <option value="open">Open</option>
                  <option value="destroyed">Destroyed</option>
                </select>
              </Row>
            )}
            {hasRotating && (
              <Row label="Rotating doors">
                <select value={settings.rotation} onChange={(e) => set("rotation", +e.target.value)} className={sel} aria-label="Rotating door angle">
                  {[0, 30, 60, 90, 120, 150].map((a) => (
                    <option key={a} value={a}>
                      {a === 0 ? "Closed" : `${a}°`}
                    </option>
                  ))}
                </select>
              </Row>
            )}
            <Row label="Look">
              <select value={settings.look} onChange={(e) => set("look", e.target.value as Board3DSettings["look"])} className={sel} aria-label="Map look">
                <option value="hybrid">Reconstructed</option>
                <option value="classic">Classic blocks</option>
              </select>
            </Row>
            <label className="mt-1.5 flex items-center justify-between gap-2">
              Wall opacity
              <input type="range" min={0.15} max={1} step={0.05} value={settings.wallOpacity} onChange={(e) => set("wallOpacity", +e.target.value)} className="w-24" aria-label="Wall opacity" />
            </label>
            <label className="mt-1.5 flex items-center justify-between gap-2">
              Quality
              <select value={settings.quality} onChange={(e) => set("quality", e.target.value as Board3DSettings["quality"])} className="rounded bg-[#1E293B] px-1.5 py-0.5 text-[12px]" aria-label="Quality">
                <option value="high">High (shadows)</option>
                <option value="low">Low (laptops)</option>
              </select>
            </label>
          </div>
        )}
        {open === "info" && (
          <div className="pointer-events-auto max-h-[60vh] w-80 overflow-auto rounded-lg bg-[#0B1120]/92 p-3 text-[12px] leading-relaxed text-[#CBD5E1] shadow-xl backdrop-blur">
            <p className="mb-1.5 font-semibold text-[#F1F5F9]">What this 3D map is</p>
            <ul className="ml-4 list-disc space-y-1">
              {cfg.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
              <li>Ability footprints on the ground are the exact sizes from the ability table. Heights of ability walls ({"4 m unless the table has one"}) and smoke domes are illustrative.</li>
              <li>Line of sight uses a 1.6 m eye height and a 1.5 m target height (estimates).</li>
            </ul>
            {d && (
              <>
                <p className="mb-1 mt-2 font-semibold text-[#F1F5F9]">Reconstructed from screenshots</p>
                <ul className="ml-4 list-disc space-y-1">
                  {d.refs.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
                {d.open.length > 0 && (
                  <>
                    <p className="mb-1 mt-2 font-semibold text-[#F1F5F9]">Still uncertain</p>
                    <ul className="ml-4 list-disc space-y-1">
                      {d.open.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
            <p className="mb-1 mt-2 font-semibold text-[#F1F5F9]">Missing reference material</p>
            <ul className="ml-4 list-disc">
              {cfg.references.missing.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 font-semibold text-amber-300" title="Floor and wall heights are not measured in game">
          {elevationKnown ? "Heights estimated" : "Flat floors · heights estimated"}
        </span>
        {tool === "sight" && !sight && <span className="rounded-md bg-[#0B1120]/85 px-1.5 py-0.5 text-[#CBD5E1]">Click two spots or agents to check the sightline</span>}
        {sight && (
          <span data-testid="sight-report" className={`rounded-md px-1.5 py-0.5 font-semibold ${sight.clear ? "bg-emerald-400/20 text-emerald-300" : "bg-rose-400/20 text-rose-300"}`}>
            {sight.clear ? `Clear sightline · ${sight.distance.toFixed(1)} m` : `Blocked ${sight.blockedAt!.toFixed(1)} m along · ${sight.distance.toFixed(1)} m apart`}
          </span>
        )}
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2 hidden rounded-md bg-[#0B1120]/70 px-1.5 py-0.5 text-[11px] text-[#94A3B8] sm:block">
        Drag to turn · Right drag or two fingers to slide · Wheel or pinch to zoom
      </div>
    </>
  );
}

const sel = "rounded bg-[#1E293B] px-1.5 py-0.5 text-[12px]";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <label className="mt-1.5 flex items-center justify-between gap-2">{label}{children}</label>;
}

function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 py-0.5">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="accent-sky-400" />
      {children}
    </label>
  );
}
