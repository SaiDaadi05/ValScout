"use client";

import { useSyncExternalStore } from "react";

/** A value outside React that components can watch a part of, so a clock running at 60 frames only redraws what shows the clock. */
export class Store<T> {
  private subs = new Set<() => void>();
  constructor(private value: T) {}
  get = () => this.value;
  set = (next: T | ((v: T) => T)) => {
    const v = typeof next === "function" ? (next as (v: T) => T)(this.value) : next;
    if (Object.is(v, this.value)) return;
    this.value = v;
    for (const f of [...this.subs]) f();
  };
  patch = (p: Partial<T>) => this.set((v) => ({ ...v, ...p }));
  watch = (f: () => void) => {
    this.subs.add(f);
    return () => {
      this.subs.delete(f);
    };
  };
}
/** The part of a store a component needs. `pick` must hand back the same value while nothing it reads changed. */
export function useStore<T, S>(s: Store<T>, pick: (v: T) => S): S {
  const get = () => pick(s.get());
  return useSyncExternalStore(s.watch, get, get);
}
