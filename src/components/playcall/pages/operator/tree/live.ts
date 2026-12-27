import { useSyncExternalStore } from "react";
import type { Director, Geo } from "./director";
import { enclose } from "./assets";

/** The canvas that is open, for edges, tooltips and pictures that need to know where a node is right now. */
export const live: { dir: Director | null; host: HTMLElement | null } = { dir: null, host: null };
export const geoOf = (id: string): Geo | undefined => live.dir?.geo.get(id);

/** Room a map keeps inside its circle, in hundredths of the radius. */
export const INSET = 95;
/** A spot of a map in the hundred units of its node. */
export function spotIn(map: string, u: number, v: number): [number, number] {
  const e = enclose(map);
  const k = INSET / e.r;
  return [(u - e.x) * k, (v - e.y) * k];
}
/** The same in world units, for a map node of radius r. */
export function spotAt(map: string, g: { x: number; y: number; r: number }, u: number, v: number): [number, number] {
  const [x, y] = spotIn(map, u, v);
  return [g.x + (x * g.r) / 100, g.y + (y * g.r) / 100];
}

// the picture came to rest, or the zoom changed for good
const rests = new Set<() => void>();
let rest = 0;
export const settle = () => {
  rest++;
  rests.forEach((f) => f());
};
export const useRest = () =>
  useSyncExternalStore(
    (f) => {
      rests.add(f);
      return () => void rests.delete(f);
    },
    () => rest,
  );
