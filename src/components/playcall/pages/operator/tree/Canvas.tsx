import { memo, useEffect, useRef } from "react";
import type { TreeRound } from "@/lib/operator/tree/types";
import { drawGhosts, drawMoment, fit, whenPictures, type Ctx } from "./art";
import { clockState, onClock, pause, seek } from "./clock";
import { OUR } from "./colors";
import { drawRing, turn } from "./dial";
import { INSET, live, useRest } from "./live";
import { get, glow, useStore } from "./store";

/** What plays on a map: one round inside its clock, or the Operator of many rounds at once. */
export type Show = { kind: "dial"; rounds: TreeRound[]; abilities: string[] } | { kind: "ghosts"; rounds: TreeRound[]; ids: string[] };

// the dial needs room around the map for its marks
const REACH = { dial: 122, ghosts: 100 };

export const Canvas = memo(function Canvas({ id, map, show, R }: { id: string; map: string; show: Show; R: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pinned = useStore((s) => s.pinned);
  const hot = useStore((s) => (show.kind === "ghosts" ? s.hot : null));
  useRest();
  const reach = REACH[show.kind];
  const dir = live.dir;
  const zoom = dir ? (dir.flying ? dir.fitted : dir.view.zoom) : 1;
  const px = Math.max(80, R * zoom);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.min(3200, Math.round(((2 * reach) / 100) * px * dpr));
  // drawn as on a normal screen, then blown up with the rest of the app
  const ui = dir?.ui ?? 1;
  const half = size / dpr / ui / 2;
  const at = (half * 100) / reach;

  useEffect(() => {
    const ctx = ref.current!.getContext("2d") as Ctx;
    const p = fit(map, half, half, (at * INSET) / 100);
    const pin = pinned ? get().byId.get(pinned)?.round : null;
    let queued = 0;
    const draw = () => {
      queued = 0;
      ctx.setTransform(dpr * ui, 0, 0, dpr * ui, 0, 0);
      ctx.clearRect(0, 0, half * 2, half * 2);
      const t = clockState.t;
      if (show.kind === "ghosts") {
        drawGhosts(ctx, show.rounds, t, p, Math.max(4.5, Math.min(7, at * 0.02)), (r) => glow(hot, show.ids[show.rounds.indexOf(r)]));
        return;
      }
      const r = show.rounds[0];
      ctx.save();
      ctx.beginPath();
      ctx.arc(half, half, at * 0.945, 0, 7);
      ctx.clip();
      drawMoment(ctx, r, show.abilities, t, p, { size: Math.max(7.5, Math.min(15, at * 0.043)), names: at > 200 });
      if (pin) drawGhosts(ctx, [pin], t, p, 6, () => 0.85, OUR);
      ctx.restore();
      drawRing(ctx, r, half, half, at);
    };
    const ask = () => {
      queued ||= requestAnimationFrame(draw);
    };
    draw();
    const off = [onClock(ask), whenPictures(ask)];
    return () => {
      off.forEach((f) => f());
      cancelAnimationFrame(queued);
    };
  }, [map, show, half, at, dpr, ui, pinned, hot]);

  // the ring is a slider
  const drag = (e: React.PointerEvent) => {
    const g = dir?.geo.get(id);
    const box = live.host?.getBoundingClientRect();
    if (!g || !box || !dir) return;
    const r = show.rounds[0];
    const x = e.clientX - box.left - (g.x * dir.view.zoom + dir.view.x);
    const y = e.clientY - box.top - (g.y * dir.view.zoom + dir.view.y);
    let a = Math.atan2(x, -y);
    if (a < 0) a += 2 * Math.PI;
    const t = (a / (2 * Math.PI)) * turn(r);
    // no jump across the top
    if (e.type === "pointermove" && Math.abs(t - clockState.t) > turn(r) * 0.6) return seek(clockState.t > turn(r) / 2 ? clockState.end : 0);
    seek(t);
  };
  return (
    <>
      <canvas ref={ref} width={size} height={size} className="show" style={{ width: reach * 2, height: reach * 2, margin: -reach }} />
      {show.kind === "dial" && (
        <svg className="orb ringgrab nopan" viewBox="-100 -100 200 200">
          <circle
            r={99}
            fill="none"
            stroke="transparent"
            strokeWidth={13}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              pause();
              drag(e);
            }}
            // letting go of the ring is not a click on the map
            onClick={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e)}
          />
        </svg>
      )}
    </>
  );
});
