"use client";

import { useState, type ReactNode } from "react";
import { useMatch } from "./MatchContext";
import { Icon } from "./ui";
import type { NavPage } from "./nav";
import { BUYS, DEFAULT_FILTERS, effectiveMap, events, HALF_LABEL, mapsPlayed, SITUATION_LABEL, type FilterKey, type Filters, type Half, type Situation } from "@/lib/filters";
import { BUY_LABEL, recordColor, title } from "@/lib/format";
import type { Buy } from "@/lib/types";

const ACC = "#38BDF8";
/** One look for every picked option: bright sky edge, filled tint and a glow, so it is obvious what is on. */
const ON_CLS = "border-sky-300 bg-sky-400/25 text-slate-950 shadow-[0_0_14px_rgba(56,189,248,.28)]";

function Group({ label, icon, children, count }: { label: string; icon: string; children: ReactNode; count?: number }) {
  return (
    <div className="flex flex-col gap-2 border-t border-slate-100 pt-3.5">
      <span className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.12em] text-slate-700">
        <span className="text-sky-400">
          <Icon name={icon} size={15} />
        </span>
        {label}
        {count ? <span className="ml-auto rounded-full bg-sky-400/15 px-1.5 text-[10.5px] text-sky-300">{count}</span> : null}
      </span>
      {children}
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; icon?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-1.5 py-1.5 text-[13px] font-medium transition-colors ${on ? ON_CLS : "border-slate-100 bg-canvas text-slate-500 hover:border-slate-200 hover:text-slate-800"}`}
          >
            {o.icon && (
              <span style={{ color: on ? ACC : undefined }}>
                <Icon name={o.icon} size={14} />
              </span>
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const BUY_TAG: Record<Buy, string> = { pistol: "R1", eco: "$", half: "$$", full: "$$$" };
/** Money scale for the buy tags: little money reads red, a full buy green; pistols stay neutral. */
const BUY_TONE: Record<Buy, string> = { pistol: "#CBD5E1", eco: "#F87171", half: "#FACC15", full: "#4ADE80" };

function BuyChips({ value, onChange, label }: { value: Buy[]; onChange: (v: Buy[]) => void; label: string }) {
  return (
    <div className="grid grid-cols-2 gap-1" role="group" aria-label={label}>
      {BUYS.map((b) => {
        const on = value.includes(b);
        return (
          <button
            key={b}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== b) : [...value, b])}
            className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-left text-[13px] font-medium transition-colors ${on ? ON_CLS : "border-slate-100 bg-canvas text-slate-500 hover:border-slate-200 hover:text-slate-800"}`}
          >
            <span
              className="w-8 flex-none rounded px-1 text-center font-display text-[11px] font-extrabold"
              style={on ? { background: BUY_TONE[b], color: "#0B1120" } : { background: `${BUY_TONE[b]}24`, color: BUY_TONE[b] }}
            >
              {BUY_TAG[b]}
            </span>
            {BUY_LABEL[b]}
          </button>
        );
      })}
    </div>
  );
}

const selectCls = "w-full rounded-md border border-slate-100 bg-canvas px-2.5 py-2 text-[13px] text-slate-800 outline-none hover:border-slate-200 focus:border-sky-400";

const MORE: FilterKey[] = ["obuys", "situation", "result", "half", "recent", "event", "player"];

