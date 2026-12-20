"use client";

import { useEffect, useState } from "react";
import { buildModel, type Callout } from "@/lib/board3d/geometry";
import { mapConfig3D } from "@/lib/board3d/mapRegistry";
import type { MapModel, MechState } from "@/lib/board3d/types";
import { mapImage } from "@/lib/useData";

/**
 * Builds the selected map's 3D model from its minimap, once per map per page load. Only the map
 * being viewed is built; nothing is fetched for other maps.
 */
const models = new Map<string, Promise<MapModel>>();
/** decoded minimap pixels per map, so changing a door's state rebuilds without reloading the picture */
const pixels = new Map<string, Promise<{ data: Uint8ClampedArray; S: number }>>();

function load(map: string, side: number, callouts: Callout[], mech: MechState): Promise<MapModel> {
  if (!pixels.has(map)) {
    pixels.set(map, decode(map));
    while (pixels.size > 2) pixels.delete(pixels.keys().next().value!);
  }
  return pixels.get(map)!.then(({ data, S }) => buildModel({ data, w: S, h: S }, side, mapConfig3D(map), callouts, mech));
}

function decode(map: string): Promise<{ data: Uint8ClampedArray; S: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const S = img.naturalWidth || 1000;
        const c = document.createElement("canvas");
        c.width = S;
        c.height = S;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("no 2D canvas");
        ctx.drawImage(img, 0, 0, S, S);
        resolve({ data: ctx.getImageData(0, 0, S, S).data, S });
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => {
      pixels.delete(map);
      reject(new Error(`No minimap for ${map}`));
    };
    img.src = mapImage(map);
  });
}

export function useMapModel(map: string, side: number | null, callouts: Callout[] | undefined, mech: MechState): { model: MapModel | null; error: string | null } {
  const [st, setSt] = useState<{ key: string; model: MapModel | null; error: string | null }>({ key: "", model: null, error: null });
  // mechanics only change the model on maps that have them
  const hasMech = !!mapConfig3D(map).detail?.doors?.length || !!mapConfig3D(map).detail?.panels?.length;
  const key = hasMech ? `${map}|${side}|${mech.doors}|${mech.rotation}` : `${map}|${side}`;
  useEffect(() => {
    if (!side || !callouts) return;
    let live = true;
    if (!models.has(key)) {
      models.set(key, load(map, side, callouts, mech));
      // keep a few recent builds only, so switching maps or door states doesn't pile up memory
      while (models.size > 4) models.delete(models.keys().next().value!);
    }
    models
      .get(key)!
      .then((model) => live && setSt({ key, model, error: null }))
      .catch((e: Error) => {
        models.delete(key);
        if (live) setSt({ key, model: null, error: e.message });
      });
    return () => {
      live = false;
    };
  }, [key, map, side, callouts, mech]);
  // while a door-state rebuild runs, keep showing the previous build of the same map
  const sameMap = st.key.split("|").slice(0, 2).join("|") === `${map}|${side}`;
  return st.key === key || sameMap ? { model: st.model, error: st.error } : { model: null, error: null };
}
