import { Handle, Position } from "@xyflow/react";
import { AnimatePresence, motion } from "motion/react";
import { memo, type CSSProperties, type ReactNode } from "react";
import { enclose, mapOf } from "./assets";
import { FLOOR, WALL } from "./colors";
import type { LabelSpec } from "./director";
import { SIZE, useSide } from "./labels";
import { INSET } from "./live";

/** Where threads are tied on: the middle of the node. Every connection draws its own way from there. */
export const Pins = memo(function Pins() {
  return (
    <>
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
      <Handle type="target" position={Position.Top} isConnectable={false} />
    </>
  );
});

/** Everything a node draws lives in a circle of radius 100. The wrapper scales it to the size the layout gave it. */
export const Orb = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <svg className={`orb ${className}`} viewBox="-100 -100 200 200" aria-hidden>
    {children}
  </svg>
);

/** A label keeps its size on screen at every zoom, and shows only when it has room. */
export const Label = memo(function Label({ id, spec }: { id: string; spec: LabelSpec }) {
  const at = useSide(id);
  const z = SIZE[spec.size ?? "m"];
  return (
    <AnimatePresence>
      {at && (
        <motion.div key={at} className={`label at-${at}`} style={{ "--gap": `${spec.gap ?? 8}px`, "--out": `${spec.out ?? 0}px` } as CSSProperties} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.35, delay: 0.12 }}>
          <div>
            <b style={{ fontSize: `calc(${z.t}px * var(--ui))`, fontWeight: z.w }}>{spec.title}</b>
            {spec.sub && <span style={{ fontSize: `calc(${z.s}px * var(--ui))` }}>{spec.sub}</span>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

/** A minimap in a node: outline only when small, every wall when there is room. */
export const MapArt = memo(function MapArt({ map, full }: { map: string; full: boolean }) {
  const e = enclose(map);
  const k = INSET / e.r;
  const { shape, sites } = mapOf(map);
  return (
    <g transform={`translate(${-e.x * k} ${-e.y * k}) scale(${k})`}>
      {full ? (
        <>
          <path d={shape.floor} fillRule="evenodd" fill={FLOOR} />
          <path d={shape.walls} fillRule="evenodd" fill={WALL} />
        </>
      ) : (
        <path d={shape.rough} fillRule="evenodd" fill={FLOOR} stroke={WALL} strokeWidth={6} strokeOpacity={0.7} strokeLinejoin="round" />
      )}
      {full &&
        sites.map((s) => (
          <text key={s.name} x={s.u} y={s.v} className="site">
            {s.name}
          </text>
        ))}
    </g>
  );
});