export function FilterPanel({ page }: { page: NavPage }) {
  const { them, filters: f, setFilters, resetFilters } = useMatch();
  const keys = page.filters;
  const has = (k: FilterKey) => keys.includes(k);
  const isActive = (k: FilterKey) => JSON.stringify(f[k]) !== JSON.stringify(DEFAULT_FILTERS[k]) && !(k === "map" && page.singleMap);
  const moreActive = MORE.filter((k) => has(k) && isActive(k)).length;
  const [moreOpen, setMoreOpen] = useState(false);
  if (!keys.length) return null;
  if (!them) return <div className="h-40 animate-pulse rounded-xl bg-slate-100" />;
  const activeKeys = keys.filter(isActive);
  const maps = mapsPlayed(them);
  const map = page.singleMap ? effectiveMap(them, f.map) : f.map;
  const set = (patch: Partial<Filters>) => setFilters(patch);
  const hasMain = has("map") || has("side") || has("buys");
  const showMore = moreOpen || moreActive > 0 || !hasMain;
  const moreKeys = MORE.filter(has);
  const chip = (k: FilterKey): string => {
    if (k === "map") return title(f.map);
    if (k === "side") return f.side === "attacker" ? "Attack" : "Defense";
    if (k === "buys") return f.buys.map((b) => BUY_LABEL[b]).join(" + ");
    if (k === "obuys") return "Opp. " + f.obuys.map((b) => BUY_LABEL[b].toLowerCase()).join(" + ");
    if (k === "situation") return SITUATION_LABEL[f.situation];
    if (k === "result") return f.result === "won" ? "Rounds won" : "Rounds lost";
    if (k === "half") return HALF_LABEL[f.half];
    if (k === "recent") return `Last ${f.recent} maps`;
    if (k === "event") return f.event;
    if (k === "player") return them.names[f.player] ?? "Player";
    return k;
  };
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Filters</span>
        {activeKeys.length > 0 && (
          <button onClick={() => resetFilters(keys.filter((k) => k !== "map" || !page.singleMap))} className="flex items-center gap-1 text-[12px] font-medium text-sky-400 hover:text-sky-300">
            <Icon name="reset" size={13} /> Clear all
          </button>
        )}
      </div>

      {activeKeys.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {activeKeys.map((k) => (
            <button
              key={k}
              onClick={() => resetFilters([k])}
              className="flex max-w-full items-center gap-1 rounded-full bg-sky-400 py-0.5 pl-2.5 pr-1.5 text-[12px] font-medium text-[#0B1120] hover:bg-sky-300"
              aria-label={`Remove filter ${chip(k)}`}
            >
              <span className="truncate">{chip(k)}</span>
              <Icon name="x" size={12} />
            </button>
          ))}
        </div>
      )}

      {has("map") && (
        <Group label="Map" icon="map">
          <div className="grid grid-cols-2 gap-1">
            {!page.singleMap && (
              <button onClick={() => set({ map: "all" })} className={`col-span-2 flex items-center justify-between rounded-md border px-2.5 py-1.5 text-[13px] font-medium ${map === "all" ? ON_CLS : "border-slate-100 bg-canvas text-slate-500 hover:text-slate-800"}`}>
                All maps <span className="text-[11.5px] text-slate-400">{them.games.length}</span>
              </button>
            )}
            {maps.map(([m, n]) => {
              const on = map === m;
              const p = them.pool[m];
              return (
                <button
                  key={m}
                  onClick={() => set({ map: m })}
                  title={p ? `${p.w}–${p.l} in ${n} maps` : `${n} maps`}
                  className={`flex flex-col items-start rounded-md border px-2.5 py-1.5 text-left transition-colors ${on ? ON_CLS : "border-slate-100 bg-canvas hover:border-slate-200"}`}
                >
                  <span className={`text-[13px] font-medium ${on ? "text-slate-950" : "text-slate-700"}`}>{title(m)}</span>
                  <span className="text-[11.5px] font-semibold tabular-nums" style={{ color: p ? recordColor(p.w, p.l) : undefined }}>{p ? `${p.w}–${p.l}` : n}</span>
                </button>
              );
            })}
          </div>
        </Group>
      )}

      {has("side") && (
        <Group label="Side" icon="both">
          <Seg
            label="Side"
            value={f.side}
            onChange={(v) => set({ side: v })}
            options={[
              { value: "both", label: "Both" },
              { value: "attacker", label: "Attack", icon: "sword" },
              { value: "defender", label: "Defense", icon: "shield" },
            ]}
          />
        </Group>
      )}

      {has("buys") && (
        <Group label="Their buy" icon="coin" count={f.buys.length}>
          <BuyChips label="Their buy" value={f.buys} onChange={(v) => set({ buys: v })} />
        </Group>
      )}

      {moreKeys.length > 0 && hasMain && (
        <button
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={showMore}
          disabled={moreActive > 0}
          className="flex items-center justify-between rounded-md border border-dashed border-slate-200 px-3 py-2 text-[12.5px] font-medium text-slate-500 hover:border-slate-300 hover:text-slate-800 disabled:hover:text-slate-500"
        >
          <span className="flex items-center gap-2">
            <Icon name="filter" size={14} /> {showMore ? "Fewer filters" : "More filters"}
            {moreActive > 0 && <span className="text-sky-400">· {moreActive} on</span>}
          </span>
          <span className={`transition-transform ${showMore ? "rotate-180" : ""}`}>
            <Icon name="chevron" size={14} />
          </span>
        </button>
      )}

      {showMore && (
        <div className="flex flex-col gap-3.5">
          {has("obuys") && (
            <Group label="Opponent's buy" icon="coin" count={f.obuys.length}>
              <BuyChips label="Opponent buy" value={f.obuys} onChange={(v) => set({ obuys: v })} />
            </Group>
          )}

          {has("situation") && (
            <Group label="Situation" icon="flag">
              <select aria-label="Situation" value={f.situation} onChange={(e) => set({ situation: e.target.value as Situation })} className={selectCls}>
                {(Object.keys(SITUATION_LABEL) as Situation[]).map((s) => (
                  <option key={s} value={s}>
                    {SITUATION_LABEL[s]}
                  </option>
                ))}
              </select>
            </Group>
          )}

          {has("result") && (
            <Group label="Round result" icon="trophy">
              <Seg label="Round result" value={f.result} onChange={(v) => set({ result: v })} options={[{ value: "all", label: "All" }, { value: "won", label: "Won" }, { value: "lost", label: "Lost" }]} />
            </Group>
          )}

          {has("half") && (
            <Group label="Half" icon="clock">
              <Seg label="Half" value={f.half} onChange={(v) => set({ half: v as Half })} options={(Object.keys(HALF_LABEL) as Half[]).map((h) => ({ value: h, label: h === "all" ? "All" : h === "first" ? "1st" : h === "second" ? "2nd" : "OT" }))} />
            </Group>
          )}

          {(has("recent") || has("event")) && (
            <Group label="Matches" icon="calendar">
              {has("recent") && (
                <select aria-label="Recent maps" value={f.recent} onChange={(e) => set({ recent: e.target.value as Filters["recent"] })} className={selectCls}>
                  <option value="all">All {them.games.length} maps</option>
                  {(["5", "10", "20", "40"] as const)
                    .filter((n) => +n < them.games.length)
                    .map((n) => (
                      <option key={n} value={n}>
                        Last {n} maps
                      </option>
                    ))}
                </select>
              )}
              {has("event") && (
                <select aria-label="Event" value={f.event} onChange={(e) => set({ event: e.target.value })} className={selectCls}>
                  <option value="all">Every event</option>
                  {events(them).map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>
              )}
            </Group>
          )}

          {has("player") && (
            <Group label="Player" icon="user">
              <select aria-label="Player" value={f.player} onChange={(e) => set({ player: e.target.value })} className={selectCls}>
                <option value="all">Whole team</option>
                {them.core.map((p) => (
                  <option key={p} value={p}>
                    {them.names[p]}
                  </option>
                ))}
              </select>
            </Group>
          )}
        </div>
      )}
    </div>
  );
}
