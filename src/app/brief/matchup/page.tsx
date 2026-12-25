"use client";

import { useMemo } from "react";
import { Page } from "@/components/Page";
import { Card, SectionTitle } from "@/components/ui";
import { fmtMetric, num, pct, THEM_COLOR, title, US_COLOR } from "@/lib/format";
import { adviceFor, deviations, threeThings } from "@/lib/insights";
import type { League, TeamProfile } from "@/lib/types";
import { predictVeto } from "@/lib/veto";
import { shortTeam } from "@/lib/playcall/names";

export default function MatchupBriefPage() {
  return (
    <Page
      href="/brief/matchup"
      title={({ us, them }) => `${shortTeam(us.team.name)} v ${shortTeam(them.team.name)}`}
      actions={
        <button
          onClick={() => window.print()}
          className="border-b border-slate-300 text-[0.8125rem] text-slate-700 hover:border-slate-900 hover:text-slate-950 print:hidden"
        >
          Print or save PDF
        </button>
      }
    >
      {({ us, them, league }) => <Brief us={us} them={them} league={league} />}
    </Page>
  );
}

function Brief({ us, them, league }: { us: TeamProfile; them: TeamProfile; league: League | undefined }) {
  const things = useMemo(() => threeThings(them, league, us), [them, league, us]);
  const veto = useMemo(() => predictVeto(us, them, true), [us, them]);
  const devs = useMemo(
    () =>
      deviations(them, league, us)
        .filter((d) => Math.abs(d.z) >= 1)
        .slice(0, 6),
    [them, league, us],
  );
  const maps = Object.entries(them.pool)
    .sort((a, b) => b[1].w + b[1].l - (a[1].w + a[1].l))
    .slice(0, 8);
  const op = them.operator.holders[0];
  const ults = [...them.abilities]
    .filter((a) => a.slot === "ULTIMATE")
    .sort((a, b) => b.casts - a.casts)
    .slice(0, 3);
  const won = them.games.filter((g) => g.won).length;
  return (
    <>
      <p className="-mt-5 text-[0.875rem] text-slate-400">
        {them.team.name}: {them.team.series} series, {them.team.maps} maps, last played {them.team.last}. Map record {won}–{them.games.length - won}.
      </p>
      <div className="grid gap-x-10 gap-y-7 md:grid-cols-3 print:grid-cols-3">
        {things.map((t) => (
          <Card key={t.kind + t.label} className="gap-2">
            <span className="text-[0.8125rem] text-slate-500">{t.kind}</span>
            <span className="text-[1.625rem] font-bold leading-tight tracking-tight text-slate-950">
              {t.big} <span className="text-[0.9375rem] font-medium tracking-normal text-slate-600">{t.label}</span>
            </span>
            <span className="text-[0.8438rem] leading-snug text-slate-500">{t.text}</span>
            <span className="text-[0.875rem] font-semibold leading-snug text-slate-900">{t.action}</span>
          </Card>
        ))}
      </div>

      <Card>
        <SectionTitle>Predicted veto, {us.team.name} ban first</SectionTitle>
        <ol className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 xl:grid-cols-7 print:grid-cols-7">
          {veto.map((v) => (
            <li
              key={v.step}
              title={v.why}
              className={`flex list-none flex-col gap-0.5 border-t-2 pt-2.5 ${v.action === "pick" || v.who === "decider" ? "border-slate-500" : "border-slate-200"}`}
            >
              <span className="text-[0.7812rem] text-slate-400">
                {v.step}.{" "}
                <span style={{ color: v.who === "us" ? US_COLOR : v.who === "them" ? THEM_COLOR : undefined }}>
                  {v.who === "us" ? "We" : v.who === "them" ? "They" : "Decider"}
                </span>
                {v.who !== "decider" && ` ${v.action}`}
              </span>
              <span className="text-[1.1875rem] font-semibold tracking-tight text-slate-950">{title(v.map)}</span>
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-x-10 gap-y-7 xl:grid-cols-2 print:grid-cols-2">
        <Card>
          <SectionTitle>Their maps</SectionTitle>
          <table className="t">
            <thead>
              <tr>
                <th>Map</th>
                <th>Record</th>
                <th>Attack / defense rounds</th>
                <th>Picks / bans</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {maps.map(([m, p]) => (
                <tr key={m}>
                  <th className="font-medium">{title(m)}</th>
                  <td>
                    {p.w}–{p.l}
                  </td>
                  <td>
                    {pct(p.atkW / Math.max(1, p.atkW + p.atkL))} / {pct(p.defW / Math.max(1, p.defW + p.defL))}
                  </td>
                  <td>
                    {p.picked} / {p.banned}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card>
          <SectionTitle>Players</SectionTitle>
          <table className="t">
            <thead>
              <tr>
                <th>Player</th>
                <th>Agent</th>
                <th>Kills / round</th>
                <th>Damage / round</th>
                <th>Opening K–D</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {them.players.slice(0, 6).map((p) => (
                <tr key={p.id}>
                  <th className="font-medium">{p.name}</th>
                  <td>{title(p.agents[0]?.agent)}</td>
                  <td>{num(p.kpr, 2)}</td>
                  <td>{num(p.adr, 0)}</td>
                  <td>
                    {p.fk}–{p.fd}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card>
          <SectionTitle>What&rsquo;s unusual</SectionTitle>
          <ul className="flex flex-col gap-2 text-[0.875rem] leading-snug text-slate-600">
            {devs.map((d) => (
              <li key={d.key}>
                <b className="font-semibold text-slate-900">
                  {d.label} {fmtMetric(d.value, d.kind)}
                </b>
                , league {fmtMetric(d.mean, d.kind)}. {adviceFor(d)}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <SectionTitle>Operator and utility</SectionTitle>
          <ul className="flex flex-col gap-2 text-[0.875rem] leading-snug text-slate-600">
            {op && (
              <li>
                <b className="font-semibold text-slate-900">{op.name}</b> holds the Operator: {op.rounds} rounds, {op.kills} kills, {op.fk} opening kills.
                Defense rounds with an Operator: {pct(them.metrics.op_rate_def)}, league {pct(league?.metrics.op_rate_def?.mean)}.
              </li>
            )}
            <li>
              Utility per round: {num(them.metrics.util_atk)} on attack, {num(them.metrics.util_def)} on defense. Ultimates per map:{" "}
              {num(them.metrics.ult_per_map)}.
            </li>
            {ults.map((u) => {
              const top = Object.entries(u.situ).sort((a, b) => b[1] - a[1])[0];
              return (
                <li key={u.agent + u.ability}>
                  <b className="font-semibold text-slate-900">
                    {title(u.agent)} {title(u.ability)}
                  </b>
                  : {u.casts} uses{top ? `, mostly ${top[0].toLowerCase()}` : ""}.
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
