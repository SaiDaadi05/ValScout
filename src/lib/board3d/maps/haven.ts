/**
 * Haven: floor heights per callout for the 3D board (estimated from gameplay knowledge, not measured).
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  elevations: {
    "A Sewer": { y: -1.5, conf: "low", note: "about 1.5 m below the A Lobby floor" },
    "A Tower": { y: 2.5, conf: "low" },
    "C Garage": { y: 1.5, conf: "low" },
    "Defender Spawn": { y: 1, conf: "low" },
    "Mid Window": { y: 1, conf: "low" },
  },
  detail: { refs: [], open: ["every floor height; ramps between areas are blended over about 5 m and are not where the real stairs are"] },
};
