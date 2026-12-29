"use client";

import { useEffect, useState } from "react";
import { routeLines } from "@/lib/mapRoutes";
import { asset } from "./asset";
import { canvas } from "./heat";

/** The floor and the walls of a map as two see-through layers, so each direction can color them. */
export interface MapArt {
  map: string;
  floor: HTMLCanvasElement;
  walls: HTMLCanvasElement;
}
const SIZE = 1000;
const cache = new Map<string, Promise<MapArt>>();
const ready = new Map<string, MapArt>();

function load(map: string): Promise<MapArt> {
  const had = cache.get(map);
  if (had) return had;
  const p = (async () => {
    const img = new Image();
    img.src = asset(`maps/${map}.png`);
    await img.decode();
    const floor = canvas(SIZE);
    const walls = canvas(SIZE);
    const f = floor.getContext("2d", { willReadFrequently: true })!;
    f.drawImage(img, 0, 0, SIZE, SIZE);
    f.globalCompositeOperation = "destination-out";
    for (const line of routeLines(map)) {
      f.beginPath();
      line.forEach(([x, y], i) => (i ? f.lineTo(x, y) : f.moveTo(x, y)));
      f.fill();
    }
    f.globalCompositeOperation = "source-over";
    const a = f.getImageData(0, 0, SIZE, SIZE);
    const b = new ImageData(SIZE, SIZE);
    for (let i = 0; i < a.data.length; i += 4) {
      // walls are drawn as light lines on a dark floor
      const line = Math.max(0, Math.min(1, (a.data[i] - 50) / 60));
      b.data[i] = b.data[i + 1] = b.data[i + 2] = 255;
      b.data[i + 3] = line * a.data[i + 3];
      a.data[i] = a.data[i + 1] = a.data[i + 2] = 255;
    }
    f.putImageData(a, 0, 0);
    walls.getContext("2d")!.putImageData(b, 0, 0);
    const art = { map, floor, walls };
    ready.set(map, art);
    return art;
  })();
  p.catch(() => cache.delete(map));
  cache.set(map, p);
  return p;
}

export function useMapArt(map: string): MapArt | null {
  const [art, set] = useState<MapArt | null>(() => ready.get(map) ?? null);
  useEffect(() => {
    let live = true;
    load(map).then((a) => live && set(a), console.error);
    return () => void (live = false);
  }, [map]);
  return art?.map === map ? art : (ready.get(map) ?? null);
}

const tints = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
/** One layer in one color. */
export function tinted(layer: HTMLCanvasElement, color: string, alpha = 1): HTMLCanvasElement {
  let own = tints.get(layer);
  if (!own) tints.set(layer, (own = new Map()));
  const key = color + alpha;
  let c = own.get(key);
  if (!c) {
    c = canvas(layer.width);
    const x = c.getContext("2d")!;
    x.globalAlpha = alpha;
    x.drawImage(layer, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "source-in";
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    own.set(key, c);
  }
  return c;
}
