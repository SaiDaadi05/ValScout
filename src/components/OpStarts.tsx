"use client";

import { useMemo, useState } from "react";
import { MapCanvas } from "./MapCanvas";
import { Segmented } from "./ui";
import { useMapMeta, useTracks } from "@/lib/useData";
import { posAt } from "@/lib/walk";
import { zoneOf } from "@/lib/zones";
import { ACCENT, BUY_LABEL, title } from "@/lib/format";
import type { Scope } from "@/lib/filters";
import type { Buy, OpSource, RoundRow, Side, TeamProfile } from "@/lib/types";

type RoundKind = "any" | "pistol" | "afterWin" | "afterLoss" | "first" | "second";
const KINDS: { key: RoundKind; label: string; ok: (r: RoundRow) => boolean }[] = [
  { key: "any", label: "Any", ok: () => true },
  { key: "afterWin", label: "After a win", ok: (r) => r.after === true },
  { key: "afterLoss", label: "After a loss", ok: (r) => r.after === false },
  { key: "pistol", label: "Round after pistol", ok: (r) => r.rn === 2 || r.rn === 14 },
  { key: "first", label: "First half", ok: (r) => r.rn <= 12 },
  { key: "second", label: "Second half", ok: (r) => r.rn > 12 },
];
const BUY_OPTS: { value: Buy | "any"; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "eco", label: "Eco" },
  { value: "half", label: "Half buy" },
  { value: "full", label: "Full buy" },
];

