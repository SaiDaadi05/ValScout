"use client";

import { usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { useMatch } from "@/components/MatchContext";
import { useFrame } from "../PlaycallContext";

/** What the pages of rounds were showing, so a look at one round or another page and back lands on the same dots. Gone with the tab. */
const kept = new Map<string, unknown>();

/** The page starts over the next time it opens. */
export function forget(href: string) {
  for (const key of kept.keys()) if (key.startsWith(`${href}|`)) kept.delete(key);
}

/** State that outlives its page, one for each matchup, map and side. */
export function useKept<T>(name: string, start: () => T) {
  const path = usePathname();
  const { usId, themId } = useMatch();
  const { map, side } = useFrame();
  const key = [path, usId, themId, map, side, name].join("|");
  const [value, set] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : start()));
  const keep = useCallback(
    (next: T) => {
      kept.set(key, next);
      set(next);
    },
    [key],
  );
  return [value, keep] as const;
}
