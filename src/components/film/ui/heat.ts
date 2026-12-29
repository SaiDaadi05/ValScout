import { HEAT, type HeatPoint } from "@/lib/playcall/heat";
import { clamp } from "@/lib/playcall/math";

/** One layer of color on the map: a heat map, the area that holds most rounds, or the difference between two groups. */
export interface HeatLayer {
  a?: Float32Array;
  /** compared with */
  b?: Float32Array;
  points?: HeatPoint[];
  sigma?: number;
  color: string;
  /** color where b is stronger */
  less?: string;
  /** flat steps that hold 50% and 80% of the rounds: a shape with an edge, not a glow */
  bands?: boolean;
  /** color the strongest spots run into. White on dark maps, a deeper tone on light ones */
  hot?: string;
  opacity?: number;
}

export function canvas(w: number, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function paint({ a = new Float32Array(HEAT * HEAT), b, color, less = "#94A3B8", bands, hot = "#FFFFFF", opacity = 1 }: HeatLayer): HTMLCanvasElement {
  const up = rgb(color);
  if (bands) {
    const sorted = [...a].sort((x, y) => y - x);
    let half = 1;
    let most = 1;
    let total = 0;
    for (const x of sorted) {
      total += x;
      if (half === 1 && total >= 0.5) half = x;
      if (total >= 0.8) {
        most = x;
        break;
      }
    }
    const S = 300;
    const c = canvas(S);
    const x = c.getContext("2d")!;
    const im = x.createImageData(S, S);
    const v = new Float32Array(S * S);
    for (let py = 0; py < S; py++) {
      const fy = clamp((py * HEAT) / S - 0.5, 0, HEAT - 1.001);
      const y0 = Math.floor(fy);
      const wy = fy - y0;
      for (let px = 0; px < S; px++) {
        const fx = clamp((px * HEAT) / S - 0.5, 0, HEAT - 1.001);
        const x0 = Math.floor(fx);
        const wx = fx - x0;
        const i = y0 * HEAT + x0;
        v[py * S + px] = (a[i] * (1 - wx) + a[i + 1] * wx) * (1 - wy) + (a[i + HEAT] * (1 - wx) + a[i + HEAT + 1] * wx) * wy;
      }
    }
    for (let i = 0; i < S * S; i++) {
      if (v[i] < most || !v[i]) continue;
      const inner = v[i] >= half;
      const around = [v[i - 1], v[i + 1], v[i - S], v[i + S]];
      const edge = around.some((z) => z < most) || (inner && around.some((z) => z < half));
      im.data.set([up[0], up[1], up[2], (edge ? 255 : inner ? 150 : 62) * opacity], i * 4);
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  const [down, top] = [rgb(less), rgb(hot)];
  let max = 0;
  for (let i = 0; i < a.length; i++) max = Math.max(max, b ? Math.abs(a[i] - b[i]) : a[i]);
  max ||= 1;
  const c = canvas(HEAT);
  const x = c.getContext("2d")!;
  const im = x.createImageData(HEAT, HEAT);
  for (let i = 0; i < a.length; i++) {
    if (b) {
      const q = (a[i] - b[i]) / max;
      const t = Math.min(1, Math.abs(q)) ** 0.8;
      const k = q > 0 ? up : down;
      im.data.set([k[0], k[1], k[2], t < 0.14 ? 0 : t * 230 * opacity], i * 4);
    } else {
      const t = Math.min(1, a[i] / max) ** 0.5;
      const f = (Math.max(0, t - 0.72) / 0.28) * 0.5;
      im.data.set([up[0] + (top[0] - up[0]) * f, up[1] + (top[1] - up[1]) * f, up[2] + (top[2] - up[2]) * f, t < 0.06 ? 0 : t * 255 * opacity], i * 4);
    }
  }
  x.putImageData(im, 0, 0);
  return c;
}
