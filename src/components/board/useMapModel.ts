"use client";

import { useEffect, useState } from "react";
import { buildModel, type Callout } from "@/lib/board3d/geometry";
import { mapConfig3D } from "@/lib/board3d/mapRegistry";
import type { MapModel } from "@/lib/board3d/types";
import { mapImage } from "@/lib/useData";

/**
 * Builds the selected map's 3D model from its minimap, once per map per page load. Only the map
 * being viewed is built; nothing is fetched for other maps.
 */
const models = new Map<string, Promise<MapModel>>();

function load(map: string, side: number, callouts: Callout[]): Promise<MapModel> {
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
        const data = ctx.getImageData(0, 0, S, S).data;
        resolve(buildModel({ data, w: S, h: S }, side, mapConfig3D(map), callouts));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error(`No minimap for ${map}`));
    img.src = mapImage(map);
  });
}

export function useMapModel(map: string, side: number | null, callouts: Callout[] | undefined): { model: MapModel | null; error: string | null } {
  const [st, setSt] = useState<{ key: string; model: MapModel | null; error: string | null }>({ key: "", model: null, error: null });
  const key = `${map}|${side}`;
  useEffect(() => {
    if (!side || !callouts) return;
    let live = true;
    if (!models.has(key)) {
      models.set(key, load(map, side, callouts));
      // keep the current and the previous map only, so switching maps doesn't pile up memory
      while (models.size > 2) models.delete(models.keys().next().value!);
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
  }, [key, map, side, callouts]);
  return st.key === key ? { model: st.model, error: st.error } : { model: null, error: null };
}
