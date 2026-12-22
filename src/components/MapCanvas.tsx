"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { routeMask } from "@/lib/mapRoutes";
import { mapImage, useMapMeta } from "@/lib/useData";

export interface Pt {
  u: number;
  v: number;
  color?: string;
  r?: number;
  title?: string;
  ring?: boolean;
  label?: string;
  /** image drawn inside the dot, such as an ability icon */
  icon?: string;
}

export interface Layer {
  id: string;
  kind: "dots" | "heat";
  points: Pt[];
  color: string;
  /** heat palette: low->high */
  palette?: [string, string, string];
  opacity?: number;
}

export interface Line {
  a: [number, number];
  b: [number, number];
  color: string;
  dashed?: boolean;
  width?: number;
  arrow?: boolean;
}

const HEAT_DEFAULT: [string, string, string] = ["#0C4A6E", "#38BDF8", "#E0F2FE"];

function hexToRgb(h: string) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function HeatCanvas({ layer }: { layer: Layer }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const S = 360;
    c.width = S;
    c.height = S;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, S, S);
    const rad = Math.max(7, Math.min(16, 900 / Math.sqrt(layer.points.length + 1)));
    for (const p of layer.points) {
      const g = ctx.createRadialGradient(p.u * S, p.v * S, 0, p.u * S, p.v * S, rad);
      g.addColorStop(0, "rgba(0,0,0,0.16)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(p.u * S - rad, p.v * S - rad, rad * 2, rad * 2);
    }
    const img = ctx.getImageData(0, 0, S, S);
    const pal = (layer.palette ?? HEAT_DEFAULT).map(hexToRgb);
    let max = 0;
    for (let i = 3; i < img.data.length; i += 4) max = Math.max(max, img.data[i]);
    max = max || 1;
    for (let i = 0; i < img.data.length; i += 4) {
      const a = img.data[i + 3] / max;
      if (a <= 0.02) {
        img.data[i + 3] = 0;
        continue;
      }
      const t = Math.min(1, a);
      const [c0, c1] = t < 0.5 ? [pal[0], pal[1]] : [pal[1], pal[2]];
      const k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      img.data[i] = c0[0] + (c1[0] - c0[0]) * k;
      img.data[i + 1] = c0[1] + (c1[1] - c0[1]) * k;
      img.data[i + 2] = c0[2] + (c1[2] - c0[2]) * k;
      img.data[i + 3] = Math.min(235, 70 + 185 * t);
    }
    ctx.putImageData(img, 0, 0);
  }, [layer]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" style={{ opacity: layer.opacity ?? 0.85, filter: "blur(1.5px)" }} />;
}

/** Four thin corner brackets that frame a map like a HUD. */
export function HudCorners() {
  const c = "pointer-events-none absolute h-5 w-5 border-sky-400";
  return (
    <span aria-hidden>
      <span className={`${c} left-2 top-2 rounded-tl-md border-l-2 border-t-2`} />
      <span className={`${c} right-2 top-2 rounded-tr-md border-r-2 border-t-2`} />
      <span className={`${c} bottom-2 left-2 rounded-bl-md border-b-2 border-l-2`} />
      <span className={`${c} bottom-2 right-2 rounded-br-md border-b-2 border-r-2`} />
    </span>
  );
}

const MapGlow = () => <span aria-hidden className="pointer-events-none absolute inset-[7%] rounded-full border border-sky-300/25 shadow-[0_0_80px_rgba(56,189,248,.18),inset_0_0_60px_rgba(56,189,248,.12)]" />;

/** The frame a map sits in, for views that turn the map inside it (use with a `bare` MapCanvas). */
export function MapFrame({ children }: { children: ReactNode }) {
  return (
    <div className="map-glow absolute inset-0 overflow-hidden rounded-2xl">
      <MapGlow />
      {children}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl border border-edge" />
      <HudCorners />
    </div>
  );
}

