"use client";

import { useMemo, useState } from "react";
import { Page } from "@/components/Page";
import { Card, SectionTitle, Segmented } from "@/components/ui";
import { adviceFor, deviations, type Deviation } from "@/lib/insights";
import { fmtMetric, THEM_COLOR, US_COLOR } from "@/lib/format";
import type { League, TeamProfile } from "@/lib/types";
import { shortTeam } from "@/lib/playcall/names";

const THEM = THEM_COLOR;
const US = US_COLOR;
const GROUPS = ["All", "Rounds", "Duels", "Tempo", "Economy", "Utility", "Operator"] as const;

export default function UnusualPage() {
  return (
    <Page href="/opponent/metrics" title={({ them }) => `${shortTeam(them.team.name)} on every metric`}>
      {({ them, us, league }) => <Unusual them={them} us={us} league={league} />}
    </Page>
  );
}

function RangeRow({ d, league, usName, themName }: { d: Deviation; league: League; usName: string; themName: string }) {
  const base = league.metrics[d.key];
  const lo = Math.min(base.min, d.value, d.us ?? d.value);
  const hi = Math.max(base.max, d.value, d.us ?? d.value);
  const x = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;
  const strong = Math.abs(d.z) >= 1.5;
  return (
    <div className="grid items-center gap-x-6 gap-y-1 border-b border-slate-100 py-2.5 last:border-0 md:grid-cols-[minmax(11.25rem,16.25rem)_1fr_10.625rem]" title={strong ? adviceFor(d) : undefined}>
      <div className="flex flex-col">
        <span className="text-[0.875rem] font-medium text-slate-900">{d.label}</span>
        <span className="text-[0.7812rem] text-slate-400">
          Rank {d.rank} of {d.of}
        </span>
      </div>
      <div className="relative h-8">
        <div className="absolute left-0 right-0 top-1/2 h-0.5 -translate-y-1/2 bg-slate-200" />
        <div className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-slate-500" style={{ left: `${x(base.mean)}%` }} title={`League average ${fmtMetric(base.mean, d.kind)}`} />
        {d.us !== null && (
          <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x(d.us)}%`, background: US }} title={`${usName} ${fmtMetric(d.us, d.kind)}`} />
        )}
        <div
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-canvas"
          style={{ left: `${x(d.value)}%`, background: THEM, width: 14, height: 14 }}
          title={`${themName} ${fmtMetric(d.value, d.kind)}`}
        />
      </div>
      <span className="text-right tabular-nums text-[0.8125rem]">
        <b className="font-semibold" style={{ color: THEM }}>{fmtMetric(d.value, d.kind)}</b> <span className="text-slate-400">/ {fmtMetric(d.mean, d.kind)}</span>
        {d.us !== null && <b className="ml-2 font-semibold" style={{ color: US }}>{fmtMetric(d.us, d.kind)}</b>}
      </span>
    </div>
  );
}

function Unusual({ them, us, league }: { them: TeamProfile; us: TeamProfile; league: League | undefined }) {
  const [group, setGroup] = useState<(typeof GROUPS)[number]>("All");
  const devs = useMemo(() => deviations(them, league, us), [them, league, us]);
  if (!league) return <Card>League baseline not available.</Card>;
  const shown = devs.filter((d) => group === "All" || d.group === group);
  const top = devs.filter((d) => Math.abs(d.z) >= 1.2).slice(0, 4);
  return (
    <>
      <div className="grid gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-4">
        {top.map((d) => (
          <Card key={d.key} className="gap-2">
            <span className="text-[0.8125rem] text-slate-500">
              {d.label}, rank {d.rank} of {d.of}
            </span>
            <span className="text-[2.125rem] font-bold tracking-tight leading-none text-slate-950">{fmtMetric(d.value, d.kind)}</span>
            <span className="text-[0.8125rem] leading-snug text-slate-600">{adviceFor(d)}</span>
          </Card>
        ))}
      </div>
      <Card>
        <SectionTitle
          sub={`${league.teams.length} teams with 6+ maps in the ${league.circuit === "vct" ? "VCT" : "Game Changers"} data. The bar runs from the lowest to the highest team; the tick is the league average. Hover a row for advice.`}
          right={<Segmented value={group} onChange={setGroup} options={GROUPS.map((g) => ({ value: g, label: g }))} />}
        >
          Them, the league and us
        </SectionTitle>
        <div className="flex flex-wrap gap-4 text-[0.75rem] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: THEM }} /> {them.team.name}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: US }} /> {us.team.name}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 bg-slate-500" /> League average
          </span>
        </div>
        <div>
          {shown.map((d) => (
            <RangeRow key={d.key} d={d} league={league} usName={us.team.name} themName={them.team.name} />
          ))}
        </div>
      </Card>
    </>
  );
}
