/**
 * What a point can see on a MapModel: a viewshed over the height field.
 *
 * Rays fan out across the field of view in the ground plane. Along each ray the classic horizon
 * test runs once: a spot is visible when the slope from the eye to a target standing there is at
 * least the steepest slope to anything in front of it (walls, boxes, ledges, raised floor). That
 * is exact for a height field and costs one pass per ray, so the whole fan takes a few ms.
 *
 * Simplified on purpose (shown in the UI): one floor per spot (no bridges or tunnels), no doors,
 * windows or gaps above head height, no smokes or ability walls blocking sight.
 */
import { cellOf, deckAt, floorAt, solidTopAt } from "./collision.ts";
import { VOID, type MapModel } from "./types.ts";

/** Eye height of a standing agent above the floor. Not published by Riot; an estimate. */
export const EYE_HEIGHT_M = 1.6;
/** Height of the part of an enemy that counts as "seen". Head height of a standing agent, estimated. */
export const TARGET_HEIGHT_M = 1.5;

export interface ViewOptions {
  /** map heading in degrees clockwise from up (scene -Z) */
  heading: number;
  /** field of view in degrees; 360 = all round */
  fov: number;
  /** meters; null = until something blocks it */
  range: number | null;
  eyeHeight?: number;
  targetHeight?: number;
  /** override the eye's absolute height (e.g. an agent standing on a box) */
  eyeY?: number;
  rays?: number;
}

export interface Viewshed {
  /** ground-plane rays: dir and per-sample [distance, visible] */
  rays: { dx: number; dz: number; samples: Float32Array; visible: Uint8Array }[];
  step: number;
  origin: [number, number];
  eyeY: number;
}

export function viewshed(m: MapModel, x: number, z: number, o: ViewOptions): Viewshed {
  const fov = Math.min(360, Math.max(1, o.fov));
  const nRays = o.rays ?? Math.max(48, Math.round(fov * 1.6));
  const full = fov >= 360;
  const eyeY = o.eyeY ?? floorAt(m, x, z) + (o.eyeHeight ?? EYE_HEIGHT_M);
  const tH = o.targetHeight ?? TARGET_HEIGHT_M;
  const step = m.cell / 2;
  const maxD = o.range ?? m.side * 1.5;
  const rays: Viewshed["rays"] = [];
  const startCell = cellOf(m, x, z);
  const hasDecks = (m.config.detail?.decks?.length ?? 0) > 0;
  for (let r = 0; r <= nRays; r++) {
    if (full && r === nRays) break;
    const a = ((o.heading - fov / 2 + (fov * r) / nRays) * Math.PI) / 180;
    const dx = Math.sin(a);
    const dz = -Math.cos(a);
    const count = Math.max(1, Math.floor(maxD / step));
    const samples = new Float32Array(count);
    const visible = new Uint8Array(count);
    let horizon = -Infinity;
    let k = 0;
    for (; k < count; k++) {
      const d = (k + 1) * step;
      const px = x + dx * d;
      const pz = z + dz * d;
      const i = cellOf(m, px, pz);
      if (i === null || m.kind[i] === VOID) break;
      samples[k] = d;
      let top = i === startCell ? -Infinity : solidTopAt(m, px, pz);
      const ground = floorAt(m, px, pz);
      // a target stands on the floor, or on top of a box if this cell is one
      let standY = Number.isFinite(top) && top > ground + 0.05 ? top : ground;
      // a deck below the eye works like a raised floor: targets stand on it and it hides what is under it
      // (a deck above the eye is a ceiling: it does not hide the floor under it from a viewer below)
      const deck = hasDecks ? deckAt(m, px, pz, eyeY) : null;
      if (deck !== null && deck > standY) {
        standY = deck;
        top = Math.max(top, deck);
      }
      const slope = (standY + tH - eyeY) / d;
      visible[k] = slope >= horizon ? 1 : 0;
      const block = (top - eyeY) / d;
      if (block > horizon) horizon = block;
      // tall walls ahead and nothing can rise above the eye beyond: stop early
      if (horizon > 4) {
        k++;
        break;
      }
    }
    rays.push({ dx, dz, samples: samples.subarray(0, k), visible: visible.subarray(0, k) });
  }
  return { rays, step, origin: [x, z], eyeY };
}

/** Share of sampled ground that is visible: a quick number for tests and the UI. */
export function visibleShare(v: Viewshed): number {
  let s = 0;
  let t = 0;
  for (const r of v.rays) for (let k = 0; k < r.visible.length; k++) {
    t++;
    s += r.visible[k];
  }
  return t ? s / t : 0;
}
