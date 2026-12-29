"use client";

/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";
import { abilityName, agentName } from "@/lib/playcall/names";
import { useFilm } from "../Film";
import { asset } from "./asset";
import { ARMOR_NAME } from "../analysis/economy";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Name of the picture files of an agent: "kay/o" and "kayo" are both "kayo". */
export const agentFile = (agent: string) => norm(agent);

/** Round portrait of an agent, as a picture address. */
export const agentIcon = (agent: string) => asset(`icons/${agentFile(agent)}.png`);
/** Full body, 1100 high, see-through around it. */
export const agentArt = (agent: string) => asset(`art/agent/${agentFile(agent)}.webp`);
/** Side view of a weapon, see-through around it. All weapons are on one scale, so a Classic is shorter than an Operator. */
export const gunArt = (gun: string) => asset(`art/gun/${norm(gun)}.webp`);
export function AgentIcon({ agent, size = 28, style, className, title }: { agent: string; size?: number; style?: CSSProperties; className?: string; title?: string }) {
  return <img src={agentIcon(agent)} alt={agentName(agent)} data-tip={title} draggable={false} className={className} style={{ width: size, height: size, display: "block", flex: "none", ...style }} />;
}

/**
 * A weapon. With `color` it is a flat silhouette in that color, without it the drawing itself. `length` is the width an Operator would get, so
 * weapons next to each other keep their real sizes; `width` sets the width of this one.
 */
export function Gun({ gun, length, width, color, flip, style, className, title }: { gun: string; length?: number; width?: number; color?: string; flip?: boolean; style?: CSSProperties; className?: string; title?: string }) {
  const { set } = useFilm();
  const g = set.art.guns[gun];
  if (!g) return null;
  const [w, h] = g.size;
  const W = width ?? ((length ?? 120) * w) / 505;
  const H = (W * h) / w;
  const box: CSSProperties = { width: W, height: H, flex: "none", display: "block", transform: flip ? "scaleX(-1)" : undefined };
  if (!color) return <img src={gunArt(gun)} alt={g.name} data-tip={title} draggable={false} className={className} style={{ ...box, ...style }} />;
  const mask = `url("${gunArt(gun)}") center / contain no-repeat`;
  return <span role="img" aria-label={g.name} data-tip={title} className={className} style={{ ...box, background: color, WebkitMask: mask, mask, ...style }} />;
}

/** Armor worn: 1 light, 2 regen, 3 heavy. Nothing for 0. */
export function Armor({ kind, size = 22, color, style }: { kind: 0 | 1 | 2 | 3; size?: number; color?: string; style?: CSSProperties }) {
  if (!kind) return null;
  const src = asset(`art/gear/${kind}.webp`);
  const mask = `url("${src}") center / contain no-repeat`;
  return color
    ? <span role="img" aria-label={ARMOR_NAME[kind]} data-tip={ARMOR_NAME[kind]} style={{ width: size, height: size, flex: "none", display: "block", background: color, WebkitMask: mask, mask, ...style }} />
    : <img src={src} alt={ARMOR_NAME[kind]} data-tip={ARMOR_NAME[kind]} draggable={false} style={{ width: size, height: size, objectFit: "contain", flex: "none", display: "block", ...style }} />;
}

/** Address of an ability's icon, from the name the data uses ("dark-cover"). White lines on nothing. */
export function useAbility() {
  const { set } = useFilm();
  return (ability: string | null | undefined) => {
    const a = ability ? set.icons.abilities[norm(ability)] : null;
    return { name: ability ? abilityName(ability) : "", src: a ? asset(`icons/${a.icon}.png`) : null };
  };
}
export function AbilityIcon({ ability, size = 22, color, style, title }: { ability: string; size?: number; color?: string; style?: CSSProperties; title?: string }) {
  const a = useAbility()(ability);
  if (!a.src) return null;
  const mask = `url("${a.src}") center / contain no-repeat`;
  return color
    ? <span role="img" aria-label={a.name} data-tip={title} style={{ width: size, height: size, flex: "none", display: "block", background: color, WebkitMask: mask, mask, ...style }} />
    : <img src={a.src} alt={a.name} data-tip={title} draggable={false} style={{ width: size, height: size, flex: "none", display: "block", ...style }} />;
}