export function MapCanvas({
  map,
  layers = [],
  lines = [],
  className = "",
  showSites = true,
  callouts = false,
  dark = false,
  bare = false,
  children,
}: {
  map: string;
  layers?: Layer[];
  lines?: Line[];
  className?: string;
  showSites?: boolean;
  dark?: boolean;
  /** only the map itself, no frame or background */
  bare?: boolean;
  /** draw the named callouts (A Main, Mid Courtyard, ...) */
  callouts?: boolean;
  /** extra SVG drawn on top, in a 1000 x 1000 box */
  children?: ReactNode;
}) {
  const { data: meta, error } = useMapMeta(map);
  return (
    <div className={`relative aspect-square w-full ${bare ? "" : `overflow-hidden rounded-2xl border border-edge ${dark ? "bg-slate-900" : "map-glow"}`} ${className}`}>
      {!dark && !bare && <MapGlow />}
      {/* the colour and glow go on a wrapper, so they follow the picture after route lines are masked out */}
      <span className="pointer-events-none absolute inset-0 [filter:sepia(1)_hue-rotate(168deg)_saturate(2.2)_brightness(.8)_drop-shadow(0_0_10px_rgba(56,189,248,.35))]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mapImage(map)} alt={`${map} minimap`} className="absolute inset-0 h-full w-full select-none" style={{ maskImage: meta?.official ? routeMask(map) : undefined, maskSize: "100% 100%" }} draggable={false} />
      </span>
      {error && <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">No map layout for {map}</div>}
      {layers
        .filter((l) => l.kind === "heat" && l.points.length)
        .map((l) => (
          <HeatCanvas key={l.id + l.points.length} layer={l} />
        ))}
      <svg viewBox="0 0 1000 1000" className="absolute inset-0 h-full w-full">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="context-stroke" />
          </marker>
        </defs>
        {showSites &&
          meta?.sites.map((s) => (
            <g key={s.name}>
              <text x={s.u * 1000} y={s.v * 1000 + 14} textAnchor="middle" fontSize="44" fontWeight="700" fill="#F1F5F9" opacity="0.55" fontFamily="var(--font-display)">
                {s.name}
              </text>
            </g>
          ))}
        {meta && callouts &&
          meta.callouts
            ?.filter((c) => !c.name.endsWith("Spawn") && !/^[ABC] Site$/.test(c.name))
            .map((c) => (
              <text key={c.name} x={c.u * 1000} y={c.v * 1000} textAnchor="middle" fontSize="15" fontWeight="600" fill="#CBD5E1" opacity="0.75" stroke="#0B1120" strokeWidth="4" paintOrder="stroke" fontFamily="var(--font-inter)">
                {c.name}
              </text>
            ))}
        {meta && showSites && (
          <>
            <text x={meta.spawn.attacker[0] * 1000} y={meta.spawn.attacker[1] * 1000 + 6} textAnchor="middle" fontSize="18" fontWeight="700" fill="#94A3B8" opacity="0.85" stroke="#0B1120" strokeWidth="4" paintOrder="stroke">
              ATK SPAWN
            </text>
            <text x={meta.spawn.defender[0] * 1000} y={meta.spawn.defender[1] * 1000 + 6} textAnchor="middle" fontSize="18" fontWeight="700" fill="#94A3B8" opacity="0.85" stroke="#0B1120" strokeWidth="4" paintOrder="stroke">
              DEF SPAWN
            </text>
          </>
        )}
        {lines.map((l, i) => (
          <line
            key={i}
            x1={l.a[0] * 1000}
            y1={l.a[1] * 1000}
            x2={l.b[0] * 1000}
            y2={l.b[1] * 1000}
            stroke={l.color}
            strokeWidth={l.width ?? 3}
            strokeDasharray={l.dashed ? "8 6" : undefined}
            markerEnd={l.arrow ? "url(#arr)" : undefined}
            opacity={0.85}
          />
        ))}
        {layers
          .filter((l) => l.kind === "dots")
          .map((l) => (
            <g key={l.id} opacity={l.opacity ?? 0.9}>
              {l.points.map((p, i) => (
                <g key={i}>
                  <circle
                    cx={p.u * 1000}
                    cy={p.v * 1000}
                    r={p.r ?? 7}
                    fill={p.ring ? "#0B1120" : p.color ?? l.color}
                    stroke={p.ring ? p.color ?? l.color : "#0B1120"}
                    strokeWidth={p.ring ? 4 : 1.5}
                  >
                    {p.title && <title>{p.title}</title>}
                  </circle>
                  {p.icon && (
                    <image href={p.icon} x={p.u * 1000 - (p.r ?? 7) * 0.72} y={p.v * 1000 - (p.r ?? 7) * 0.72} width={(p.r ?? 7) * 1.44} height={(p.r ?? 7) * 1.44} style={{ pointerEvents: "none" }} />
                  )}
                  {p.label && (
                    <text x={p.u * 1000} y={p.v * 1000 - (p.r ?? 7) - 6} textAnchor="middle" fontSize="20" fontWeight="700" fill="#F1F5F9" stroke="#0B1120" strokeWidth="5" paintOrder="stroke">
                      {p.label}
                    </text>
                  )}
                </g>
              ))}
            </g>
          ))}
        {children}
      </svg>
      {!bare && <HudCorners />}
    </div>
  );
}
