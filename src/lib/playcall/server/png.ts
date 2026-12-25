import { inflateSync } from "node:zlib";

export interface Pixels {
  width: number;
  height: number;
  /** 4 bytes a pixel */
  rgba: Uint8Array;
}

/** Reads the 8-bit RGB or RGBA PNG files the pipeline writes for the maps. */
export function decodePng(file: Uint8Array): Pixels {
  const buf = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG file");
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const [depth, color, , , interlace] = buf.subarray(24, 29);
  const channels = color === 6 ? 4 : color === 2 ? 3 : 0;
  if (depth !== 8 || !channels || interlace) throw new Error(`unsupported PNG (depth ${depth}, color ${color})`);
  const parts: Buffer[] = [];
  for (let at = 8; at < buf.length;) {
    const len = buf.readUInt32BE(at);
    if (buf.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(buf.subarray(at + 8, at + 8 + len));
    at += len + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? rows[dst + x - channels] : 0;
      const up = y ? rows[dst + x - stride] : 0;
      const corner = y && x >= channels ? rows[dst + x - stride - channels] : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const a = Math.abs(p - left);
        const b = Math.abs(p - up);
        const c = Math.abs(p - corner);
        add = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      rows[dst + x] = raw[src + x] + add;
    }
  }
  if (channels === 4) return { width, height, rgba: rows };
  const rgba = new Uint8Array(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) rgba.set(rows.subarray(i * 3, i * 3 + 3), i * 4);
  return { width, height, rgba };
}
