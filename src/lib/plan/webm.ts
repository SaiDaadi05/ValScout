/** Puts encoded video frames into a WebM file, so a plan can be saved as a video without a server or a library. */
import { join } from "./pdf.ts";

export interface Frame {
  data: Uint8Array;
  /** milliseconds */
  t: number;
  key: boolean;
}
const id = (n: number): Uint8Array => {
  const out: number[] = [];
  for (let x = n; x > 0; x = Math.floor(x / 256)) out.unshift(x % 256);
  return Uint8Array.from(out);
};
/** Sizes are always written in eight bytes; files are small and it keeps this readable. */
const size = (n: number): Uint8Array => {
  const out = new Uint8Array(8);
  out[0] = 1;
  let x = n;
  for (let i = 7; i > 0; i--) {
    out[i] = x % 256;
    x = Math.floor(x / 256);
  }
  return out;
};
const el = (n: number, ...body: Uint8Array[]): Uint8Array => join([id(n), size(body.reduce((s, b) => s + b.length, 0)), ...body]);
const uint = (n: number) => (n === 0 ? new Uint8Array(1) : id(n));
const text = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const float = (x: number) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, x);
  return b;
};

export function webmOf(frames: readonly Frame[], w: number, h: number, codec: "V_VP8" | "V_VP9", length: number): Uint8Array {
  const head = el(0x1a45dfa3, el(0x4286, uint(1)), el(0x42f7, uint(1)), el(0x42f2, uint(4)), el(0x42f3, uint(8)), el(0x4282, text("webm")), el(0x4287, uint(4)), el(0x4285, uint(2)));
  const info = el(0x1549a966, el(0x2ad7b1, uint(1_000_000)), el(0x4489, float(length)), el(0x4d80, text("ValC9Scout")), el(0x5741, text("ValC9Scout")));
  const track = el(0x1654ae6b, el(0xae, el(0xd7, uint(1)), el(0x73c5, uint(1)), el(0x9c, uint(0)), el(0x86, text(codec)), el(0x83, uint(1)), el(0xe0, el(0xb0, uint(w)), el(0xba, uint(h)))));
  // a cluster a key frame, so players can jump
  const groups: Frame[][] = [];
  for (const f of frames) {
    const g = groups[groups.length - 1];
    if (!g || f.key || f.t - g[0].t > 30_000) groups.push([f]);
    else g.push(f);
  }
  const clusters = groups.map((g) =>
    el(
      0x1f43b675,
      el(0xe7, uint(Math.round(g[0].t))),
      ...g.map((f) => {
        const d = Math.round(f.t) - Math.round(g[0].t);
        return el(0xa3, Uint8Array.from([0x81, (d >> 8) & 255, d & 255, f.key ? 0x80 : 0]), f.data);
      }),
    ),
  );
  let at = info.length + track.length;
  const cues = groups.map((g, i) => {
    const c = el(0xbb, el(0xb3, uint(Math.round(g[0].t))), el(0xb7, el(0xf7, uint(1)), el(0xf1, uint(at))));
    at += clusters[i].length;
    return c;
  });
  return join([head, el(0x18538067, info, track, ...clusters, el(0x1c53bb6b, ...cues))]);
}
