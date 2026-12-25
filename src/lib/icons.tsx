"use client";

import { useJson } from "./useData";
import { rem, title } from "./format";

interface IconIndex {
  agents: Record<string, { name: string; file: string; role: string | null; slots: Record<string, string> }>;
  abilities: Record<string, { name: string; icon: string }>;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Agent portraits and ability icons from valorant-api.com, downloaded by pipeline/assets.py. */
export function useIcons() {
  const { data } = useJson<IconIndex>("icons/index.json");
  const ability = (name: string | null | undefined): { name: string; src: string } | null => {
    if (!name) return null;
    const a = data?.abilities[norm(name)];
    // the API spells some abilities in capitals (FAKEOUT); show them in title case
    const nice = a && a.name === a.name.toUpperCase() ? a.name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : a?.name;
    return a ? { name: nice!, src: `/api/data/icons/${a.icon}.png` } : null;
  };
  const agent = (name: string | null | undefined): string | null => {
    if (!name) return null;
    const a = data?.agents[name.toLowerCase()];
    return a ? `/api/data/icons/${a.file}.png` : null;
  };
  /** Every agent with its abilities, for pickers. */
  const agents = (): { key: string; name: string; role: string | null; src: string; abilities: { slot: string; name: string; src: string | null }[] }[] =>
    Object.entries(data?.agents ?? {})
      .map(([key, a]) => ({
        key,
        name: a.name,
        role: a.role,
        src: `/api/data/icons/${a.file}.png`,
        abilities: ["GRENADE", "ABILITY_1", "ABILITY_2", "ULTIMATE"]
          .filter((sl) => a.slots[sl])
          .map((sl) => ({ slot: sl, name: ability(a.slots[sl])?.name ?? a.slots[sl], src: ability(a.slots[sl])?.src ?? null })),
      }))
      .sort((x, y) => x.name.localeCompare(y.name));
  return { ready: !!data, ability, agent, agents };
}

/** Ability name with its in-game icon. */
export function AbilityName({ name, size = 18, className = "" }: { name: string | null | undefined; size?: number; className?: string }) {
  const { ability } = useIcons();
  const a = ability(name);
  return (
    <span className={`inline-flex items-center gap-1.5 align-middle ${className}`}>
      {a && (
        <span className="inline-flex flex-none items-center justify-center rounded bg-slate-200/70" style={{ width: rem(size + 4), height: rem(size + 4) }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.src} alt="" style={{ width: rem(size), height: rem(size) }} />
        </span>
      )}
      <span>{a?.name ?? title(name)}</span>
    </span>
  );
}

/** Agent name with its portrait. */
export function AgentName({ name, size = 20, className = "", hideName = false }: { name: string | null | undefined; size?: number; className?: string; hideName?: boolean }) {
  const { agent } = useIcons();
  const src = agent(name);
  return (
    <span className={`inline-flex items-center gap-1.5 align-middle ${className}`} title={hideName ? title(name) : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" style={{ width: rem(size), height: rem(size) }} className="flex-none rounded-full bg-slate-100" />}
      {!hideName && <span>{title(name)}</span>}
    </span>
  );
}
