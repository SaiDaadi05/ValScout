import { packEnclose } from "d3";
import type { MapPart, Team } from "@/lib/operator/tree/types";

type Pictures = { agent: (name: string) => string | null; ability: (name: string) => { src: string } | null };
const maps = new Map<string, Pick<MapPart, "shape" | "sites">>();
const circles = new Map<string, { x: number; y: number; r: number }>();
let pictures: Pictures = { agent: () => null, ability: () => null };

/** Outlines and pictures the canvas draws with. Kept by map, so a map that is folding away still has its outline. */
export function supply(team: Team, icons: Pictures) {
  for (const m of team.maps) maps.set(m.map, m);
  pictures = icons;
}
export const mapOf = (map: string) => maps.get(map)!;
export const agentIcon = (a: string) => pictures.agent(a);
export const abilityIcon = (a: string) => pictures.ability(a)?.src ?? null;

/** The smallest circle around a map's floor: how a map sits in a round node. */
export function enclose(map: string) {
  let c = circles.get(map);
  if (!c) {
    const spots = mapOf(map).shape.rough.split(/[MLZ]/).filter(Boolean).map((s) => s.split(" ").map(Number));
    circles.set(map, (c = packEnclose(spots.map(([x, y]) => ({ x, y, r: 1 })))));
  }
  return c;
}

const families: Record<string, string> = {};
/** A canvas cannot read CSS variables, so the fonts of the app are looked up once. */
export function font(weight: number, size: number, mono = false) {
  const key = mono ? "--font-mono" : "--font-inter";
  families[key] ??= `${getComputedStyle(document.documentElement).getPropertyValue(key)}, ${mono ? "monospace" : "sans-serif"}`;
  return `${weight} ${size}px ${families[key]}`;
}
