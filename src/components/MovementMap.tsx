"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MapCanvas } from "./MapCanvas";
import { Card, Icon, SectionTitle, Segmented, Toggle } from "./ui";
import { useMapMeta, useTracks } from "@/lib/useData";
import { zoneOf } from "@/lib/zones";
import { AgentName, useIcons } from "@/lib/icons";
import { ACCENT, BUY_LABEL, title } from "@/lib/format";
import { posAt, runSpeedUV, trail, useWalkGrid } from "@/lib/walk";
import { MapTransform } from "@/lib/mapTransform";
import type { Scope } from "@/lib/filters";
import { useMatch } from "./MatchContext";
import type { Side, TeamProfile } from "@/lib/types";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const T_MAX = 100;
const OPP_C = "#FB7185";
type Who = "them" | "both" | "us";

/**
 * Every filtered round stacked on one map: where each player is at a moment of the round,
 * with a short trail and the abilities used around that moment.
 */
export function MovementMap({ them, us, map, scope }: { them: TeamProfile; us?: TeamProfile; map: string; scope: Scope }) {
  const { data, loading, error } = useTracks(them.team.id, map);
  const [who, setWho] = useState<Who>("them");
  const ours = us && us.team.id !== them.team.id ? us : undefined;
  const showUs = !!ours && who !== "them";
  const showThem = who !== "us" || !ours;
  const { data: usData } = useTracks(showUs ? ours!.team.id : null, map);
  const icons = useIcons();
  const grid = useWalkGrid(map);
  const { data: meta } = useMapMeta(map);
  // running speed in this map's units: maps differ in size
  const run = useMemo(() => (meta ? runSpeedUV(MapTransform.fromMeta(meta).mapUnitsPerMeterOrNull()) : runSpeedUV(null)), [meta]);
  const { filters } = useMatch();
  const globalSide = filters.side === "both" ? null : filters.side;
  const [sideSel, setSide] = useState<Side>("defender");
  const side: Side = globalSide ?? sideSel;
  const [comp, setComp] = useState<string>("any");
  const [only, setOnly] = useState<string[]>([]);
  const [t, setT] = useState(15);
  const [playing, setPlaying] = useState(false);
  const [trails, setTrails] = useState(false);
  const [util, setUtil] = useState(true);

  // composition of each game, from the scouted team's agents
  const compOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of them.games) if (g.map === map) m.set(g.gid, g.players.map((p) => title(p.agent)).filter(Boolean).sort().join(","));
    return m;
  }, [them, map]);
  const comps = useMemo(() => {
    const c = new Map<string, number>();
    for (const g of them.games) if (g.map === map) c.set(compOf.get(g.gid)!, (c.get(compOf.get(g.gid)!) ?? 0) + 1);
    return [...c.entries()].filter(([k]) => k.split(",").length === 5).sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [them, map, compOf]);

  const rounds = useMemo(() => {
    if (!data) return [];
    return data.rounds.filter(([ri, s]) => {
      const r = them.rounds[ri];
      if (!r || !scope.okRound[ri] || (s === 0 ? "attacker" : "defender") !== side) return false;
      return comp === "any" || compOf.get(r.gid) === comp;
    });
  }, [data, them, scope, side, comp, compOf]);
  // our rounds on the other side of the map: their defense next to our attack and the other way round
  const usRounds = useMemo(() => {
    if (!showUs || !usData || !ours) return [];
    return usData.rounds.filter(([ri, s]) => !!ours.rounds[ri] && (s === 0 ? "attacker" : "defender") !== side);
  }, [showUs, usData, ours, side]);

  // the players in these rounds, most rounds first
  const players = useMemo(() => {
    const c = new Map<string, number>();
    for (const [, , tr] of rounds) for (const pid of Object.keys(tr)) c.set(pid, (c.get(pid) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
  }, [rounds]);
  const agentOf = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const g of them.games) if (g.map === map) for (const p of g.players) if (!m.has(p.id)) m.set(p.id, p.agent);
    return m;
  }, [them, map]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * 3;
      last = now;
      setT((x) => {
        if (x + dt >= T_MAX) {
          setPlaying(false);
          return T_MAX;
        }
        return x + dt;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // where each player usually is at this moment
  const where = useMemo(() => {
    const m = new Map<string, { n: number; zones: Map<string, number> }>();
    for (const [, , tr] of rounds)
      for (const [pid, f] of Object.entries(tr)) {
        const p = posAt(f, t, null, true, run);
        if (!p) continue;
        const x = m.get(pid) ?? { n: 0, zones: new Map() };
        const z = zoneOf(meta, p.u, p.v);
        x.n++;
        x.zones.set(z, (x.zones.get(z) ?? 0) + 1);
        m.set(pid, x);
      }
    return m;
  }, [rounds, t, meta, run]);

  // routes around walls are cached, so after the first frame this stays fast even with many rounds
  const g = grid;
  const svg = useMemo(() => {
    const out: ReactNode[] = [];
    const both = showThem && showUs;
    const layer = (team: TeamProfile, rs: typeof rounds, color: string, focus: (pid: string) => boolean, tag: string) => {
      const ris = new Set<number>();
      for (const [ri, , tr] of rs) {
        ris.add(ri);
        const r = team.rounds[ri];
        const deaths = new Map((r.ps ?? []).filter((l) => l[2]).map((l) => [l[0], true]));
        for (const [pid, f] of Object.entries(tr)) {
          if (!focus(pid)) continue;
          const last = f[f.length - 3];
          // after their last sample a player who died is gone; survivors hold their spot
          if (t > last + 1 && deaths.has(pid)) continue;
          if (trails) {
            const pts = trail(f, Math.max(0, t - 6), t, g, 0.75, g, run);
            if (pts) out.push(<path key={`t${tag}${ri}-${pid}`} d={pts} fill="none" stroke={color} strokeWidth={2} strokeOpacity={only.length ? 0.5 : 0.22} strokeLinejoin="round" />);
          }
          const p = posAt(f, t, g, true, run);
          if (!p) continue;
          out.push(<circle key={`p${tag}${ri}-${pid}`} cx={p.u * 1000} cy={p.v * 1000} r={only.length && tag === "t" ? 7 : 5} fill={color} fillOpacity={p.gap > 4 ? 0.35 : 0.8} stroke="#0B1120" strokeWidth={1.5} />);
        }
      }
      const sp = team.spatial[map];
      if (util && sp) {
        for (const [i, c] of sp.casts.entries()) {
          if (c[9] === undefined || !ris.has(c[9]) || c[2] > t || c[2] < t - 4 || !focus(c[6])) continue;
          const ic = icons.ability(c[4]);
          if (!ic) continue;
          out.push(
            <g key={`c${tag}${i}`} opacity={1 - (t - c[2]) / 6}>
              <title>{`${team.names[c[6]] ?? ""}: ${ic.name} at ${clock(Math.max(0, c[2]))}`}</title>
              <circle cx={c[0] * 1000} cy={c[1] * 1000} r={11} fill="#0B1120" stroke={both ? color : "#F1F5F9"} strokeWidth={1.5} />
              <image href={ic.src} x={c[0] * 1000 - 7} y={c[1] * 1000 - 7} width={14} height={14} />
            </g>,
          );
        }
      }
    };
    if (showUs && ours) layer(ours, usRounds, ACCENT, () => true, "u");
    if (showThem) layer(them, rounds, both ? OPP_C : ACCENT, (pid) => (!only.length || only.includes(pid)) && scope.playerOk(pid), "t");
    return out;
  }, [rounds, usRounds, showThem, showUs, ours, t, trails, util, only, g, them, map, icons, scope, run]);

  const buys = [...new Set(rounds.map(([ri]) => them.rounds[ri].buy))];
  return (
    <Card>
      <SectionTitle sub="Every round that matches the filters, stacked on one map. Each dot is one player in one round at the chosen moment; the line behind it is their last 6 seconds. Positions come from what the match feed records and are estimated between sightings (faded dots). Both adds your team&apos;s rounds on the other side of the map, so their defense shows next to your attack.">
        Movement across rounds
      </SectionTitle>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {ours && (
          <Segmented
            value={who}
            onChange={setWho}
            options={[
              { value: "them", label: them.team.name },
              { value: "both", label: "Both" },
              { value: "us", label: ours.team.name },
            ]}
          />
        )}
        {!globalSide && <Segmented value={side} onChange={setSide} options={[{ value: "defender", label: "Defense" }, { value: "attacker", label: "Attack" }]} />}
        <div className="flex flex-wrap items-center gap-1.5">
          <Toggle on={trails} color={ACCENT} onClick={() => setTrails((x) => !x)}>Trails</Toggle>
          <Toggle on={util} color={ACCENT} onClick={() => setUtil((x) => !x)}>Abilities</Toggle>
        </div>
        <span className="text-[12.5px] text-slate-400">
          {showThem && (
            <>
              {them.team.name}: {rounds.length} {side === "attacker" ? "attack" : "defense"} rounds{buys.length && buys.length < 4 ? ` · ${buys.map((b) => BUY_LABEL[b]).join(", ")}` : ""}
            </>
          )}
          {showThem && showUs && " · "}
          {showUs && ours && `${ours.team.name}: ${usRounds.length} ${side === "attacker" ? "defense" : "attack"} rounds`}
        </span>
      </div>
      {comps.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12px] text-slate-400">Composition</span>
          <button onClick={() => setComp("any")} className={`rounded-md px-2.5 py-1 text-[13px] font-medium ${comp === "any" ? "bg-slate-200 text-slate-950" : "bg-canvas text-slate-500"}`}>
            Any
          </button>
          {comps.map(([c, n]) => (
            <button key={c} onClick={() => setComp(c)} title={c.replace(/,/g, ", ")} className={`flex items-center gap-0.5 rounded-md px-1.5 py-1 ${comp === c ? "bg-slate-200" : "bg-canvas opacity-70 hover:opacity-100"}`}>
              {c.split(",").map((a) => (
                <AgentName key={a} name={a} size={16} hideName />
              ))}
              <span className={`ml-1 text-[11px] tabular-nums ${comp === c ? "text-slate-700" : "text-slate-400"}`}>{n}</span>
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-3">
          {error ? (
            <div className="rounded-lg bg-canvas p-4 text-[13px] text-slate-500">No movement data for this map. Run the pipeline again to build it.</div>
          ) : loading ? (
            <div className="aspect-square animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <MapCanvas map={map} callouts>
              {svg}
            </MapCanvas>
          )}
          <div className="flex items-center gap-3">
            <button onClick={() => { if (t >= T_MAX) setT(0); setPlaying((p) => !p); }} className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-sky-400 text-[#0B1120]" aria-label={playing ? "Pause" : "Play"}>
              <Icon name={playing ? "pause" : "play"} size={16} />
            </button>
            <span className="w-12 font-display text-[20px] font-semibold tabular-nums">{clock(t)}</span>
            <input aria-label="Moment of the round" type="range" min={0} max={T_MAX} step={0.5} value={t} onChange={(e) => { setT(+e.target.value); setPlaying(false); }} className="flex-1" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] text-slate-400">Jump to</span>
            {[5, 15, 30, 60].map((x) => (
              <button key={x} onClick={() => { setT(x); setPlaying(false); }} className={`rounded-md px-2 py-1 text-[12px] font-medium tabular-nums ${Math.abs(t - x) < 0.3 ? "bg-slate-200 text-slate-950" : "bg-canvas text-slate-500"}`}>
                {clock(x)}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-3 text-[12px] text-slate-400">
              {showThem && showUs && ours && (
                <>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: OPP_C }} /> {them.team.name}</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> {ours.team.name}</span>
                </>
              )}
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> seen there</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300/35" /> estimated</span>
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Where each player is at {clock(t)}</span>
          <span className="text-[12px] text-slate-400">Click a player to show only them.</span>
          {players.map(([pid, n]) => {
            const on = only.includes(pid);
            const w = where.get(pid);
            const top = w ? [...w.zones.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3) : [];
            return (
              <button
                key={pid}
                onClick={() => setOnly((o) => (on ? o.filter((x) => x !== pid) : [...o, pid]))}
                aria-pressed={on}
                className={`flex flex-col gap-1.5 rounded-lg p-2.5 text-left transition-colors ${on ? "bg-sky-400/15 ring-1 ring-sky-400" : only.length ? "bg-canvas opacity-60 hover:opacity-100" : "bg-canvas hover:bg-slate-100"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900">
                    <AgentName name={agentOf.get(pid) ?? null} size={18} hideName />
                    {them.names[pid] ?? pid}
                  </span>
                  <span className="text-[11.5px] tabular-nums text-slate-400">{n} rds</span>
                </span>
                {top.map(([z, k]) => (
                  <span key={z} className="grid grid-cols-[1fr_auto] items-center gap-2 text-[12.5px] text-slate-600">
                    <span className="relative h-5 overflow-hidden rounded bg-slate-100/60">
                      <span className="absolute inset-y-0 left-0 rounded bg-sky-400/30" style={{ width: `${(k / Math.max(1, w!.n)) * 100}%` }} />
                      <span className="relative px-1.5 leading-5">{z}</span>
                    </span>
                    <span className="w-9 text-right tabular-nums">{Math.round((k / Math.max(1, w!.n)) * 100)}%</span>
                  </span>
                ))}
              </button>
            );
          })}
          {only.length > 0 && (
            <button onClick={() => setOnly([])} className="self-start text-[12px] text-slate-400 underline">
              Show all players
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}
