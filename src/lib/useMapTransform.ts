"use client";

import { useMemo } from "react";
import { useMapMeta } from "./useData";
import { MapTransform } from "./mapTransform";

/** The world <-> map transform for a map, once its layout has loaded. */
export function useMapTransform(map: string | null | undefined): MapTransform | null {
  const { data } = useMapMeta(map ?? null);
  return useMemo(() => (data ? MapTransform.fromMeta(data) : null), [data]);
}
