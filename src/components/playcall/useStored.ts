"use client";

import { useCallback, useEffect, useState } from "react";

function read<T extends object>(key: string, empty: T): T {
  try {
    const s = window.localStorage.getItem(key);
    if (s) return { ...empty, ...(JSON.parse(s) as T) };
  } catch {
    // storage blocked or broken: start empty
  }
  return empty;
}

/** Something the staff made for one matchup, kept on this device under a key. `empty` has to stay the same object. */
export function useStored<T extends object>(key: string, empty: T) {
  const [state, setState] = useState<{ key: string; value: T }>({ key: "", value: empty });
  const value = state.key === key ? state.value : null;
  useEffect(() => {
    if (value) return;
    const id = window.setTimeout(() => setState({ key, value: read(key, empty) }), 0);
    return () => window.clearTimeout(id);
  }, [key, value, empty]);
  const update = useCallback(
    (f: (s: T) => T) =>
      setState((s) => {
        const next = f(s.key === key ? s.value : read(key, empty));
        try {
          window.localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // storage blocked: the change lasts until the page is closed
        }
        return { key, value: next };
      }),
    [key, empty],
  );
  return [value ?? empty, update] as const;
}
