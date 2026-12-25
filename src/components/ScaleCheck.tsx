"use client";

import { MAP_BOX, MapTransform, UU_PER_METER, metersToScreenPx, type Vec2, type Viewport } from "@/lib/mapTransform";
import { useMapMeta } from "@/lib/useData";

/** A measured line between two world points (game units). */
export interface Measure {
  a: Vec2;
  b: Vec2;
}

const NICE = [0.5, 1, 2, 5, 10, 20, 25, 50, 100];

/** A scale bar in real meters, sized from the map's transform and the current zoom. */
export function ScaleBar({ tf, vp }: { tf: MapTransform; vp: Viewport }) {
  const pxPerM = metersToScreenPx(tf, vp, 1);
  const m = NICE.find((n) => n * pxPerM >= 70) ?? NICE[NICE.length - 1];
  const w = m * pxPerM;
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-[#0B1120]/80 px-2 py-1 text-[0.6875rem] font-semibold text-slate-200" title={tf.uniform ? undefined : "This map's scale differs by direction: the bar is measured along the world's x axis"}>
      <div className="h-1.5 border-x-2 border-b-2 border-slate-200" style={{ width: w }} />
      <span>{m} m</span>
    </div>
  );
}

/** Lines every `spacingM` meters in world space, drawn through the same transform as the abilities. */
function Grid({ tf, spacingM, zoom }: { tf: MapTransform; spacingM: number; zoom: number }) {
  const corners = ([[0, 0], [1, 0], [0, 1], [1, 1]] as Vec2[]).map((p) => tf.mapToWorld(p));
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const step = spacingM * UU_PER_METER;
  const x0 = Math.floor(Math.min(...xs) / step) * step;
  const x1 = Math.ceil(Math.max(...xs) / step) * step;
  const y0 = Math.floor(Math.min(...ys) / step) * step;
  const y1 = Math.ceil(Math.max(...ys) / step) * step;
  const lines = [];
  for (let x = x0; x <= x1 && lines.length < 600; x += step)
    lines.push(<line key={`x${x}`} x1={x} y1={y0} x2={x} y2={y1} stroke={x === 0 ? "#FACC15" : "#94A3B8"} strokeOpacity={x === 0 ? 0.6 : 0.22} strokeWidth={1} style={{ vectorEffect: "non-scaling-stroke" }} />);
  for (let y = y0; y <= y1 && lines.length < 1200; y += step)
    lines.push(<line key={`y${y}`} x1={x0} y1={y} x2={x1} y2={y} stroke={y === 0 ? "#FACC15" : "#94A3B8"} strokeOpacity={y === 0 ? 0.6 : 0.22} strokeWidth={1} style={{ vectorEffect: "non-scaling-stroke" }} />);
  const [ox, oy] = tf.worldToBox([0, 0]);
  return (
    <g style={{ pointerEvents: "none" }}>
      <g transform={tf.svgMatrix()}>{lines}</g>
      {ox > 0 && ox < MAP_BOX && oy > 0 && oy < MAP_BOX && (
        <text x={ox + 4 / zoom} y={oy - 4 / zoom} fontSize={11 / zoom} fill="#FACC15" stroke="#0B1120" strokeWidth={3 / zoom} paintOrder="stroke">
          world origin
        </text>
      )}
    </g>
  );
}

function MeasureLine({ tf, m, zoom }: { tf: MapTransform; m: Measure | null; zoom: number }) {
  if (!m) return null;
  const a = tf.worldToBox(m.a);
  const b = tf.worldToBox(m.b);
  const d = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) / UU_PER_METER;
  return (
    <g style={{ pointerEvents: "none" }}>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#FACC15" strokeWidth={2.5 / zoom} />
      <circle cx={a[0]} cy={a[1]} r={4 / zoom} fill="#FACC15" />
      <circle cx={b[0]} cy={b[1]} r={4 / zoom} fill="#FACC15" />
      <text x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 8 / zoom} textAnchor="middle" fontSize={15 / zoom} fontWeight={800} fill="#FDE68A" stroke="#0B1120" strokeWidth={4 / zoom} paintOrder="stroke">
        {d.toFixed(2)} m
      </text>
    </g>
  );
}

const f = (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : "–");

/** The numbers behind the map: its transform, the cursor in every space, the last measurement. */
function Panel({ tf, map, vp, hover, gridM, setGridM, measure, clearMeasure }: { tf: MapTransform; map: string; vp: Viewport; hover: Vec2 | null; gridM: number; setGridM: (m: number) => void; measure: Measure | null; clearMeasure: () => void }) {
  const { data: meta } = useMapMeta(map);
  const uv = hover ? tf.worldToMap(hover) : null;
  const d = measure ? Math.hypot(measure.b[0] - measure.a[0], measure.b[1] - measure.a[1]) / UU_PER_METER : null;
  const t = tf.toMap;
  return (
    <div className="grid gap-x-6 gap-y-1 rounded-lg bg-canvas px-3 py-2.5 text-[0.75rem] text-slate-600 sm:grid-cols-2">
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-slate-800">Map transform ({meta?.official ? "official minimap, valorant-api" : "fallback density map"})</span>
        {meta?.api && (
          <span className="tabular-nums">
            u₀ = y·{meta.api.xm.toExponential(4)} + {f(meta.api.xa, 4)}, v₀ = x·{meta.api.ym.toExponential(4)} + {f(meta.api.ya, 4)}
          </span>
        )}
        <span className="tabular-nums">quarter turns {meta?.rot ?? 0} · matrix [{[t.a, t.b, t.c, t.d].map((n) => n.toExponential(3)).join(", ")}]</span>
        <span className="tabular-nums">
          {f(tf.mapSideMeters(), 1)} m across the image · {tf.uniform ? `${f(tf.mapUnitsPerMeter() * MAP_BOX, 3)} box units per m` : "scale differs by direction"} · {tf.mirrored ? "mirrored" : "not mirrored"}
        </span>
        <span className="tabular-nums">zoom {f(vp.zoom)} · {f(metersToScreenPx(tf, vp, 1), 2)} screen px per m · 100 game units = 1 m</span>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-slate-800">Cursor</span>
        {hover && uv ? (
          <>
            <span className="tabular-nums">world x {f(hover[0] / UU_PER_METER)} m, y {f(hover[1] / UU_PER_METER)} m ({Math.round(hover[0])}, {Math.round(hover[1])} units)</span>
            <span className="tabular-nums">map u {f(uv[0], 4)}, v {f(uv[1], 4)}</span>
          </>
        ) : (
          <span>Move over the map.</span>
        )}
        <span className="mt-1 flex items-center gap-2">
          Grid every
          {[1, 5, 10, 25].map((m) => (
            <button key={m} onClick={() => setGridM(m)} className={`rounded px-1.5 ${gridM === m ? "bg-sky-400 text-[#0B1120]" : "bg-slate-100"}`}>
              {m} m
            </button>
          ))}
        </span>
        <span>
          Measure: pick the Measure tool and drag on the map.
          {d !== null && (
            <>
              {" "}Last: <b className="tabular-nums text-slate-800">{d.toFixed(2)} m</b>{" "}
              <button onClick={clearMeasure} className="underline">
                clear
              </button>
            </>
          )}
        </span>
      </div>
    </div>
  );
}

export const ScaleCheck = { Grid, MeasureLine, Panel };
