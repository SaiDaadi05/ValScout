"use client";

import { Page } from "@/components/Page";
import { Bar, Card, SectionTitle } from "@/components/ui";
import { ACCENT, AGENT_ROLE, num, pct, rateColor, recordColor, title } from "@/lib/format";

/** K/D: green above 1.08, red below 0.92, yellow in between. */
const kdColor = (kd: number) => rateColor(kd, 1, 0.08);
import type { League, Player, TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";
import { playersInScope } from "@/lib/players";
import { AgentName } from "@/lib/icons";
import { useMemo } from "react";
import { shortTeam } from "@/lib/playcall/names";

export default function PlayersPage() {
  return (
    <Page href="/players/stats" title={({ them }) => `${shortTeam(them.team.name)} players`}>
      {({ them, league, scope }) => <Players them={them} league={league} scope={scope} />}
    </Page>
  );
}

function pctLabel(p: number) {
  if (p >= 0.5) return `Top ${Math.max(1, Math.round((1 - p) * 100))}% of league`;
  return `Bottom ${Math.max(1, Math.round(p * 100))}% of league`;
}

function role(p: Player) {
  return AGENT_ROLE[p.agents[0]?.agent ?? ""] ?? "Flex";
}

function scoutNote(p: Player, team: Player[]): string {
  const maxFk = Math.max(...team.map((x) => x.fkpr));
  const maxKpr = Math.max(...team.map((x) => x.kpr));
  if (p.op.rounds >= 20) return `Main Operator player (${p.op.rounds} rounds, ${p.op.kills} OP kills). Clear their angles with utility before peeking.`;
  if (p.fkpr === maxFk) return `Takes the most opening duels (${p.fk} opening kills vs ${p.fd} opening deaths). Expect early contact from them.`;
  if (p.kpr === maxKpr) return `Top fragger at ${p.kpr.toFixed(2)} kills per round. Deny them easy trades.`;
  if (p.clutch >= 20 && p.clutchW / p.clutch > 0.2) return `Dangerous in clutches: won ${p.clutchW} of ${p.clutch}. Play late rounds in pairs.`;
  if (p.utilPr >= 4) return `Utility engine at ${p.utilPr.toFixed(1)} casts per round. Killing them early takes away their team's setup.`;
  if (p.traded > 0.3) return `Often traded when they die (${pct(p.traded)}). They play close to teammates.`;
  return `Steady ${role(p).toLowerCase()} with ${p.kast ? pct(p.kast) : "–"} KAST.`;
}

function percentile(dist: number[] | undefined, v: number) {
  if (!dist || !dist.length) return null;
  let n = 0;
  for (const x of dist) if (x <= v) n++;
  return n / dist.length;
}

function Players({ them, league, scope }: { them: TeamProfile; league: League | undefined; scope: Scope }) {
  const all = useMemo(() => playersInScope(them, scope), [them, scope]);
  const ps = all.slice(0, 6);
  const max = (k: (p: Player) => number) => Math.max(...ps.map(k), 0.0001);
  const rows: { key: string; label: string; get: (p: Player) => number; fmt: (v: number) => string }[] = [
    { key: "kpr", label: "Kills / rd", get: (p) => p.kpr, fmt: (v) => v.toFixed(2) },
    { key: "adr", label: "Damage / rd", get: (p) => p.adr, fmt: (v) => v.toFixed(0) },
    { key: "fkpr", label: "First kills / rd", get: (p) => p.fkpr, fmt: (v) => v.toFixed(2) },
    { key: "kast", label: "KAST", get: (p) => p.kast, fmt: (v) => pct(v) },
  ];
  // league percentiles are season-wide, so they only apply when no filter narrows the rounds
  const dist = scope.narrowed ? undefined : league?.players;
  return (
    <>
      <div className="grid gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-3">
        {ps.map((p) => {
          const main = p.agents[0]?.agent;
          return (
            <Card key={p.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col">
                  <span className="text-[1.25rem] font-semibold tracking-tight text-slate-950">{p.name}</span>
                  <span className="text-[0.7812rem] text-slate-400" title={p.agents.slice(0, 4).map((a) => `${title(a.agent)} ${pct(a.rounds / p.rounds)}`).join(", ")}>
                    <AgentName name={main} size={18} /> · {role(p)}
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-[1.5rem] font-bold tabular-nums" style={{ color: kdColor(p.kd) }}>{num(p.kd, 2)}</span>
                  <span className="text-[0.7812rem] text-slate-400">K/D</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-5 gap-y-3 text-[0.7812rem]">
                {rows.map((r) => {
                  const pc = percentile(dist?.[r.key], r.get(p));
                  return (
                    <div key={r.label} className="flex flex-col gap-1" title={pc !== null ? pctLabel(pc) : undefined}>
                      <span className="flex justify-between text-slate-400">
                        {r.label} <span className="text-slate-900 tabular-nums">{r.fmt(r.get(p))}</span>
                      </span>
                      {/* with league ranks: green = top third of the league, red = bottom third */}
                      <Bar value={pc ?? r.get(p)} max={pc !== null ? 1 : max(r.get)} color={pc !== null ? rateColor(pc, 0.5, 0.17)! : ACCENT} width="100%" height={4} />
                    </div>
                  );
                })}
              </div>
              <p className="text-[0.8125rem] leading-snug text-slate-600">{scoutNote(p, ps)}</p>
            </Card>
          );
        })}
      </div>
      <Card>
        <SectionTitle sub="KAST counts rounds with a kill, survival or a trade (assists are not in the data feed). Card bars show league rank when no filter is on: green top third, red bottom third.">All players</SectionTitle>
        <div className="overflow-x-auto">
          <table className="t min-w-[53.75rem]">
            <thead>
              <tr>
                <th>Player</th>
                <th>Main agent</th>
                <th>KPR</th>
                <th>ADR</th>
                <th>K/D</th>
                <th>KAST</th>
                <th>HS%</th>
                <th>Opening K–D</th>
                <th>Traded</th>
                <th>Clutch</th>
                <th>3k+ rounds</th>
                <th>Ability dmg / rd</th>
              </tr>
            </thead>
            <tbody>
              {all.map((p) => (
                <tr key={p.id}>
                  <th className="font-semibold">{p.name}</th>
                  <td className="text-slate-500">
                    <AgentName name={p.agents[0]?.agent} size={18} />
                  </td>
                  <td className="tabular-nums">{num(p.kpr, 2)}</td>
                  <td className="tabular-nums">{num(p.adr, 0)}</td>
                  <td className="font-semibold tabular-nums" style={{ color: kdColor(p.kd) }}>{num(p.kd, 2)}</td>
                  <td className="tabular-nums">{pct(p.kast)}</td>
                  <td className="tabular-nums">{pct(p.hs)}</td>
                  <td className="font-semibold tabular-nums" style={{ color: recordColor(p.fk, p.fd) }}>
                    {p.fk}–{p.fd}
                  </td>
                  <td className="tabular-nums">{pct(p.traded)}</td>
                  <td className="tabular-nums">
                    {p.clutchW}/{p.clutch}
                  </td>
                  <td className="tabular-nums">{p.mk3}</td>
                  <td className="tabular-nums">{num(p.abilDmgPr, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
