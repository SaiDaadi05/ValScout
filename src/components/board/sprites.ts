"use client";

import * as THREE from "three";

/**
 * Canvas-drawn textures for markers and labels. Cached per look so a board with ten agents makes
 * ten textures once, not one per frame; `disposeSpriteCache()` frees them when the 3D view closes.
 */
const cache = new Map<string, THREE.Texture>();
const images = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!images.has(src))
    images.set(
      src,
      new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      }),
    );
  return images.get(src)!;
}

function tex(canvas: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Round token: a dark disc with a team-coloured ring and the agent portrait (or ability icon)
 * inside. `onReady` fires when the picture has loaded into the texture.
 */
export function tokenTexture(src: string | null, color: string, opts: { selected?: boolean; ability?: boolean; invalid?: boolean }, onReady: () => void): THREE.Texture {
  const key = `tok|${src}|${color}|${opts.selected ? 1 : 0}|${opts.ability ? 1 : 0}|${opts.invalid ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 128;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;
  const draw = (img: HTMLImageElement | null) => {
    ctx.clearRect(0, 0, S, S);
    const ring = opts.invalid ? "#F87171" : color;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2);
    ctx.fillStyle = opts.selected ? "#F8FAFC" : "#0B1120";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - (opts.selected ? 12 : 9), 0, Math.PI * 2);
    ctx.fillStyle = opts.ability ? ring : "#0B1120";
    ctx.fill();
    ctx.lineWidth = opts.selected ? 6 : 9;
    ctx.strokeStyle = ring;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - (opts.selected ? 12 : 8), 0, Math.PI * 2);
    ctx.stroke();
    if (img) {
      ctx.save();
      ctx.beginPath();
      const r = opts.ability ? S * 0.27 : S / 2 - 15;
      ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
      ctx.clip();
      if (opts.ability) {
        // ability icons are white glyphs: draw them dark on the team colour
        ctx.filter = "brightness(0) invert(0.06)";
        ctx.drawImage(img, S / 2 - r, S / 2 - r, r * 2, r * 2);
        ctx.filter = "none";
      } else ctx.drawImage(img, S / 2 - r, S / 2 - r, r * 2, r * 2);
      ctx.restore();
    }
  };
  draw(null);
  const t = tex(c);
  cache.set(key, t);
  if (src)
    loadImage(src).then((img) => {
      draw(img);
      t.needsUpdate = true;
      onReady();
    });
  return t;
}

/** A text label with a dark outline, sized to its text. Returns the texture and its aspect (w / h). */
export function labelTexture(text: string, opts: { color?: string; size?: number; weight?: number } = {}): { tex: THREE.Texture; aspect: number } {
  const size = opts.size ?? 30;
  const key = `lbl|${text}|${opts.color}|${size}|${opts.weight}`;
  const hit = cache.get(key);
  const font = `${opts.weight ?? 600} ${size}px Inter, "Segoe UI", system-ui, sans-serif`;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font;
  const w = Math.ceil(measure.measureText(text).width) + 16;
  const h = Math.ceil(size * 1.5);
  if (hit) return { tex: hit, aspect: w / h };
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#0B1120";
  ctx.strokeText(text, w / 2, h / 2);
  ctx.fillStyle = opts.color ?? "#CBD5E1";
  ctx.fillText(text, w / 2, h / 2);
  const t = tex(c);
  cache.set(key, t);
  return { tex: t, aspect: w / h };
}

export function disposeSpriteCache() {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}
