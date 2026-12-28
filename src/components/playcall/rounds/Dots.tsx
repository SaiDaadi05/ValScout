"use client";

/** Rounds as dots that travel. d3 moves the same dot from group to group, so the eye can follow a round when the question changes. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { easeCubicInOut, select, transition } from "d3";
import type { Round } from "@/lib/playcall/model";
import { OPP } from "../colors";
import { useRoundText } from "./kit";

/** say: what the page is talking about. quiet: still there, not part of the selection. */
type Tone = "say" | "plain" | "quiet";
export interface Dot {
  r: Round;
  x: number;
  y: number;
  /** diameter in pixels */
  d: number;
  tone: Tone;
  /** instead of the color of its tone */
  color?: string;
  /** said under the pointer when a click picks its group and not the round */
  tip?: string;
}

const PLAIN = "#A3B5CF";
const ink = (d: Dot) => d.color ?? (d.tone === "say" ? OPP : PLAIN);
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function DotField({
  w,
  h,
  dots,
  onPick,
  picked,
  children,
}: {
  w: number;
  h: number;
  dots: Dot[];
  onPick: (r: Round) => void;
  picked?: string | null;
  /** drawn under the dots */
  children?: ReactNode;
}) {
  const layer = useRef<SVGGElement>(null);
  const id = useId();
  /** the dot the keyboard is on */
  const [held, setHeld] = useState<string | null>(null);
  const own = dots.find((d) => d.r.id === held) ?? null;
  // a dot is small, so a click close to one counts as that one
  const click = (e: MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [((e.clientX - box.left) * w) / box.width, ((e.clientY - box.top) * h) / box.height];
    const away = (d: Dot) => Math.hypot(d.x - x, d.y - y);
    const near = dots.reduce<Dot | null>((best, d) => (!best || away(d) < away(best) ? d : best), null);
    if (!near || away(near) > Math.max(near.d * 0.8, 12)) return;
    e.stopPropagation();
    onPick(near.r);
  };
  const press = (e: KeyboardEvent) => {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if ((e.key === "Enter" || e.key === " ") && own) {
      e.preventDefault();
      onPick(own.r);
    }
    if (!way || !dots.length) return;
    e.preventDefault();
    if (!own) return setHeld(dots[0].r.id);
    // the closest dot that way, where sideways counts more than ahead
    const cost = (d: Dot) => {
      const [dx, dy] = [d.x - own.x, d.y - own.y];
      const ahead = dx * way[0] + dy * way[1];
      return ahead > own.d * 0.3 ? ahead + 2.5 * Math.abs(dx * way[1] + dy * way[0]) : Infinity;
    };
    const next = dots.reduce((best, d) => (cost(d) < cost(best) ? d : best), own);
    setHeld(next.r.id);
  };
  const text = useRoundText();
  const tip = useRef(text);
  useEffect(() => {
    tip.current = text;
  });
  useEffect(() => {
    const ms = still() ? 0 : 520;
    const look = (d: Dot) => (d.tone === "quiet" ? 0.34 : 1);
    const line = (d: Dot) => Math.max(1.5, d.d * 0.12);
    const label = ({ r, tip: group }: Dot) => {
      if (group) return group;
      const x = tip.current(r);
      return `${x.match}, ${x.date}, round ${x.round}|${x.end}. ${x.won}`;
    };
    const move = transition().duration(ms).ease(easeCubicInOut);
    const all = select(layer.current)
      .selectAll<SVGCircleElement, Dot>("circle")
      .data(dots, (d) => d.r.id)
      .join(
        (enter) =>
          enter
            .append("circle")
            .attr("cx", (d) => d.x)
            .attr("cy", (d) => d.y)
            .attr("r", 0)
            .attr("role", "img")
            .attr("data-round", (d) => d.r.id)
            .attr("id", (d) => `${id}${d.r.id}`)
            .style("opacity", 0),
        (update) => update,
        (exit) =>
          exit
            .style("pointer-events", "none")
            .transition(move)
            .duration(ms * 0.5)
            .style("opacity", 0)
            .attr("r", 0)
            .remove(),
      )
      .attr("aria-label", (d) => label(d).replace("|", ". "))
      .attr("data-tip", label);
    // left to right, a little apart: a group arrives as a stream instead of a jump
    const wide = Math.max(1, w);
    all
      .transition(move)
      .delay((d) => (ms ? (d.x / wide) * 90 : 0))
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", (d) => (d.d - line(d)) / 2)
      .attr("stroke-width", line)
      .attr("stroke", ink)
      .attr("fill", (d) => (d.r.w ? ink(d) : "#070b12"))
      .style("opacity", look);
  }, [dots, w, id]);
  useEffect(() => {
    select(layer.current)
      .selectAll<SVGCircleElement, Dot>("circle")
      .classed("on", (d) => d.r.id === picked);
  }, [picked, dots]);
  return (
    <svg
      className="dot-field"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="group"
      aria-label="Rounds. Arrow keys move, Enter picks"
      aria-activedescendant={own ? `${id}${own.r.id}` : undefined}
      tabIndex={0}
      onFocus={(e) => !own && dots[0] && e.currentTarget.matches(":focus-visible") && setHeld(dots[0].r.id)}
      onKeyDown={press}
      onClickCapture={click}
    >
      {children}
      <g ref={layer} />
      {own && <circle className="held" cx={own.x} cy={own.y} r={own.d * 0.72} />}
    </svg>
  );
}

