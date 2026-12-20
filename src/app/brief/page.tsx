"use client";

import { useMemo } from "react";
import { useMatch } from "@/components/MatchContext";
import { Icon } from "@/components/ui";
import { adviceFor, deviations, threeThings } from "@/lib/insights";
import { predictVeto } from "@/lib/veto";
import { fmtMetric, num, pct, title } from "@/lib/format";
import type { League, TeamProfile } from "@/lib/types";

export default function BriefPage() {
  const { us, them, league } = useMatch();
  if (!us || !them) return <div className="p-10 text-slate-500">Loading brief…</div>;
  return <Brief us={us} them={them} league={league} />;
}

function Brief({ us, them, league }: { us: TeamProfile; them: TeamProfile; league: League | undefined }) {
  const things = useMemo(() => threeThings(them, league, us), [them, league, us]);
  const veto = useMemo(() => predictVeto(us, them, true), [us, them]);
  const devs = useMemo(() => deviations(them, league, us).filter((d) => Math.abs(d.z) >= 1).slice(0, 6), [them, league, us]);
  const maps = Object.entries(them.pool).sort((a, b) => b[1].w + b[1].l - (a[1].w + a[1].l)).slice(0, 8);
  const op = them.operator.holders[0];
  const ults = [...them.abilities].filter((a) => a.slot === "ULTIMATE").sort((a, b) => b.casts - a.casts).slice(0, 3);
  return (
    <div className="light mx-auto flex max-w-[1000px] flex-col gap-4 bg-white px-8 pb-10 pt-16 text-[13px] lg:pt-8 print:max-w-none print:p-0">
      <div className="flex items-start justify-between gap-4 border-b-4 pb-3" style={{ borderColor: "#0284C7" }}>
        <div>
          <div className="text-xs font-semibold tracking-wider text-slate-500">ONE-PAGE MATCH BRIEF</div>
          <h1 className="font-display text-3xl font-bold">
            {us.team.name} vs {them.team.name}
          </h1>
          <div className="text-slate-500">
            {them.team.name}: {them.team.series} series, {them.team.maps} maps, last played {them.team.last}. Map record{" "}
            {them.games.filter((g) => g.won).length}–{them.games.filter((g) => !g.won).length}.
          </div>
        </div>
        <button onClick={() => window.print()} className="flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 font-semibold text-white print:hidden">
          <Icon name="download" size={16} /> Save as PDF
        </button>
      </div>

      <section className="grid grid-cols-3 gap-3">
        {things.map((t) => (
          <div key={t.kind} className="flex flex-col gap-1 rounded-xl border p-3" style={{ borderTop: `4px solid ${t.color}` }}>
            <span className="text-[11px] font-bold uppercase" style={{ color: t.color }}>
              {t.kind}
            </span>
            <span className="font-display text-xl font-bold" style={{ color: t.color }}>
              {t.big} <span className="text-sm text-slate-600">{t.label}</span>
            </span>
            <span>{t.text}</span>
            <span className="font-semibold">→ {t.action}</span>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="font-display text-base font-bold">Predicted veto ({us.team.name} bans first)</h2>
        <div className="flex gap-1.5">
          {veto.map((v) => (
            <div key={v.step} className="flex-1 rounded-lg border p-2" style={{ background: v.who === "us" ? "#E0F2FE" : v.who === "them" ? "#FFF1F2" : "#F1F5F9" }}>
              <div className="text-[10px] font-bold text-slate-500">
                {v.step} · {v.who === "decider" ? "DECIDER" : `${v.who === "us" ? "US" : "THEM"} ${v.action.toUpperCase()}`}
              </div>
              <div className="font-bold">{title(v.map)}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-base font-bold">Their maps</h2>
          <table className="t">
            <thead>
              <tr>
                <th>Map</th>
                <th>Record</th>
                <th>Atk / def rounds</th>
                <th>Picks / bans</th>
              </tr>
            </thead>
            <tbody>
              {maps.map(([m, p]) => (
                <tr key={m}>
                  <th>{title(m)}</th>
                  <td className="tabular-nums">
                    {p.w}–{p.l}
                  </td>
                  <td className="tabular-nums">
                    {pct(p.atkW / Math.max(1, p.atkW + p.atkL))} / {pct(p.defW / Math.max(1, p.defW + p.defL))}
                  </td>
                  <td className="tabular-nums">
                    {p.picked} / {p.banned}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-base font-bold">Players</h2>
          <table className="t">
            <thead>
              <tr>
                <th>Player</th>
                <th>Agent</th>
                <th>KPR</th>
                <th>ADR</th>
                <th>Opening K–D</th>
              </tr>
            </thead>
            <tbody>
              {them.players.slice(0, 6).map((p) => (
                <tr key={p.id}>
                  <th>{p.name}</th>
                  <td className="font-semibold">
                    {title(p.agents[0]?.agent)}
                  </td>
                  <td className="tabular-nums">{num(p.kpr, 2)}</td>
                  <td className="tabular-nums">{num(p.adr, 0)}</td>
                  <td className="tabular-nums">
                    {p.fk}–{p.fd}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-base font-bold">What&rsquo;s unusual</h2>
          <ul className="flex flex-col gap-1.5">
            {devs.map((d) => (
              <li key={d.key}>
                <b>{d.label}</b>: {fmtMetric(d.value, d.kind)} (league {fmtMetric(d.mean, d.kind)}). {adviceFor(d)}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-base font-bold">Operator and utility</h2>
          <ul className="flex flex-col gap-1.5">
            {op && (
              <li>
                <b>{op.name}</b> holds the Operator: {op.rounds} rounds, {op.kills} kills, {op.fk} opening kills. Defense rounds with an Operator:{" "}
                {pct(them.metrics.op_rate_def)} (league {pct(league?.metrics.op_rate_def?.mean)}).
              </li>
            )}
            <li>
              Utility per round: {num(them.metrics.util_atk)} on attack, {num(them.metrics.util_def)} on defense. Ultimates per map {num(them.metrics.ult_per_map)}.
            </li>
            {ults.map((u) => {
              const top = Object.entries(u.situ).sort((a, b) => b[1] - a[1])[0];
              return (
                <li key={u.agent + u.ability}>
                  <b>{title(u.agent)}</b> {title(u.ability)}: {u.casts} uses{top ? `, mostly ${top[0].toLowerCase()}` : ""}.
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      <div className="text-[11px] text-slate-400">ValC9Scout · GRID esports data · generated {new Date().toISOString().slice(0, 10)}</div>
    </div>
  );
}
