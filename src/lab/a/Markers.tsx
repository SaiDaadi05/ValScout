"use client";

/** Early signs drawn at the place where they can be noticed. */
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { INK, INK2, OPP } from "@/components/playcall/colors";
import { Arrow, Util, useScale } from "@/components/playcall/field";
import { polyline } from "@/lib/playcall/heat";
import { clock } from "@/lib/playcall/math";
import { abilityName } from "@/lib/playcall/names";
import type { usePairs, Sign } from "../facts";
import { MapText, press, useRem } from "../kit";

/** The time stands next to the name already. */
export const short = (s: Sign) => s.title.replace(/ (by|at) \d:\d\d$/, "");
/** A sign about nobody being there. It is drawn as an open ring, and no arrow leaves it. */
const empty = (s: Sign) => s.read.cue.some((p) => p.k === "empty" || p.k === "none" || p.k === "unseen");
/** Breaks a sentence into short lines. */
function lines(s: string, max = 22): string[] {
  const out = [""];
  for (const w of s.split(" ")) {
    const last = out[out.length - 1];
    if (last && last.length + w.length + 1 > max) out.push(w);
    else out[out.length - 1] = last ? `${last} ${w}` : w;
  }
  // no lone letter on a line of its own
  return out.length > 1 && out[out.length - 1].length < 4 && max > 12 ? lines(s, max - 3) : out;
}
type Rect = [number, number, number, number];
const over = (a: Rect, b: Rect) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);

