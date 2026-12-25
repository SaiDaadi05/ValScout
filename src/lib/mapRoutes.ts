/**
 * Drawings on an official minimap that are not part of the map: Bind's picture joins its teleporters
 * with route lines, which look like corridors and would count as floor. Outlines in the 1000-unit
 * map box; the arrows that mark each teleporter are left in.
 *
 * Also the one-way doors the picture leaves out: they are shut to anyone looking in.
 */
type Poly = [number, number][];

const ROUTES: Record<string, Poly[]> = {
  bind: [
    // A Short's teleporter to the B side exit
    [[478, 412], [543.5, 412], [543.5, 463], [478, 463]],
    // B side teleporter: down the left, under both lobby lanes (cut at their walls), up the right
    [[40, 437], [75, 437], [75, 454], [58, 454], [58, 804], [435.5, 804], [443.5, 813], [448.5, 823], [40, 823]],
    [[490.5, 804], [496, 813], [505, 823], [611, 823], [619, 813], [625, 804]],
    [[697, 804], [687.5, 813], [680, 823], [958, 823], [958, 521], [928.8, 521], [928.8, 539], [941, 539], [941, 804]],
  ],
};

/** One-way doors as [u0, v0, u1, v1] in the same box, across the whole doorway (from the 3D map data). */
const SHUT: Record<string, [number, number, number, number][]> = {
  bind: [[387, 438, 395, 475], [841, 512, 849, 548]],
  breeze: [[580, 554, 588, 592]],
};

/** Whether a map point (0..1) is in a one-way door. */
export function inShutDoor(map: string, u: number, v: number): boolean {
  return (SHUT[map] ?? []).some(([x0, y0, x1, y1]) => u * 1000 >= x0 && u * 1000 <= x1 && v * 1000 >= y0 && v * 1000 <= y1);
}

/** CSS mask that hides the route lines of a map's picture. */
export function routeMask(map: string): string | undefined {
  const r = ROUTES[map];
  if (!r) return undefined;
  const d = r.map((p) => `M${p.map((q) => q.join(" ")).join("L")}Z`).join("");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 1000' preserveAspectRatio='none'><path fill-rule='evenodd' d='M0 0H1000V1000H0Z${d}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The route lines of a map's picture, as polygons in the 1000-unit box. */
export const routeLines = (map: string): readonly Poly[] => ROUTES[map] ?? [];

/** Whether a map point (0..1) is on a route line. */
export function onRoute(map: string, u: number, v: number): boolean {
  const x = u * 1000;
  const y = v * 1000;
  return (ROUTES[map] ?? []).some((p) => {
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, ay] = p[i];
      const [bx, by] = p[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  });
}
