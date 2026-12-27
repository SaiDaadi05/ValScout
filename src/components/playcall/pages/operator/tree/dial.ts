import { arc as d3arc } from "d3";
import { clock } from "@/lib/playcall/math";
import type { TreeRound } from "@/lib/operator/tree/types";
import type { Ctx } from "./art";
import { font } from "./assets";
import { clockState } from "./clock";
import { BG, INK, OPP, OUR, rose, steel } from "./colors";

/** Seconds a full turn stands for: the round clock, or longer when the spike went down late. */
export const turn = (r: TreeRound) => Math.max(100, r.dur + 1);
export const angle = (r: TreeRound, t: number) => (Math.min(t, turn(r)) / turn(r)) * 2 * Math.PI;
const arc = d3arc<{ a0: number; a1: number; r0: number; r1: number }>().startAngle((d) => d.a0).endAngle((d) => d.a1).innerRadius((d) => d.r0).outerRadius((d) => d.r1);

/** The round clock around the big map: how long the Operator lived, every kill, the plant, and the hand. */
export function drawRing(ctx: Ctx, r: TreeRound, x: number, y: number, R: number) {
  const t = clockState.t;
  const ring = Math.max(5, Math.min(11, R * 0.032));
  ctx.save();
  ctx.translate(x, y);
  const seg = (a0: number, a1: number, color: string, r0 = R - ring, r1 = R) => {
    ctx.beginPath();
    arc.context(ctx)({ a0, a1, r0, r1 });
    ctx.fillStyle = color;
    ctx.fill();
  };
  seg(0, 2 * Math.PI, "rgba(75,97,135,.28)");
  seg(0, angle(r, r.dur), "rgba(75,97,135,.4)");
  seg(0, angle(r, r.lost ?? r.dur), rose(0.42));
  seg(0, Math.min(angle(r, t), angle(r, r.lost ?? r.dur)), OPP);
  // every ten seconds, and what happened
  const at = (s: number, d: number): [number, number] => [Math.sin(angle(r, s)) * d, -Math.cos(angle(r, s)) * d];
  ctx.strokeStyle = steel(0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let s = 0; s < turn(r); s += 10) {
    ctx.moveTo(...at(s, R + 3));
    ctx.lineTo(...at(s, R + 7));
  }
  ctx.stroke();
  if (R > 170) {
    ctx.font = font(500, 11, true);
    ctx.fillStyle = steel(0.95);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const s of [20, 40, 60, 80]) if (!r.plant || s < r.plant - 4) ctx.fillText(clock(s), ...at(s, R + 24));
  }
  if (r.plant !== null) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(...at(r.plant, R - ring - 2));
    ctx.lineTo(...at(r.plant, R + 12));
    ctx.stroke();
    if (R > 170) {
      ctx.font = font(650, 11);
      ctx.fillStyle = INK;
      ctx.fillText(`Plant ${r.site ?? ""}`.trim(), ...at(r.plant, R + 28));
    }
  }
  for (const k of r.K) {
    const [px, py] = at(k[0], R - ring / 2);
    const mine = k[1] < 5;
    ctx.beginPath();
    ctx.arc(px, py, k[7] && mine ? ring * 0.8 : ring * 0.42, 0, 7);
    ctx.fillStyle = k[7] && mine ? "#fff" : mine ? "#FFD3DA" : OUR;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = BG;
    ctx.stroke();
  }
  // the hand
  const [hx, hy] = at(t, R - ring / 2);
  ctx.beginPath();
  ctx.arc(hx, hy, ring * 1.35, 0, 7);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = BG;
  ctx.stroke();
  ctx.restore();
}
