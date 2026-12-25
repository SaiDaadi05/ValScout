"use client";

import { useMemo } from "react";
import { Card, Chip, SectionTitle } from "./ui";
import { useMapMeta } from "@/lib/useData";
import { AbilityName, AgentName } from "@/lib/icons";
import { zoneOf } from "@/lib/zones";
import { num, pct } from "@/lib/format";
import type { RoundRow, Spatial, TeamProfile } from "@/lib/types";

export interface Question {
  id: string;
  side: "attacker" | "defender";
  text: string;
  from: number;
  to: number;
  label: string;
  /** map view and round phase that answer it */
  view: "fk" | "plants" | "fights" | "util" | "op";
  phase: "all" | "early" | "mid" | "late";
}

export const QUESTIONS: Question[] = [
  { id: "d1", side: "defender", text: "How do they set up on defense?", from: -60, to: 20, label: "0–20s", view: "util", phase: "early" },
  { id: "d2", side: "defender", text: "Where do they fight for space?", from: 20, to: 50, label: "20–50s", view: "fk", phase: "mid" },
  { id: "d3", side: "defender", text: "How do they retake or hold?", from: 50, to: 200, label: "50s+", view: "fights", phase: "late" },
  { id: "a1", side: "attacker", text: "What do they do in the first 20 seconds?", from: -60, to: 20, label: "0–20s", view: "util", phase: "early" },
  { id: "a2", side: "attacker", text: "Where do they take map control?", from: 20, to: 50, label: "20–50s", view: "fk", phase: "mid" },
  { id: "a3", side: "attacker", text: "Where and when do they plant?", from: 50, to: 200, label: "50s+", view: "plants", phase: "all" },
];

export function QuestionList({ active, onPick }: { active: string | null; onPick: (q: Question) => void }) {
  return (
    <div className="flex flex-col gap-3">
      {(["defender", "attacker"] as const).map((side) => (
        <div key={side} className="flex flex-col gap-0.5">
          <span className="pb-0.5 text-[0.8125rem] font-medium text-slate-500">
            {side === "attacker" ? "Attack" : "Defense"}
          </span>
          {QUESTIONS.filter((q) => q.side === side).map((q) => {
            const on = q.id === active;
            return (
              <button
                key={q.id}
                onClick={() => onPick(q)}
                className={`-mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[0.875rem] transition-colors ${on ? "bg-slate-100 text-slate-950" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
              >
                {q.text}
                <span className="whitespace-nowrap text-[0.7812rem] text-slate-400">{q.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function QuestionAnswer({ q, them, map, rounds }: { q: Question; them: TeamProfile; map: string; rounds: RoundRow[] }) {
  const { data: meta } = useMapMeta(map);
  const sp: Spatial | undefined = them.spatial[map];
  const ans = useMemo(() => {
    if (!sp) return null;
    const s = q.side === "attacker" ? 0 : 1;
    const inW = (t: number) => t >= q.from && t < q.to;
    const kills = sp.kills.filter((k) => k[3] === s);
    const deaths = sp.deaths.filter((k) => k[3] === s);
    const kw = kills.filter((k) => inW(k[2]));
    const dw = deaths.filter((k) => inW(k[2]));
    const share = (kw.length + dw.length) / Math.max(1, kills.length + deaths.length);
    const zones = new Map<string, number>();
    for (const k of [...kw, ...dw]) {
      const z = zoneOf(meta, k[0], k[1]);
      zones.set(z, (zones.get(z) ?? 0) + 1);
    }
    const zl = [...zones.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const nr = rounds.filter((r) => r.side === q.side).length;
    const util = new Map<string, { agent: string | null; ab: string; n: number }>();
    for (const c of sp.casts) {
      if (c[3] !== s || !inW(c[2]) || c[7] === "ULTIMATE") continue;
      const key = `${c[5]}|${c[4]}`;
      const x = util.get(key) ?? { agent: c[5], ab: c[4], n: 0 };
      x.n++;
      util.set(key, x);
    }
    const ul = [...util.values()].sort((a, b) => b.n - a.n).slice(0, 4);
    const plants = sp.plants.filter((p) => inW(p[2]));
    const sites = new Map<string, number>();
    for (const p of plants) if (p[3]) sites.set(p[3], (sites.get(p[3]) ?? 0) + 1);
    return { kw: kw.length, dw: dw.length, share, zl, nr, ul, plants, sites: [...sites.entries()].sort((a, b) => b[1] - a[1]) };
  }, [sp, q, meta, rounds]);
  if (!ans) return null;
  const totalZ = ans.zl.reduce((a, b) => a + b[1], 0) || 1;
  const kd = ans.dw ? ans.kw / ans.dw : ans.kw;
  return (
    <Card>
      <Chip>
        Answer
      </Chip>
      <SectionTitle>{q.text}</SectionTitle>
      <p className="leading-relaxed">
        On {q.side === "attacker" ? "attack" : "defense"}, {q.label}: <b>{pct(ans.share)}</b> of their fights happen here
        {ans.zl[0] ? (
          <>
            , most often around <b>{ans.zl[0][0]}</b>
          </>
        ) : null}
        , at <b>{num(kd, 2)}</b> kills per death.
        {q.id === "a3" && ans.sites.length > 0 && (
          <>
            {" "}
            Late plants go to <b>{ans.sites.map(([s, n]) => `${s} (${n})`).join(", ")}</b>.
          </>
        )}
      </p>
      <div className="grid grid-cols-3 gap-2">
        <div className="border-l border-edge pl-4 first:border-0 first:pl-0">
          <div className="text-xl font-bold">{num(kd, 2)}</div>
          <div className="text-xs text-slate-500">Kills : deaths</div>
        </div>
        <div className="border-l border-edge pl-4 first:border-0 first:pl-0">
          <div className="text-xl font-bold">{pct(ans.share)}</div>
          <div className="text-xs text-slate-500">Of their fights</div>
        </div>
        <div className="border-l border-edge pl-4 first:border-0 first:pl-0">
          <div className="text-xl font-bold">{ans.nr}</div>
          <div className="text-xs text-slate-500">Rounds</div>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 text-[0.8125rem]">
        <span className="font-semibold">Where the fights are</span>
        {ans.zl.map(([z, n]) => (
          <div key={z} className="flex justify-between">
            <span>{z}</span>
            <span className="font-semibold tabular-nums">{pct(n / totalZ)}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1.5 text-[0.8125rem]">
        <span className="font-semibold">Utility they use in this window</span>
        {ans.ul.map((u) => (
          <div key={u.agent + u.ab} className="flex justify-between">
            <span>
              <AgentName name={u.agent} size={16} hideName /> <AbilityName name={u.ab} size={16} className="font-medium text-slate-900" />
            </span>
            <span className="tabular-nums text-slate-600">{num(u.n / Math.max(1, ans.nr), 1)} per round</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
