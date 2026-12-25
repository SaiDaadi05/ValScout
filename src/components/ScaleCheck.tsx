"use client";

import { MAP_BOX, MapTransform, UU_PER_METER, type Vec2 } from "@/lib/mapTransform";
import { useMapMeta } from "@/lib/useData";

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

const f = (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : "–");

/** The numbers behind the map: its transform and the cursor in every space. */
function Panel({ tf, map, zoom, pxPerM, hover, gridM, setGridM }: { tf: MapTransform; map: string; zoom: number; pxPerM: number; hover: Vec2 | null; gridM: number; setGridM: (m: number) => void }) {
  const { data: meta } = useMapMeta(map);
  const uv = hover ? tf.worldToMap(hover) : null;
  const t = tf.toMap;
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-[#0B1120]/95 px-3 py-2.5 text-[0.75rem] text-slate-600">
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
        <span className="tabular-nums">zoom {f(zoom)} · {f(pxPerM, 2)} screen px per m · 100 game units = 1 m</span>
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
            <button key={m} onClick={() => setGridM(m)} style={{ padding: "0 6px" }} className={`rounded ${gridM === m ? "bg-sky-400 text-[#0B1120]" : "bg-slate-100"}`}>
              {m} m
            </button>
          ))}
        </span>
      </div>
    </div>
  );
}

export const ScaleCheck = { Grid, Panel };
