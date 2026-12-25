"use client";

import { useEffect, useRef, useState } from "react";
import { useMatch } from "../MatchContext";
import { effectiveMap, mapsPlayed } from "@/lib/filters";
import { title } from "@/lib/format";
import { ALL_MAPS, boardMap } from "@/lib/plan/maps";
import { shortTeam } from "@/lib/playcall/names";
import type { TeamMeta } from "@/lib/types";
import type { NavPage } from "../nav";
import { Chevron, cx } from "./kit";

const CIRCUITS = [
  ["vct", "VCT Americas and Masters"],
  ["gc", "Game Changers"],
] as const;

function TeamList({ label, teams, value, onPick }: { label: string; teams: TeamMeta[]; value: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const shown = teams.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section>
      <h3>{label}</h3>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a team" aria-label={`Find a team, ${label}`} />
      <div className="match-list" role="listbox" aria-label={label}>
        {CIRCUITS.map(([key, name]) => {
          const list = shown.filter((t) => t.circuit === key);
          return (
            list.length > 0 && (
              <div key={key}>
                <em>{name}</em>
                {list.map((t) => (
                  <button key={t.id} role="option" aria-selected={t.id === value} className={t.id === value ? "on" : ""} onClick={() => onPick(t.id)}>
                    <span>{shortTeam(t.name)}</span>
                    <i>{t.maps} maps</i>
                  </button>
                ))}
              </div>
            )
          );
        })}
      </div>
    </section>
  );
}

/** "Cloud9 v G2 Haven": who we are, who we prepare for and on which map, for the whole app. */
export function MatchPicker({ page }: { page: NavPage }) {
  const { index, us, them, usId, themId, setUs, setThem, filters, setFilters } = useMatch();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);
  const teams = index?.teams ?? [];
  const name = (id: string) => shortTeam(teams.find((t) => t.id === id)?.name ?? "");
  // the board draws every map, also the ones they never played
  const board = page.href === "/coach";
  const map = board ? boardMap(filters.map, them ? effectiveMap(them, filters.map) : undefined) : them ? (page.singleMap ? effectiveMap(them, filters.map) : filters.map) : null;
  const played = them ? mapsPlayed(them) : [];
  const maps = board ? [...played, ...ALL_MAPS.filter((m) => !played.some(([x]) => x === m)).map((m): [string, number] => [m, 0])] : played;
  return (
    <div className="match-pick" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" aria-label="Change teams or map">
        <b className="we">{name(usId) || "Our team"}</b>
        <i>v</i>
        <b className="op">{name(themId) || "Opponent"}</b>
        <i>{map === null ? "" : map === "all" ? "All maps" : title(map)}</i>
        <Chevron />
      </button>
      {open && (
        <div className="match-panel" role="dialog" aria-label="Teams and map">
          <TeamList label="Our team" teams={teams} value={usId} onPick={setUs} />
          <TeamList label="Scouting" teams={teams} value={themId} onPick={setThem} />
          <section>
            <h3>Map</h3>
            <div className="match-list" role="listbox" aria-label="Map" style={{ height: 422 }}>
              {(them || board) &&
                maps.map(([m, n]) => {
                  const p = them?.pool[m];
                  const ours = us?.pool[m];
                  return (
                    <button
                      key={m}
                      role="option"
                      aria-selected={m === map}
                      className={cx(m === map && "on")}
                      data-tip={n ? `${title(m)}|${name(themId)} played it ${n} times, ${name(usId)} ${ours ? ours.w + ours.l : 0} times` : `${title(m)}|${name(themId) || "They"} never played it in this data. The board works, scouting doesn't`}
                      onClick={() => {
                        setFilters({ map: m });
                        setOpen(false);
                      }}
                    >
                      <span>{title(m)}</span>
                      <i>{p ? `${p.w} to ${p.l}` : n ? `${n} maps` : "not played"}</i>
                    </button>
                  );
                })}
              {!page.singleMap && (
                <button
                  role="option"
                  aria-selected={map === "all"}
                  className={cx(map === "all" && "on")}
                  onClick={() => {
                    setFilters({ map: "all" });
                    setOpen(false);
                  }}
                >
                  <span>All maps</span>
                  <i>{them?.games.length}</i>
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
