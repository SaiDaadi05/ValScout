"use client";

import { useMemo, useState } from "react";
import { Page } from "@/components/Page";
import { Bar, Card, SectionTitle, Segmented, TextLink } from "@/components/ui";
import { threeThings } from "@/lib/insights";
import { activePool, predictVeto } from "@/lib/veto";
import { LOSS, pct, recordColor, smoothWr, THEM_COLOR as THEM, title, US_COLOR as US, WIN } from "@/lib/format";
import type { GameRow, PoolRow, TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";


export default function PlanPage() {
  return (
    <Page href="/plan" title={({ them }) => `${them.team.name}: what to plan for`}>
      {({ us, them, league, scope, usScope }) => <Plan us={us} them={them} league={league} scope={scope} usScope={usScope} />}
    </Page>
  );
}

/** Map records from the games in scope; pick and ban counts stay season-wide. */
function poolOf(games: GameRow[], season: Record<string, PoolRow>) {
  const out: Record<string, PoolRow> = {};
  for (const g of games) {
    const p = (out[g.map] ??= { ...(season[g.map] ?? { picked: 0, banned: 0, oppPicked: 0, decider: 0 }), w: 0, l: 0, rw: 0, rl: 0, atkW: 0, atkL: 0, defW: 0, defL: 0 } as PoolRow);
    p[g.won ? "w" : "l"]++;
    p.rw += g.score;
    p.rl += g.oscore;
    p.atkW += g.atkW;
    p.atkL += g.atkL;
    p.defW += g.defW;
    p.defL += g.defL;
  }
  return out;
}

function Plan({ us, them, league, scope, usScope }: { us: TeamProfile; them: TeamProfile; league: Parameters<typeof threeThings>[1]; scope: Scope; usScope: Scope }) {
  const themPool = useMemo(() => poolOf(scope.games, them.pool), [scope, them]);
  const usPool = useMemo(() => poolOf(usScope.games, us.pool), [usScope, us]);
  const things = useMemo(() => threeThings(them, league, us), [them, league, us]);
  const [first, setFirst] = useState<"us" | "them">("us");
  const defaultPool = useMemo(() => activePool(us, them), [us, them]);
  const [poolEdit, setPoolEdit] = useState<{ key: string; maps: string[] } | null>(null);
  const poolKey = `${us.team.id}-${them.team.id}`;
  const pool = poolEdit?.key === poolKey ? poolEdit.maps : defaultPool;
  const [editing, setEditing] = useState(false);
  const allMaps = useMemo(() => [...new Set([...Object.keys(us.pool), ...Object.keys(them.pool)])].sort(), [us, them]);
  const veto = useMemo(() => predictVeto(us, them, first === "us", pool), [us, them, first, pool]);
  const maps = useMemo(() => {
    const all = new Set([...Object.keys(usPool), ...Object.keys(themPool)]);
    return [...all]
      .map((m) => ({ m, u: usPool[m], t: themPool[m] }))
      .filter((x) => (x.t?.w ?? 0) + (x.t?.l ?? 0) + (x.u?.w ?? 0) + (x.u?.l ?? 0) > 0)
      .sort((a, b) => (b.t ? b.t.w + b.t.l : 0) - (a.t ? a.t.w + a.t.l : 0));
  }, [usPool, themPool]);
  const recent = scope.games.slice(0, 8);
  const total = scope.games.length;
  const wins = scope.games.filter((g) => g.won).length;

  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        {things.map((t) => (
          <Card key={t.kind + t.label} className="gap-2">
            <span className="text-[12px] text-slate-400">{t.kind}</span>
            <div className="flex flex-wrap items-baseline gap-2" title={t.text}>
              <span className="font-display text-[32px] font-semibold leading-none tracking-tight text-slate-950">{t.big}</span>
              <span className="text-[15px] font-medium text-slate-600">{t.label}</span>
            </div>
            <p className="text-[13.5px] leading-snug text-slate-700">{t.action}</p>
            <div className="mt-auto pt-1">
              <TextLink href={t.href}>Details →</TextLink>
            </div>
          </Card>
        ))}
      </div>

      <Card id="veto">
        <SectionTitle
          sub={`Built from both teams' veto history (${them.veto.series} ${them.team.name} vetoes). Pool: ${pool.map(title).join(", ")}.`}
          right={
            <>
              <Segmented
                value={first}
                onChange={setFirst}
                options={[
                  { value: "us", label: "We ban first" },
                  { value: "them", label: "They ban first" },
                ]}
              />
              <button onClick={() => setEditing((e) => !e)} className="rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-slate-500 hover:text-slate-800">
                {editing ? "Done" : "Edit pool"}
              </button>
            </>
          }
        >
          Predicted veto
        </SectionTitle>
        {editing && (
          <div className="flex flex-wrap gap-1.5">
            {allMaps.map((m) => {
              const on = pool.includes(m);
              return (
                <button
                  key={m}
                  onClick={() => setPoolEdit({ key: poolKey, maps: on ? pool.filter((x) => x !== m) : [...pool, m] })}
                  className={`rounded-md px-2.5 py-1 text-[13px] font-medium ${on ? "bg-sky-400 text-[#0B1120]" : "bg-canvas text-slate-500"}`}
                >
                  {title(m)}
                </button>
              );
            })}
            <button onClick={() => setPoolEdit(null)} className="px-2 text-[13px] font-medium text-sky-400">
              Reset
            </button>
          </div>
        )}
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {veto.map((v) => {
            const pick = v.action === "pick" || v.who === "decider";
            const who = v.who === "us" ? "We" : v.who === "them" ? "They" : "Decider";
            return (
              <li key={v.step} title={v.why} className={`flex list-none flex-col gap-1 rounded-lg px-3 py-2.5 ${pick ? "bg-slate-100" : "bg-canvas"}`}>
                <span className="text-[11.5px] text-slate-400">
                  {v.step}. <span style={{ color: v.who === "us" ? US : v.who === "them" ? THEM : undefined }}>{who}</span>
                  {v.who !== "decider" && ` ${v.action}`}
                </span>
                <span className={`text-[15px] font-semibold ${pick ? "text-slate-950" : "text-slate-500 line-through decoration-slate-400/60"}`}>{title(v.map)}</span>
                {v.who === "them" && <span className="text-[11.5px] text-slate-400">{pct(v.confidence)} likely</span>}
              </li>
            );
          })}
        </ol>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <SectionTitle sub="Map records under the current filters. Picks and bans come from every recorded veto.">Map pool</SectionTitle>
          <div className="overflow-x-auto">
            <table className="t min-w-[560px]">
              <thead>
                <tr>
                  <th>Map</th>
                  <th>{us.team.name}</th>
                  <th>{them.team.name}</th>
                  <th title="Times they picked / banned it">Their picks / bans</th>
                  <th>Edge</th>
                </tr>
              </thead>
              <tbody>
                {maps.map(({ m, u, t }) => {
                  const ue = u ? smoothWr(u.w, u.l) : 0.4;
                  const te = t ? smoothWr(t.w, t.l) : 0.4;
                  const small = (u ? u.w + u.l : 0) < 3 || (t ? t.w + t.l : 0) < 3;
                  const diff = ue - te;
                  const edge: [string, string | undefined] = Math.abs(diff) < 0.06 ? ["Even", undefined] : diff > 0 ? ["Ours", US] : ["Theirs", THEM];
                  return (
                    <tr key={m}>
                      <th className="font-medium">{title(m)}</th>
                      <td>{u ? <Bar value={u.w} max={u.w + u.l} color={US} label={<b className="font-semibold" style={{ color: recordColor(u.w, u.l) }}>{u.w}–{u.l}</b>} /> : <span className="text-slate-400">–</span>}</td>
                      <td>{t ? <Bar value={t.w} max={t.w + t.l} color={THEM} label={<b className="font-semibold" style={{ color: recordColor(t.w, t.l) }}>{t.w}–{t.l}</b>} /> : <span className="text-slate-400">–</span>}</td>
                      <td className="tabular-nums text-slate-500">
                        {t?.picked ?? 0} / {t?.banned ?? 0}
                      </td>
                      <td className="font-medium" style={{ color: edge[1] }} title={small ? "Small sample" : undefined}>
                        {edge[0]}
                        {small && <span className="text-slate-400">*</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <SectionTitle right={<span className="text-[12.5px] font-semibold" style={{ color: recordColor(wins, total - wins) }}>{wins}–{total - wins}</span>}>Recent maps</SectionTitle>
          <ul className="flex flex-col">
            {recent.map((g) => (
              <li key={g.gid} className="flex items-center gap-3 border-b border-slate-100 py-2 last:border-0" title={`${g.date} · ${g.event}`}>
                <span className="flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold text-[#0B1120]" style={{ background: g.won ? WIN : LOSS }}>{g.won ? "W" : "L"}</span>
                <span className="min-w-0 flex-1 truncate text-[13.5px]">
                  {title(g.map)} <span className="text-slate-400">vs</span> <span style={g.oppId === us.team.id ? { color: US } : undefined}>{g.opp}</span>
                </span>
                <span className="tabular-nums text-[13.5px] font-semibold" style={{ color: g.won ? WIN : LOSS }}>
                  {g.score}–{g.oscore}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
