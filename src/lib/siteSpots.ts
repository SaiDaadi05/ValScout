/**
 * The official callout list puts some site names well off the site itself: Sunset's B sits on the edge
 * of the map. These are the middles of the sites where that happens, 0 to 1 across the map picture.
 */
const MIDDLE: Record<string, Record<string, [number, number]>> = {
  abyss: { B: [0.05, 0.43] },
  ascent: { B: [0.12, 0.3] },
  breeze: { B: [0.12, 0.32] },
  corrode: { B: [0.24, 0.41] },
  icebox: { A: [0.85, 0.32], B: [0.21, 0.48] },
  pearl: { A: [0.82, 0.34], B: [0.16, 0.41] },
  split: { A: [0.9, 0.3] },
  sunset: { A: [0.77, 0.33], B: [0.14, 0.46] },
};

/** Moves a map's sites, or the callouts named after them, to the middle of the site. */
export function onSite<T extends { name: string; u: number; v: number }>(map: string, spots: T[]): T[] {
  const fix = MIDDLE[map];
  if (!fix) return spots;
  return spots.map((s) => {
    const at = fix[s.name.replace(/ Site$/, "")];
    return at ? { ...s, u: at[0], v: at[1] } : s;
  });
}