// ---------------------------------------------------------------- shapes
type XY = [number, number];
const shapes = new Map<string, { points: XY[]; w: number; h: number }>();
/**
 * A round pile of n dots, in units of the distance between two of them, from its bottom left corner. The first dots lie at
 * the bottom: with the rounds they won first, the pile fills up like a glass. `wide` makes it that much wider than tall.
 */
export function pile(n: number, wide = 1) {
  const had = shapes.get(`${n} ${wide}`);
  if (had) return had;
  const all: XY[] = [];
  const R = Math.ceil(Math.sqrt(n * wide)) + 2;
  for (let row = -R; row <= R; row++) for (let i = -R; i <= R; i++) all.push([i + (row % 2 ? 0.5 : 0), row * 0.88]);
  const near = all.sort((a, b) => Math.hypot((a[0] - 0.25) / wide, a[1]) - Math.hypot((b[0] - 0.25) / wide, b[1]) || a[1] - b[1]).slice(0, Math.max(1, n));
  const [x0, x1] = [Math.min(...near.map((p) => p[0])), Math.max(...near.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...near.map((p) => p[1])), Math.max(...near.map((p) => p[1]))];
  const points = near.map(([x, y]): XY => [x - x0 + 0.5, y1 - y + 0.5]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const out = { points, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  shapes.set(`${n} ${wide}`, out);
  return out;
}
/** Won first, so that filled dots sit together. */
export const wonFirst = (rs: Round[]) => [...rs.filter((r) => r.w), ...rs.filter((r) => !r.w)];

interface Item {
  key: string;
  rs: Round[];
  /** room the label needs, in rem */
  label: number;
}
interface Placed extends Item {
  /** left and top of the pile, and its size */
  x: number;
  y: number;
  w: number;
  h: number;
  dots: { r: Round; x: number; y: number }[];
  /** left edge of the label, under the pile */
  lx: number;
  ly: number;
}
/** Piles side by side on one line, or on a few lines when there are many, with dots as large as the space allows. */
export function shelves(items: Item[], w: number, h: number, rem: number, labelH = 3): { list: Placed[]; pitch: number } {
  const gap = (items.length > 6 ? 1 : 1.75) * rem;
  const foot = labelH * rem;
  const between = 1.5 * rem;
  const fit = (k: number) => {
    const per = Math.ceil(items.length / k);
    const rows = Array.from({ length: k }, (_, i) => items.slice(i * per, (i + 1) * per)).filter((r) => r.length);
    let pitch = 2.75 * rem;
    const fits = () =>
      rows.every((r) => r.reduce((s, q) => s + Math.max(pile(q.rs.length).w * pitch, q.label * rem), 0) + gap * (r.length - 1) <= w) &&
      rows.reduce((s, r) => s + Math.max(...r.map((q) => pile(q.rs.length).h)) * pitch + foot, 0) + between * (rows.length - 1) <= h;
    while (pitch > 0.6 * rem && !fits()) pitch -= rem / 16;
    return { rows, pitch, ok: fits() };
  };
  // one line compares best, so more lines only when the dots would get too small to hit
  const tries = Array.from({ length: Math.min(5, items.length) }, (_, i) => fit(i + 1));
  const { rows, pitch } = tries.find((q) => q.ok && q.pitch >= 1.3 * rem) ??
    (tries.some((q) => q.ok) ? [...tries].sort((a, b) => Number(b.ok) - Number(a.ok) || b.pitch - a.pitch)[0] : tries.at(-1)) ?? { rows: [items], pitch: rem };
  const heights = rows.map((r) => Math.max(...r.map((q) => pile(q.rs.length).h)) * pitch + foot);
  let y = Math.max(0, (h - heights.reduce((a, b) => a + b, 0) - between * (rows.length - 1)) * 0.36);
  const list: Placed[] = [];
  rows.forEach((row, i) => {
    const widths = row.map((q) => Math.max(pile(q.rs.length).w * pitch, q.label * rem));
    // rows of one page keep the same columns
    const free = w - widths.reduce((a, b) => a + b, 0);
    const space = Math.min(rows.length > 1 ? 3 * rem : 5 * rem, free / Math.max(1, row.length - 1));
    const col = rows.length > 1 ? Math.max(...rows.flat().map((q) => Math.max(pile(q.rs.length).w * pitch, q.label * rem))) : 0;
    const step = rows.length > 1 ? Math.min((w - col) / Math.max(1, rows[0].length - 1), col + space) : 0;
    let x = 0;
    row.forEach((q, j) => {
      const p = pile(q.rs.length);
      const pw = p.w * pitch;
      const ph = p.h * pitch;
      const left = rows.length > 1 ? j * step : x;
      const base = y + heights[i] - foot;
      list.push({
        ...q,
        x: left,
        y: base - ph,
        w: pw,
        h: ph,
        lx: left,
        ly: base + 0.5 * rem,
        dots: wonFirst(q.rs).map((r, n) => ({ r, x: left + p.points[n][0] * pitch, y: base - p.points[n][1] * pitch })),
      });
      x += widths[j] + space;
    });
    y += heights[i] + between;
  });
  return { list, pitch };
}

interface Row {
  key: string;
  label: string;
  rs: Round[];
}
/** Two piles under each other with the same rows in the same order, and dots as large as the space allows. */
export function stack<K extends string>(piles: { key: K; name: string; rs: Round[]; rows: Row[] }[], w: number, h: number, rem: number) {
  const keep = piles[0].rows.map((r) => r.key).filter((k) => piles.some((p) => p.rows.find((r) => r.key === k)!.rs.length));
  const left = (Math.max(...piles.flatMap((p) => p.rows.filter((r) => keep.includes(r.key)).map((r) => r.label.length))) * 0.55 + 1.25) * rem;
  const head = 2.5 * rem;
  const space = 0.4 * rem;
  const between = 1.75 * rem;
  const measure = (pitch: number) => {
    const per = Math.max(1, Math.floor((w - left - 2.5 * rem) / pitch));
    const lines = piles.map((p) => keep.map((k) => Math.max(1, Math.ceil(p.rows.find((r) => r.key === k)!.rs.length / per))));
    const high =
      lines.reduce((s, L) => s + L.reduce((a, b) => a + b * pitch * 0.94 + space, 0), 0) +
      piles.filter((p) => p.name).length * head +
      between * (piles.length - 1);
    return { per, lines, high };
  };
  let pitch = 2 * rem;
  while (pitch > 0.7 * rem && measure(pitch).high > h) pitch -= rem / 32;
  // a little smaller when that keeps a row on one line
  const longest = piles.flatMap((p) => p.rows.map((r) => r.rs.length)).map((n) => (w - left - 2.5 * rem) / n - 0.01);
  pitch = Math.min(pitch, ...longest.filter((p) => p >= 1.35 * rem));
  const { per, lines } = measure(pitch);
  const heads: { key: K; name: string; n: number; y: number }[] = [];
  const rows: { pile: K; key: string; label: string; y: number; end: number; dots: { r: Round; x: number; y: number }[] }[] = [];
  let y = 0;
  piles.forEach((p, i) => {
    heads.push({ key: p.key, name: p.name, n: p.rs.length, y });
    if (p.name) y += head;
    keep.forEach((k, m) => {
      const row = p.rows.find((r) => r.key === k)!;
      const top = y;
      const list = wonFirst(row.rs);
      rows.push({
        pile: p.key,
        key: k,
        label: row.label,
        y: top,
        end: left + Math.min(per, list.length) * pitch + (list.length ? 0.5 * rem : 0),
        dots: list.map((r, n) => ({ r, x: left + (n % per) * pitch + pitch / 2, y: top + Math.floor(n / per) * pitch * 0.94 + pitch / 2 })),
      });
      y += lines[i][m] * pitch * 0.94 + space;
    });
    y += between;
  });
  return { heads, rows, pitch };
}