/** Every sign at the place where it can be noticed, pointing at the site that usually follows. */
export function Markers({
  list,
  t,
  lit,
  hover,
  pick,
}: {
  list: Sign[];
  t: number;
  lit?: string | null;
  hover: (id: string | null) => void;
  pick: (s: Sign) => void;
}) {
  const { M } = usePlaycall();
  const rem = useRem();
  const s = useScale();
  const text = (0.9375 * rem) / s;
  // signs of one place share one mark
  const places: { x: number; y: number; signs: Sign[] }[] = [];
  for (const k of list) {
    const [x, y] = [k.spot.u * 1000, k.spot.v * 1000];
    const had = places.find((q) => Math.hypot(q.x - x, q.y - y) < 55);
    if (had) had.signs.push(k);
    else places.push({ x, y, signs: [k] });
  }
  // one arrow at a time: the sign the page talks about, or the one under the pointer
  const arcs = places.flatMap((q) =>
    q.signs
      .filter((k) => k.id === lit && !empty(k))
      .flatMap(({ z }) => {
        const site = M.map.sites.find((k) => k.name === z);
        const about = q.signs.filter((k) => k.z === z);
        if (!site || about[0].read.side === "def") return [];
        const [X, Y] = [site.u * 1000, site.v * 1000 + text * 0.4];
        const far = Math.hypot(X - q.x, Y - q.y);
        if (far < text * 5) return [];
        // it points, it is no route: one bow, ending below the letter
        const bow = far * 0.16 * (X > q.x ? 1 : -1);
        const [cx, cy] = [(q.x + X) / 2 + (bow * (Y - q.y)) / far, (q.y + Y) / 2 + (bow * (q.x - X)) / far + far * 0.04];
        const at = (f: number): [number, number] => [
          (1 - f) ** 2 * q.x + 2 * f * (1 - f) * cx + f * f * X,
          (1 - f) ** 2 * q.y + 2 * f * (1 - f) * cy + f * f * Y,
        ];
        const points = Array.from({ length: 21 }, (_, i) => at((i / 20) * (1 - (text * 2) / far)));
        return [{ key: `${q.x}${z}`, about, points }];
      }),
  );
  // best signs first; a name that would cover something else waits for the pointer
  const taken: Rect[] = [
    ...M.map.sites.map((q): Rect => [q.u * 1000 - text * 1.4, q.v * 1000 - text * 1.4, q.u * 1000 + text * 1.4, q.v * 1000 + text * 1.2]),
    ...places.map((q): Rect => [q.x - text * 0.7, q.y - text * 0.7, q.x + text * 0.7, q.y + text * 0.7]),
  ];
  const names = places.map((q) => {
    const rows = q.signs.slice(0, 3).map((sign) => ({ sign, words: lines(short(sign)) }));
    for (let n = rows.length; n > 0; n--) {
      const part = rows.slice(0, n);
      const wide = Math.max(...part.flatMap((r) => r.words.map((k) => k.length))) * text * 0.55;
      const high = part.reduce((a, r) => a + r.words.length * text * 1.2 + text * 0.55, 0);
      const spots: { box: Rect; side: "middle" | "start" | "end" }[] = [
        { box: [q.x - wide / 2, q.y + text * 0.9, q.x + wide / 2, q.y + text * 0.9 + high], side: "middle" },
        { box: [q.x + text, q.y - high / 2, q.x + text + wide, q.y + high / 2], side: "start" },
        { box: [q.x - text - wide, q.y - high / 2, q.x - text, q.y + high / 2], side: "end" },
        { box: [q.x - wide / 2, q.y - text * 0.9 - high, q.x + wide / 2, q.y - text * 0.9], side: "middle" },
        { box: [q.x + text * 0.6, q.y + text * 0.4, q.x + text * 0.6 + wide, q.y + text * 0.4 + high], side: "start" },
        { box: [q.x - text * 0.6 - wide, q.y + text * 0.4, q.x - text * 0.6, q.y + text * 0.4 + high], side: "end" },
      ];
      const free = spots
        .filter((k) => !taken.some((o) => over(k.box, o)))
        .map((k) => ({
          ...k,
          // the best sign's arrow is the last thing to cover
          cost: arcs.reduce(
            (a, c) =>
              a + (c.about.includes(list[0]) ? 3 : 1) * c.points.filter(([x, y]) => x > k.box[0] && x < k.box[2] && y > k.box[1] && y < k.box[3]).length,
            0,
          ),
        }))
        .sort((a, b) => a.cost - b.cost)[0];
      if (free) {
        taken.push(free.box);
        return { part, ...free };
      }
    }
    return null;
  });
  return (
    <>
      {arcs.map((a) => {
        const on = a.about.some((k) => k.id === lit);
        const seen = a.about.some((k) => k.t <= t);
        return (
          <Arrow key={a.key} d={polyline(a.points)} width={(on ? 0.26 : 0.16) * (rem / s)} color={on ? OPP : INK2} opacity={!seen ? 0.12 : on ? 1 : 0.6} />
        );
      })}
      {places.map((q, i) => {
        const name = names[i];
        const best = q.signs[0];
        const on = q.signs.some((k) => k.id === lit);
        let y = name ? name.box[1] + text : 0;
        return (
          <g key={`${q.x} ${q.y}`} opacity={q.signs.some((k) => k.t <= t) ? 1 : 0.3}>
            <g
              className="can"
              {...press(() => pick(best), best.title)}
              onPointerEnter={() => hover(best.id)}
              onPointerLeave={() => hover(null)}
              data-tip={q.signs.map((k) => k.title).join("|")}
            >
              <circle cx={q.x} cy={q.y} r={(1 * rem) / s} fill="transparent" pointerEvents="all" />
              {q.signs.every(empty) ? (
                <circle
                  cx={q.x}
                  cy={q.y}
                  r={text * 0.5}
                  fill="#0A1220"
                  stroke={on ? OPP : "#fff"}
                  strokeWidth={text * 0.18}
                  strokeDasharray={`${text * 0.34} ${text * 0.2}`}
                />
              ) : (
                <circle cx={q.x} cy={q.y} r={text * 0.5} fill={on ? OPP : "#fff"} stroke="#0A1220" strokeWidth={text * 0.18} />
              )}
            </g>
            {name?.part.map(({ sign, words }) => {
              const top = y;
              y += words.length * text * 1.2 + text * 0.55;
              const x = name.side === "middle" ? q.x : name.side === "start" ? name.box[0] : name.box[2];
              return (
                <g
                  key={sign.id}
                  className="can a-sign"
                  onClick={() => pick(sign)}
                  onPointerEnter={() => hover(sign.id)}
                  onPointerLeave={() => hover(null)}
                  opacity={sign.t <= t ? 1 : 0.45}
                  data-tip={`${sign.then}|${sign.k} of ${sign.n} rounds, ${sign.when}`}
                >
                  <rect
                    x={name.box[0]}
                    y={top - text * 1.2}
                    width={name.box[2] - name.box[0]}
                    height={words.length * text * 1.2 + text * 0.6}
                    fill="transparent"
                    pointerEvents="all"
                  />
                  {words.map((k, j) => (
                    <text
                      key={j}
                      x={x}
                      y={top + j * text * 1.2}
                      textAnchor={name.side}
                      fontSize={text}
                      fontWeight="650"
                      fill={sign.id === lit ? "#FFC2CC" : INK}
                      stroke="#070B12"
                      strokeWidth={text * 0.32}
                      paintOrder="stroke"
                    >
                      {k}
                    </text>
                  ))}
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}
export function CastMark({ s, ability }: { s: Sign; ability: string }) {
  const rem = useRem();
  const k = useScale();
  return (
    <>
      <Util u={s.spot.u} v={s.spot.v} ability={ability} r={(1 * rem) / k} tip={`${abilityName(ability)}|Where it usually goes`} />
      <MapText u={s.spot.u} v={s.spot.v + (2.1 * rem) / k / 1000} size={0.875 * rem} color={INK}>
        {abilityName(ability)}
      </MapText>
    </>
  );
}
export type Pair = ReturnType<typeof usePairs>[number];
export function PairMarks({ q }: { q: Pair }) {
  const s = useScale();
  return q.hits.map((h, i) => (
    <g
      key={i}
      opacity=".85"
      data-tip={`${abilityName(h.x.a)}, then ${abilityName(h.y.a)}|${h.x.player} at ${clock(h.x.t)}, ${h.y.player} ${h.d.toFixed(1)} s later`}
    >
      <line x1={h.x.u * 1000} y1={h.x.v * 1000} x2={h.y.u * 1000} y2={h.y.v * 1000} stroke={INK2} strokeWidth={1.2 / s} opacity=".45" />
      <circle cx={h.x.u * 1000} cy={h.x.v * 1000} r={5 / s} fill={OPP} stroke="#0A1220" strokeWidth={1 / s} />
      <circle cx={h.y.u * 1000} cy={h.y.v * 1000} r={5 / s} fill="#fff" stroke="#0A1220" strokeWidth={1 / s} />
    </g>
  ));
}
