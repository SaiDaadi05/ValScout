"use client";

import { useMemo, useState } from "react";
import { Page } from "@/components/Page";
import { MapCanvas, type Line } from "@/components/MapCanvas";
import { Bar, Card, Icon, SectionTitle, Segmented, Stacked, Stat } from "@/components/ui";
import { ACCENT, num, pct, rateColor, SLOT_KEY, SLOT_ORDER, title } from "@/lib/format";
import type { AbilityRow, League, TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";
import { abilitiesInScope, agentPoolInScope } from "@/lib/abilities";
import { AbilityName, AgentName, useIcons } from "@/lib/icons";

type PhaseKey = "all" | "buy" | "early" | "mid" | "late";
const PHASES: { key: PhaseKey; label: string; from: number; to: number }[] = [
  { key: "all", label: "Whole round", from: -60, to: 999 },
  { key: "buy", label: "Buy phase", from: -60, to: 0 },
  { key: "early", label: "0–20 s", from: 0, to: 20 },
  { key: "mid", label: "20–50 s", from: 20, to: 50 },
  { key: "late", label: "50 s+", from: 50, to: 999 },
];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const SITU_COLOR: Record<string, string> = { "Execute / entry": "#38BDF8", "Post-plant": "#0284C7", "Site hold": "#64748B", Retake: "#CBD5E1" };

export default function UtilityPage() {
  return (
    <Page href="/utility" title={({ them }) => `${them.team.name} utility lab`}>
      {({ them, us, league, scope, usScope }) => <Lab them={them} us={us} league={league} scope={scope} usScope={usScope} />}
    </Page>
  );
}

function perRound(rounds: Scope["rounds"], side: "attacker" | "defender", key: "util" | "ult") {
  const rs = rounds.filter((r) => r.side === side);
  return rs.length ? rs.reduce((a, r) => a + r[key], 0) / rs.length : null;
}

function Lab({ them, us, league, scope, usScope }: { them: TeamProfile; us: TeamProfile; league: League | undefined; scope: Scope; usScope: Scope }) {
  const all = useMemo(() => abilitiesInScope(them, scope), [them, scope]);
  const pool = useMemo(() => agentPoolInScope(them, scope), [them, scope]);
  const agents = pool.filter((a) => a.maps >= (scope.games.length > 8 ? 2 : 1));
  const [agentSel, setAgent] = useState<string | null>(null);
  const agent = agents.find((a) => a.agent === agentSel)?.agent ?? agents[0]?.agent ?? "";
  const rows = all.filter((a) => a.agent === agent).sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  const [abil, setAbil] = useState<string | null>(null);
  const sel = rows.find((r) => r.ability === abil) ?? rows[0];
  const mapsForAgent = (() => {
    const c = new Map<string, number>();
    for (const [m, sp] of Object.entries(them.spatial)) {
      if (scope.map && m !== scope.map) continue;
      const n = sp.casts.filter((x) => x[5] === agent && scope.roundOk(x[9]) && scope.playerOk(x[6])).length;
      if (n) c.set(m, n);
    }
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  })();
  const [mapSel, setMapSel] = useState<string | null>(null);
  const [castSide, setCastSide] = useState<"both" | "attacker" | "defender">("both");
  const [phase, setPhase] = useState<PhaseKey>("all");
  const map = mapsForAgent.find(([m]) => m === mapSel)?.[0] ?? mapsForAgent[0]?.[0];
  const ults = all.filter((a) => a.slot === "ULTIMATE").sort((a, b) => b.casts - a.casts);
  // league per-round rates are season-wide, so only compare when nothing narrows the rounds
  const lgPer = (r: AbilityRow) => (scope.narrowed ? null : league?.abilityPerRound[`${r.agent}|${r.ability}|${r.slot}`] ?? null);
  const takeaways = (() => {
    const out: string[] = [];
    const withLg = rows.map((r) => ({ r, lg: lgPer(r) })).filter((x) => x.lg && x.r.casts >= 15);
    const hi = [...withLg].sort((a, b) => b.r.perRound / b.lg! - a.r.perRound / a.lg!)[0];
    if (hi && hi.r.perRound / hi.lg! > 1.15) out.push(`They use ${title(hi.r.ability)} ${pct(hi.r.perRound / hi.lg! - 1)} more than the average ${title(agent)}.`);
    const lo = [...withLg].sort((a, b) => a.r.perRound / a.lg! - b.r.perRound / b.lg!)[0];
    if (lo && lo !== hi && lo.r.perRound / lo.lg! < 0.85) out.push(`${title(lo.r.ability)} is used ${pct(1 - lo.r.perRound / lo.lg!)} less than the league average.`);
    const entry = [...rows].filter((r) => r.casts >= 15).sort((a, b) => b.preContact / b.casts - a.preContact / a.casts)[0];
    if (entry && entry.preContact / entry.casts > 0.6) out.push(`${pct(entry.preContact / entry.casts)} of ${title(entry.ability)} casts come before the first kill: it is how they open the round.`);
    const pp = [...rows].filter((r) => r.casts >= 15).sort((a, b) => b.postPlant / b.casts - a.postPlant / a.casts)[0];
    if (pp && pp.postPlant / pp.casts > 0.25) out.push(`${title(pp.ability)} is saved for after the plant ${pct(pp.postPlant / pp.casts)} of the time. Expect it on retakes.`);
    if (sel?.zones) {
      const z = Object.entries(sel.zones).sort((a, b) => b[1] - a[1])[0];
      if (z) out.push(`Most ${title(sel.ability)} casts are thrown from ${z[0]}.`);
    }
    return out.slice(0, 3);
  })();
  const carriers = useMemo(() => {
    const per = new Map<string, { rounds: number; util: number; ult: number; abil: Map<number, number> }>();
    for (const r of scope.rounds)
      for (const line of r.ps ?? []) {
        if (!scope.playerOk(line[0])) continue;
        const x = per.get(line[0]) ?? { rounds: 0, util: 0, ult: 0, abil: new Map() };
        x.rounds++;
        x.util += line[10];
        x.ult += line[11];
        per.set(line[0], x);
      }
    for (const [ri, pid, k] of them.castLog ?? []) {
      if (!scope.okRound[ri]) continue;
      const x = per.get(pid);
      if (x) x.abil.set(k, (x.abil.get(k) ?? 0) + 1);
    }
    return them.core
      .filter((pid) => (per.get(pid)?.rounds ?? 0) > 0)
      .map((pid) => {
        const x = per.get(pid)!;
        const abil = [...x.abil.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => {
          const [ag, ab, slot] = them.castKeys![k];
          return { agent: ag, ability: ab, slot, casts: n };
        });
        return { id: pid, name: them.names[pid], rounds: x.rounds, utilPr: x.util / x.rounds, ultPr: x.ult / x.rounds, abilities: abil };
      })
      .sort((a, b) => b.utilPr - a.utilPr);
  }, [them, scope]);
  const selAbility = sel?.ability;
  const timing = (() => {
    const out: [number, 0 | 1][] = [];
    for (const [m, sp] of Object.entries(them.spatial)) {
      if (scope.map && m !== scope.map) continue;
      for (const c of sp.casts) if (c[5] === agent && c[4] === selAbility && scope.roundOk(c[9]) && scope.playerOk(c[6])) out.push([c[2], c[3]]);
    }
    return out;
  })();
  const icons = useIcons();
  const castPts = (() => {
    if (!map || !selAbility) return { pts: [], lines: [] as Line[] };
    const ph = PHASES.find((p) => p.key === phase)!;
    const cs = them.spatial[map].casts.filter(
      (c) => c[5] === agent && c[4] === selAbility && scope.roundOk(c[9]) && scope.playerOk(c[6]) && (castSide === "both" || (castSide === "attacker" ? c[3] === 0 : c[3] === 1)) && c[2] >= ph.from && c[2] < ph.to,
    );
    const lines: Line[] = (cs.length > 120 ? [] : cs).filter((c) => c[8]).map((c) => ({ a: [c[0], c[1]] as [number, number], b: [c[0] + c[8]![0] * 0.045, c[1] + c[8]![1] * 0.045] as [number, number], color: c[3] === 0 ? ACCENT : "#94A3B8", width: 2, arrow: true }));
    const icon = icons.ability(selAbility)?.src;
    const big = icon && cs.length <= 160;
    return { pts: cs.map((c) => ({ u: c[0], v: c[1], r: big ? 12 : 6, icon: big ? icon : undefined, color: c[3] === 0 ? ACCENT : "#94A3B8", title: `${them.names[c[6]] ?? ""}, ${c[3] === 0 ? "attack" : "defense"}, ${c[2] < 0 ? "buy phase" : clock(c[2])}` })), lines };
  })();

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Stat label="Utility / attack round" value={num(perRound(scope.rounds, "attacker", "util"))} sub={`League ${num(league?.metrics.util_atk?.mean)} · ${us.team.name} ${num(perRound(usScope.rounds, "attacker", "util"))}`} />
        <Stat label="Utility / defense round" value={num(perRound(scope.rounds, "defender", "util"))} sub={`League ${num(league?.metrics.util_def?.mean)} · ${us.team.name} ${num(perRound(usScope.rounds, "defender", "util"))}`} />
        <Stat label="Ultimates per map" value={num(scope.narrowed ? null : them.metrics.ult_per_map)} sub={`League ${num(league?.metrics.ult_per_map?.mean)}`} />
        <Stat label="Ult orbs per map" value={num(scope.narrowed ? null : them.metrics.orbs_per_map)} sub={`League ${num(league?.metrics.orbs_per_map?.mean)}`} />
        <Stat label="Ability damage share" value={pct(scope.narrowed ? null : them.metrics.ability_dmg_share, 1)} sub={`League ${pct(league?.metrics.ability_dmg_share?.mean, 1)}`} />
      </div>

      <Card>
        <SectionTitle step="1" hint="Everything below is for this agent. The number is maps they played on it.">Pick an agent</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {agents.map((a) => {
            const on = a.agent === agent;
            return (
              <button
                key={a.agent}
                onClick={() => { setAgent(a.agent); setAbil(null); setMapSel(null); }}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${on ? "bg-sky-400 text-[#0B1120]" : "bg-canvas text-slate-600 hover:text-slate-900"}`}
              >
                <AgentName name={a.agent} size={20} /> <span className={on ? "text-[#0B1120]/60" : "text-slate-400"}>{a.maps}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card>
        <SectionTitle step="3" hint={`How much they use each ${title(agent)} ability compared with every ${title(agent)} in the league. Click a row to see it on the map above.`}>{title(agent)} abilities vs the league</SectionTitle>
        <div className="overflow-x-auto">
          <table className="t min-w-[820px]">
            <thead>
              <tr>
                <th>Key</th>
                <th>Ability</th>
                <th title="Casts per round played on this agent">Uses / round</th>
                <th title="Compared with every player on this agent in the league">vs league</th>
                <th>Attack / defense</th>
                <th title="Share of casts before the first kill of the round">Before 1st kill</th>
                <th title="Round win % in rounds where it was used">Round win % when used</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const lg = lgPer(r);
                const d = lg ? r.perRound / lg - 1 : null;
                const on = sel?.ability === r.ability;
                return (
                  <tr key={r.ability + r.slot} onClick={() => { setAbil(r.ability); document.getElementById("where-when")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className={`cursor-pointer ${on ? "bg-slate-50" : ""}`}>
                    <td>
                      <span className={`flex h-7 w-7 items-center justify-center rounded-md font-semibold ${on ? "bg-sky-400 text-[#0B1120]" : "bg-slate-100 text-slate-700"}`}>
                        {SLOT_KEY[r.slot] ?? "?"}
                      </span>
                    </td>
                    <th className="font-semibold">
                      <AbilityName name={r.ability} size={20} />
                    </th>
                    <td className="font-semibold tabular-nums">{num(r.perRound, 2)}</td>
                    <td>
                      {d === null ? (
                        "–"
                      ) : (
                        <span className={`tabular-nums ${Math.abs(d) < 0.12 ? "text-slate-400" : "text-slate-900"}`} title={`League ${num(lg, 2)}`}>
                          {d > 0 ? "+" : ""}
                          {(d * 100).toFixed(0)}%
                        </span>
                      )}
                    </td>
                    <td className="tabular-nums">
                      {num(r.atkPerRound, 2)} <span className="text-slate-400">/</span> {num(r.defPerRound, 2)}
                    </td>
                    <td className="tabular-nums">{pct(r.preContact / r.casts)}</td>
                    <td className="font-semibold tabular-nums" style={{ color: rateColor(r.usedRounds ? r.usedWon / r.usedRounds : null) }}>{pct(r.usedWon / Math.max(1, r.usedRounds))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {sel && (
        <Card id="where-when">
          <SectionTitle
            step="2"
            hint="Pick an ability: where they use it, and when in the round they throw it."
            right={
              <div className="flex flex-wrap gap-1.5">
                {mapsForAgent.map(([m, n]) => (
                  <button key={m} onClick={() => setMapSel(m)} title={`${n} uses on ${title(m)}`} className={`rounded-md px-2.5 py-1 text-xs font-medium ${m === map ? "bg-slate-200 text-slate-950" : "bg-canvas text-slate-500"}`}>
                    {title(m)}
                  </button>
                ))}
              </div>
            }
          >
            Where and when
          </SectionTitle>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Ability">
            {rows.map((r) => {
              const on = sel.ability === r.ability;
              return (
                <button key={r.ability + r.slot} role="radio" aria-checked={on} onClick={() => setAbil(r.ability)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[13.5px] font-semibold ${on ? "bg-sky-400 text-[#0B1120]" : "bg-canvas text-slate-600 hover:text-slate-900"}`}>
                  <span className={`flex h-5 w-5 items-center justify-center rounded text-[11px] ${on ? "bg-[#0B1120]/20" : "bg-slate-100"}`}>{SLOT_KEY[r.slot] ?? "?"}</span>
                  <AbilityName name={r.ability} size={18} />
                  <span className={`text-[12px] font-medium tabular-nums ${on ? "text-[#0B1120]/70" : "text-slate-400"}`}>{num(r.perRound, 2)}/rd</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented value={castSide} onChange={setCastSide} options={[{ value: "both", label: "Both sides" }, { value: "attacker", label: "Attack" }, { value: "defender", label: "Defense" }]} />
            <Segmented value={phase} onChange={setPhase} options={PHASES.map((p) => ({ value: p.key, label: p.label }))} />
          </div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
            <div className="flex flex-col gap-2">
              {map ? <MapCanvas map={map} callouts layers={[{ id: "c", kind: "dots", points: castPts.pts, color: ACCENT, opacity: 0.9 }]} lines={castPts.lines} /> : <div className="text-slate-500">No positions.</div>}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-slate-600">
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: ACCENT }} /> Used on attack</span>
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-slate-400" /> Used on defense</span>
                <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-slate-400" /> arrow = where they aimed</span>
                <span className="text-slate-400">{castPts.pts.length} uses shown · hover a dot for who and when</span>
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <WhenThrown casts={timing} phase={PHASES.find((p) => p.key === phase)!} />
              <div className="grid grid-cols-3 gap-2">
                <MiniStat label="Before first kill" value={pct(sel.preContact / Math.max(1, sel.casts))} />
                <MiniStat label="After the plant" value={pct(sel.postPlant / Math.max(1, sel.casts))} />
                <MiniStat label="Round won when used" value={pct(sel.usedWon / Math.max(1, sel.usedRounds))} color={rateColor(sel.usedRounds ? sel.usedWon / sel.usedRounds : null)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Where it&apos;s used from</span>
                {Object.entries(sel.zones).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([z, n]) => (
                  <div key={z} className="grid grid-cols-[120px_1fr] items-center gap-2 text-[13px]">
                    <span className="truncate font-medium">{z}</span>
                    <Bar value={n} max={Math.max(...Object.values(sel.zones))} color={ACCENT} width="100%" label={n} />
                  </div>
                ))}
              </div>
              {takeaways.length > 0 && <StandsOut agent={agent} items={takeaways} />}
            </div>
          </div>
        </Card>
      )}

      <Card>
        <SectionTitle step="4" hint="When each team uses its ultimate: on entry, holding a site, after the plant, or on a retake.">Ultimates</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          {ults.slice(0, 8).map((u) => {
            const parts = Object.entries(u.situ).map(([k, v]) => ({ label: k, value: v, color: SITU_COLOR[k] ?? "#94A3B8" }));
            return (
              <div key={u.agent + u.ability + u.slot} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between text-[13px]">
                  <span>
                    <AgentName name={u.agent} size={18} hideName /> <AbilityName name={u.ability} size={16} />
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {u.casts} used · <b className="font-semibold" style={{ color: rateColor(u.usedRounds ? u.usedWon / u.usedRounds : null) }}>{pct(u.usedWon / Math.max(1, u.usedRounds))} won</b>
                  </span>
                </div>
                <Stacked parts={parts} />
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
          {Object.entries(SITU_COLOR).map(([k, c]) => (
            <span key={k} className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
              {k}
            </span>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle step="5" hint="Each player's utility per round and the abilities they use most.">Who carries the utility</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {carriers.slice(0, 6).map((p) => (
            <div key={p.id} className="flex flex-col gap-2 rounded-lg bg-canvas p-3">
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{p.name}</span>
                <span className="text-[12.5px] text-slate-400">{num(p.utilPr, 1)} per round</span>
              </div>
              {p.abilities.slice(0, 4).map((a) => (
                <div key={a.agent + a.ability + a.slot} className="grid grid-cols-[1fr_110px] items-center gap-2 text-[13px]">
                  <span className="truncate">
                    <span className="mr-1 text-slate-400">{SLOT_KEY[a.slot]}</span>
                    <AbilityName name={a.ability} size={16} />
                  </span>
                  <Bar value={a.casts} max={p.abilities[0].casts} color={ACCENT} width={60} label={a.casts} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

/** Key findings for the agent, styled to stand out from the rest of the page. */
function StandsOut({ agent, items }: { agent: string; items: string[] }) {
  // bold every number and percentage so the finding reads at a glance
  const rich = (t: string) => t.split(/(\d+(?:\.\d+)?%?)/).map((part, i) => (/^\d/.test(part) ? <b key={i} className="font-display text-[17px] font-bold text-sky-300">{part}</b> : part));
  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-gradient-to-br from-sky-400/20 to-sky-400/5 p-4 ring-1 ring-sky-400/50">
      <span className="flex items-center gap-2 font-display text-[16px] font-bold uppercase tracking-wide text-sky-300">
        <Icon name="spark" size={18} /> What stands out on {title(agent)}
      </span>
      <ul className="flex flex-col gap-2">
        {items.map((t) => (
          <li key={t} className="flex gap-2.5 text-[14.5px] leading-snug text-slate-900">
            <span className="mt-[8px] h-2 w-2 flex-none rounded-full bg-sky-400" />
            <span>{rich(t)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex flex-col rounded-lg bg-canvas px-3 py-2">
      <span className="text-[11.5px] text-slate-400">{label}</span>
      <span className="font-display text-[20px] font-semibold tabular-nums text-slate-950" style={color ? { color } : undefined}>{value}</span>
    </div>
  );
}

const BIN = 5;
const BINS = 21; // buy phase, then 0-5 ... 95-100

/** When in the round an ability is thrown: attack above the line, defense below, 5-second bars. */
function WhenThrown({ casts, phase }: { casts: [number, 0 | 1][]; phase: { from: number; to: number; label: string } }) {
  const bins = [new Array(BINS).fill(0), new Array(BINS).fill(0)];
  const times: number[][] = [[], []];
  for (const [t, s] of casts) {
    const i = t < 0 ? 0 : Math.min(BINS - 1, 1 + Math.floor(t / BIN));
    bins[s][i]++;
    times[s].push(t);
  }
  const max = Math.max(1, ...bins[0], ...bins[1]);
  const W = 14;
  const H = 46;
  const x = (t: number) => (t < 0 ? 0 : (1 + Math.min(t, (BINS - 1) * BIN) / BIN) * W);
  const q = (a: number[], p: number) => {
    const s = [...a].sort((m, n) => m - n);
    return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null;
  };
  const fmt = (t: number | null) => (t === null ? "–" : t < 0 ? "buy phase" : clock(t));
  const line = (s: 0 | 1) => {
    const n = times[s].length;
    if (!n) return null;
    const buy = times[s].filter((t) => t < 0).length;
    return (
      <span>
        <b className="text-slate-900">{s === 0 ? "Attack" : "Defense"}</b>: usually at <b className="text-slate-900">{fmt(q(times[s], 0.5))}</b>, half between {fmt(q(times[s], 0.25))} and {fmt(q(times[s], 0.75))}
        {buy / n > 0.15 ? `, ${Math.round((buy / n) * 100)}% in the buy phase` : ""}.
      </span>
    );
  };
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">When they throw it</span>
      <svg viewBox={`0 0 ${BINS * W + 30} ${H * 2 + 26}`} className="w-full">
        <defs>
          <linearGradient id="wt-atk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7DD3FC" />
            <stop offset="1" stopColor="#0284C7" />
          </linearGradient>
          <linearGradient id="wt-def" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#64748B" />
            <stop offset="1" stopColor="#CBD5E1" />
          </linearGradient>
        </defs>
        <g transform="translate(30 0)">
          {/* grid lines and count labels */}
          {[0.5, 1].map((f) => (
            <g key={f}>
              <line x1={0} x2={BINS * W} y1={H - f * H} y2={H - f * H} stroke="#334155" strokeDasharray="2 4" />
              <line x1={0} x2={BINS * W} y1={H + f * H} y2={H + f * H} stroke="#334155" strokeDasharray="2 4" />
              <text x={-4} y={H - f * H + 3} fontSize={8} fill="#64748B" textAnchor="end">{Math.round(max * f)}</text>
              <text x={-4} y={H + f * H + 3} fontSize={8} fill="#64748B" textAnchor="end">{Math.round(max * f)}</text>
            </g>
          ))}
          <text x={BINS * W - 2} y={9} fontSize={8.5} fill="#7DD3FC" textAnchor="end" fontWeight={700}>ATTACK</text>
          <text x={BINS * W - 2} y={H * 2 - 3} fontSize={8.5} fill="#94A3B8" textAnchor="end" fontWeight={700}>DEFENSE</text>
          {/* bars: brighter inside the chosen part of the round */}
          {bins[0].map((v, i) => {
            const t0 = i === 0 ? -1 : (i - 1) * BIN;
            const inPhase = t0 >= phase.from && t0 < phase.to;
            const h = (v / max) * (H - 2);
            return (
              <rect key={`a${i}`} x={i * W + 1.5} y={H - h} width={W - 3} height={Math.max(0, h)} rx={3} fill="url(#wt-atk)" opacity={inPhase ? 1 : 0.3}>
                <title>{`Attack, ${i === 0 ? "buy phase" : `${clock(t0)}–${clock(t0 + BIN)}`}: ${v}`}</title>
              </rect>
            );
          })}
          {bins[1].map((v, i) => {
            const t0 = i === 0 ? -1 : (i - 1) * BIN;
            const inPhase = t0 >= phase.from && t0 < phase.to;
            const h = (v / max) * (H - 2);
            return (
              <rect key={`d${i}`} x={i * W + 1.5} y={H + 1} width={W - 3} height={Math.max(0, h)} rx={3} fill="url(#wt-def)" opacity={inPhase ? 1 : 0.3}>
                <title>{`Defense, ${i === 0 ? "buy phase" : `${clock(t0)}–${clock(t0 + BIN)}`}: ${v}`}</title>
              </rect>
            );
          })}
          <line x1={0} x2={BINS * W} y1={H + 0.5} y2={H + 0.5} stroke="#64748B" />
          <line x1={W} x2={W} y1={0} y2={H * 2} stroke="#475569" strokeDasharray="3 3" />
          {/* median markers */}
          {([0, 1] as const).map((sd) => {
            const m = q(times[sd], 0.5);
            if (m === null) return null;
            const mx = x(m) + W / 2;
            return (
              <g key={`m${sd}`}>
                <line x1={mx} x2={mx} y1={sd === 0 ? 0 : H} y2={sd === 0 ? H : H * 2} stroke="#F8FAFC" strokeWidth={1.5} strokeDasharray="4 3" />
                <rect x={mx - 17} y={sd === 0 ? 0 : H * 2 - 13} width={34} height={13} rx={6.5} fill="#F8FAFC" />
                <text x={mx} y={sd === 0 ? 9.5 : H * 2 - 3.5} fontSize={8.5} fontWeight={700} textAnchor="middle" fill="#0B1120">{fmt(m) === "buy phase" ? "Buy" : fmt(m)}</text>
              </g>
            );
          })}
          {[
            [-1, "Buy"],
            [20, "0:20"],
            [40, "0:40"],
            [60, "1:00"],
            [80, "1:20"],
          ].map(([t, l]) => (
            <text key={l} x={(t as number) < 0 ? W / 2 : x(t as number)} y={H * 2 + 16} fontSize={9.5} fill="#94A3B8" textAnchor={(t as number) < 0 ? "middle" : "start"}>
              {l}
            </text>
          ))}
        </g>
      </svg>
      <div className="flex flex-col gap-1 text-[13px] text-slate-600">
        {line(0)}
        {line(1)}
        {!casts.length && <span>No uses in this selection.</span>}
      </div>
      <span className="text-[11.5px] text-slate-400">Attack above the line, defense below. Each bar is 5 seconds; the white tag marks the usual time. Bars outside the chosen part of the round are dimmed.</span>
    </div>
  );
}