function Chips<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-[110px] truncate text-[12px] text-slate-400">{label}</span>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={value === o.value} className={`rounded-md px-2.5 py-1 text-[12.5px] font-medium ${value === o.value ? "bg-sky-400 text-[#0B1120]" : "bg-canvas text-slate-500 hover:text-slate-800"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const SRC: Record<OpSource, string> = { b: "Bought", k: "Kept", a: "Picked up after a round*", m: "Picked up mid-round*" };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Where the Operator player stands a few seconds into each Operator round, from movement tracks. */
export function OpStarts({ them, map, scope }: { them: TeamProfile; map: string; scope: Scope }) {
  const { data, loading, error } = useTracks(them.team.id, map);
  const { data: meta } = useMapMeta(map);
  const [t, setT] = useState<"5" | "10" | "20">("10");
  const [side, setSide] = useState<Side | "both">("defender");
  const [obuy, setObuy] = useState<Buy | "any">("any");
  const [buy, setBuy] = useState<Buy | "any">("any");
  const [kind, setKind] = useState<RoundKind>("any");
  const rows = useMemo(() => {
    if (!data) return [];
    const out: { ri: number; pid: string; src: OpSource; u: number; v: number; zone: string }[] = [];
    for (const [ri, s, tr] of data.rounds) {
      const r = them.rounds[ri];
      if (!r || !scope.okRound[ri] || !r.oph?.length) continue;
      if (side !== "both" && (s === 0 ? "attacker" : "defender") !== side) continue;
      if (obuy !== "any" && r.obuy !== obuy) continue;
      if (buy !== "any" && r.buy !== buy) continue;
      if (!KINDS.find((k) => k.key === kind)!.ok(r)) continue;
      r.oph.forEach((pid, i) => {
        const f = tr[pid];
        if (!f || !scope.playerOk(pid)) return;
        const p = posAt(f, +t, null, false) ?? posAt(f, +t, null, true);
        if (!p) return;
        out.push({ ri, pid, src: ((r.ops ?? "")[i] as OpSource) || "b", u: p.u, v: p.v, zone: zoneOf(meta, p.u, p.v) });
      });
    }
    return out;
  }, [data, them, scope, side, obuy, buy, kind, t, meta]);
  const zones = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of rows) c.set(r.zone, (c.get(r.zone) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [rows]);
  const gameOf = useMemo(() => new Map(them.games.map((g) => [g.gid, g])), [them]);
  const pts = rows.map((x) => {
    const r = them.rounds[x.ri];
    return { u: x.u, v: x.v, r: 9, color: ACCENT, ring: !r.won, title: `${them.names[x.pid] ?? ""}, round ${r.rn}, ${BUY_LABEL[r.buy].toLowerCase()} vs ${BUY_LABEL[r.obuy].toLowerCase()}, ${SRC[x.src].replace("*", " (inferred)").toLowerCase()}, round ${r.won ? "won" : "lost"}` };
  });
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.9fr)]">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented value={side} onChange={setSide} options={[{ value: "defender", label: "Defense" }, { value: "attacker", label: "Attack" }, { value: "both", label: "Both" }]} />
          <Segmented value={t} onChange={setT} options={[{ value: "5", label: "At 0:05" }, { value: "10", label: "At 0:10" }, { value: "20", label: "At 0:20" }]} />
        </div>
        <Chips label={`${them.team.name} buy`} value={buy} onChange={setBuy} options={BUY_OPTS} />
        <Chips label="Opponent's buy" value={obuy} onChange={setObuy} options={BUY_OPTS} />
        <Chips label="Round" value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.key, label: k.label }))} />
        {error ? (
          <div className="rounded-lg bg-canvas p-4 text-[13px] text-slate-500">No movement data. Run the pipeline again.</div>
        ) : loading ? (
          <div className="aspect-square animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <MapCanvas map={map} callouts layers={[{ id: "ops", kind: "dots", points: pts, color: ACCENT }]} />
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-slate-600">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-sky-400" /> Operator player, round won</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-[3px] border-sky-400" /> round lost</span>
          <span className="text-slate-400">One dot per Operator round, at {clock(+t)} after barriers drop</span>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Usually starts</span>
          {zones.map(([z, n]) => (
            <div key={z} className="grid grid-cols-[1fr_auto] items-center gap-2 text-[13px]">
              <span className="relative h-6 overflow-hidden rounded bg-canvas">
                <span className="absolute inset-y-0 left-0 bg-sky-400/30" style={{ width: `${(n / Math.max(1, rows.length)) * 100}%` }} />
                <span className="relative px-2 leading-6">{z}</span>
              </span>
              <span className="w-10 text-right tabular-nums">{Math.round((n / Math.max(1, rows.length)) * 100)}%</span>
            </div>
          ))}
          {!rows.length && !loading && <span className="text-[13px] text-slate-500">No Operator rounds in this selection.</span>}
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Operator rounds ({rows.length})</span>
          <div className="max-h-[420px] overflow-y-auto">
            <table className="t text-[12.5px]">
              <thead>
                <tr>
                  <th>Round</th>
                  <th>Buy vs opp.</th>
                  <th>How</th>
                  <th>Start</th>
                  <th>Won</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .slice()
                  .sort((a, b) => b.ri - a.ri)
                  .map((x) => {
                    const r = them.rounds[x.ri];
                    const g = gameOf.get(r.gid);
                    return (
                      <tr key={`${x.ri}${x.pid}`} title={`${them.names[x.pid] ?? ""} · ${g ? `${g.date} vs ${g.opp}` : ""}`}>
                        <th className="whitespace-nowrap font-medium">
                          R{r.rn} <span className="font-normal text-slate-400">{g ? `vs ${g.opp.split(" ")[0]}` : title(r.m)}</span>
                        </th>
                        <td className="whitespace-nowrap">
                          {BUY_LABEL[r.buy]} <span className="text-slate-400">vs {BUY_LABEL[r.obuy].toLowerCase()}</span>
                        </td>
                        <td className="whitespace-nowrap">{SRC[x.src]}</td>
                        <td className="whitespace-nowrap">{x.zone}</td>
                        <td>{r.won ? "✓" : ""}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <span className="text-[11.5px] text-slate-400">* inferred: the match feed has no pickup events.</span>
        </div>
      </div>
    </div>
  );
}
