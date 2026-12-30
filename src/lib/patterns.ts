import type { Finding, TeamPatterns } from "./types";

/** Files below this version were written without a range (VERSION in pipeline/patterns.py), so nothing in them can be trusted. */
export const PATTERNS_VERSION = 2;

/** Whether a patterns file was written under the current evidence rule. Older ones have to be built again. */
export const isCurrent = (p: Pick<TeamPatterns, "version">) => p.version >= PATTERNS_VERSION;

/** The one check for a finding, on the page and in Ask AI: its 90% range leaves out what it is compared with. */
export const isClear = (f: Pick<Finding, "lo" | "hi" | "base">) => f.base < f.lo || f.base > f.hi;
