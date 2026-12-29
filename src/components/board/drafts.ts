"use client";

import type { P } from "@/lib/plan/geo";
import { Store } from "./store";

/** What a dragged thing lines up with, in the map box. */
export const guides = new Store<{ x?: number; y?: number; to?: P } | null>(null);
/** The box drawn by Shift and drag, and lines, shapes and runs that are not finished yet. */
export const draft = new Store<{ kind: "select" | "line" | "zone" | "circle" | "box" | "run"; pts: P[] } | null>(null);
