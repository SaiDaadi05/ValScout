"use client";

import { useState } from "react";
import { Page } from "@/components/Page";
import { useMatch } from "@/components/MatchContext";
import { Bar, Card, Chip, Empty, SectionTitle, Toggle } from "@/components/ui";
import { ACCENT, LOSS, pct, PLANT_BASE, rateColor, recordColor, title, WIN } from "@/lib/format";
import { usePatterns } from "@/lib/useData";
import { highlight } from "@/lib/highlight";
import type { Finding, PatternKind, PatternMap, PatternSideTable, Side, TeamProfile } from "@/lib/types";
import { shortTeam } from "@/lib/playcall/names";

const GROUPS: { key: string; label: string; hint: string; kinds: PatternKind[] }[] = [
  { key: "open", label: "Opening duels", hint: "Where and how fast they take the first fight, and who takes it.", kinds: ["opening", "tempo"] },
  { key: "after", label: "After the first kill", hint: "Where they end up once the opening duel is won or lost.", kinds: ["first-kill-rotation"] },
  { key: "setup", label: "Setups and rotations", hint: "Who plays where, how they stack, and how fast they rotate.", kinds: ["setup", "rotation"] },
  { key: "util", label: "Utility", hint: "What comes out before contact, and win rates with and without an ability.", kinds: ["utility"] },
  { key: "react", label: "How they react", hint: "What changes after a failed hit, a lost site, or an enemy Operator.", kinds: ["vs-opponent", "retake", "post-plant", "economy"] },
];

const SIDE_TAG: Record<Side, string> = { attacker: "Attack", defender: "Defense" };

export default function PatternsPage() {
  return (
    <Page href="/tells/patterns" title={({ them, scope }) => `${shortTeam(them.team.name)} patterns on ${title(scope.map ?? "")}`}>
      {({ them, scope }) => <Patterns them={them} map={scope.map ?? ""} />}
    </Page>
  );
}

function Patterns({ them, map }: { them: TeamProfile; map: string }) {
  const { filters } = useMatch();
  const { data, error, loading } = usePatterns(them.team.id);
  const [weak, setWeak] = useState(false);
  if (error) return <Empty>Patterns have not been built yet. Run npm run pipeline.</Empty>;
  if (loading || !data) return <p role="status" className="border-t border-edge pt-4 text-slate-400">Loading</p>;
  const pm = data.maps[map];
  if (!pm) return <Empty>Not enough {title(map)} maps for {them.team.name} to find patterns (needs 2+).</Empty>;
  const side = filters.side === "both" ? null : filters.side;
  const shown = pm.findings.filter((f) => (!side || !f.side || f.side === side) && (weak || f.strength !== "weak"));
  const key = shown.filter((f) => f.strength === "strong").slice(0, 5);
  return (
    <>
      <Card>
        <SectionTitle
          sub="Strongest patterns first. Strong = 15+ rounds and a clear gap to their usual; positions are estimated from sparse event samples. Site shares count only rounds that ended in a plant."
          right={
            <Toggle on={weak} onClick={() => setWeak(!weak)} color={ACCENT}>
              Show weak signals
            </Toggle>
          }
        >
          Key patterns
        </SectionTitle>
        {key.length ? <FindingList rows={key} /> : <Empty>No strong patterns on this map yet.</Empty>}
      </Card>
      {GROUPS.map((g) => {
        const rows = shown.filter((f) => g.kinds.includes(f.kind) && !key.includes(f));
        const table = <GroupTable group={g.key} pm={pm} side={side} />;
        if (!rows.length && !table) return null;
        return (
          <Card key={g.key}>
            <SectionTitle hint={g.hint}>
              {g.label}
            </SectionTitle>
            {rows.length > 0 && <FindingList rows={rows} />}
            {table}
          </Card>
        );
      })}
      <Opponents pm={pm} />
    </>
  );
}

/** A difference in win rate is a comparison, not a reason to act, so the advice tacked onto it is left out. */
const plain = (text: string) => text.replace(/ — bait or deny it\.?$/, ".");

function FindingList({ rows }: { rows: Finding[] }) {
  return (
    <ul className="flex flex-col">
      {rows.map((f) => (
        <li key={f.id} className="flex items-start gap-3 border-b border-slate-100 py-2.5 last:border-0">
          <span
            className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
            style={{ background: f.strength === "strong" ? ACCENT : f.strength === "moderate" ? "#64748B" : "transparent", border: f.strength === "weak" ? "1px solid #64748B" : undefined }}
            title={`${f.strength} signal`}
          />
          <span className="w-14 shrink-0 pt-px text-[0.7812rem] text-slate-400">{f.side ? SIDE_TAG[f.side] : ""}</span>
          <span className="flex-1 text-[0.875rem] leading-snug text-slate-800">{highlight(plain(f.text))}</span>
          <span className="shrink-0 pt-px text-[0.7188rem] tabular-nums text-slate-400" title="Rounds behind this pattern">
            {f.n} rds
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A site letter as a small pill, with an optional count (A 3 = three players on A). */
function SitePill({ site, label }: { site: string; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[0.75rem] font-bold text-slate-900">
      {site}
      {label && <span className="font-semibold text-slate-900">{label}</span>}
    </span>
  );
}

function sides(pm: PatternMap, side: Side | null): [Side, PatternSideTable][] {
  return (["attacker", "defender"] as Side[]).filter((s) => (!side || s === side) && pm.tables[s]).map((s) => [s, pm.tables[s]!]);
}

const th = "pb-1.5 text-left text-[0.7812rem] font-medium text-slate-500";
const td = "py-1.5 pr-4 text-[0.8125rem] tabular-nums text-slate-700";

function splitText(p: Record<string, number>) {
  const tot = Object.values(p).reduce((a, b) => a + b, 0);
  return tot
    ? Object.entries(p)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} ${pct(v / tot)}`)
        .join(" · ")
    : "—";
}

function GroupTable({ group, pm, side }: { group: string; pm: PatternMap; side: Side | null }) {
  if (group === "after") {
    const atk = side === "defender" ? undefined : pm.tables.attacker?.afterOpening;
    if (!atk?.length) return null;
    return (
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}>If they</th>
              <th className={th}>Rounds</th>
              <th className={th}>They plant</th>
              <th className={th}>Plant rate</th>
              <th className={th}>Round win</th>
            </tr>
          </thead>
          <tbody>
            {[...atk].sort((a, b) => b.n - a.n).map((r) => (
              <tr key={r.opening + r.where} className="border-t border-slate-100">
                <td className={td}>
                  <span className="font-semibold" style={{ color: r.opening === "win" ? WIN : LOSS }}>{r.opening}</span> the opener {r.where === "Mid" ? "in Mid" : `on ${r.where}`}
                </td>
                <td className={td}>{r.n}</td>
                <td className={td}>{splitText(r.plants)}</td>
                <td className={`${td} font-semibold`} style={{ color: rateColor(r.plantRate, PLANT_BASE) }}>{pct(r.plantRate)}</td>
                <td className={`${td} font-semibold`} style={{ color: rateColor(r.winRate) }}>{pct(r.winRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (group === "setup") {
    const def = side === "attacker" ? undefined : pm.tables.defender;
    if (!def?.setups?.length) return null;
    return (
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <span className={th}>Defense setups at 15 s</span>
          <ul className="mt-1 flex flex-col gap-1">
            {def.setups.map((s) => (
              <li key={s.setup} className="grid grid-cols-[minmax(0,auto)_1fr_auto] items-center gap-3 text-[0.8125rem] text-slate-700">
                <span className="flex gap-1">
                  {s.setup.split(" · ").map((x) => (
                    <SitePill key={x} site={x.replace(/\d+$/, "")} label={x.match(/\d+$/)?.[0] ?? ""} />
                  ))}
                </span>
                <Bar value={s.n} max={def.setups![0].n} color={ACCENT} width="100%" height={4} />
                <span className="tabular-nums text-slate-400">{s.n} rds</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <span className={th}>Where each player starts on defense</span>
          <ul className="mt-1 flex flex-col gap-1">
            {(def.anchors ?? []).filter((a) => a.n >= 5).slice(0, 6).map((a) => (
              <li key={a.player} className="grid grid-cols-[5.5rem_auto_1fr_auto] items-center gap-3 text-[0.8125rem] text-slate-700">
                <span className="truncate font-medium">{a.player}</span>
                <SitePill site={a.region} />
                <Bar value={a.share} max={1} color={ACCENT} width="100%" height={4} />
                <span className="tabular-nums font-semibold text-slate-900">{pct(a.share)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }
  if (group === "util") {
    const rows = sides(pm, side);
    if (!rows.length) return null;
    return (
      <div className="grid gap-6 md:grid-cols-2">
        {rows.map(([s, t]) => (
          <div key={s} className="overflow-x-auto">
            <span className={th}>{s === "attacker" ? "Attack" : "Defense"}: used before contact</span>
            <table className="mt-1 w-full">
              <tbody>
                {(t.utility ?? []).slice(0, 6).map((u) => (
                  <tr key={u.agent + u.ability} className="border-t border-slate-100">
                    <td className={td}>
                      {title(u.agent)} · {title(u.ability)}
                    </td>
                    <td className={td}>{pct(u.early)}</td>
                    <td className={`${td} text-slate-400`}>{u.zone ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    );
  }
  if (group === "open") {
    const rows = sides(pm, side);
    if (!rows.length) return null;
    return (
      <div className="flex flex-wrap gap-2">
        {rows.map(([s, t]) => (
          <Chip key={s}>
            {highlight(`${s === "attacker" ? "Attack" : "Defense"}: first kill ${pct(t.fkShare)}, round win ${pct(t.winRate)}${t.firstContact !== undefined ? `, contact about ${Math.round(t.firstContact)} s` : ""}`)}
          </Chip>
        ))}
      </div>
    );
  }
  return null;
}

function Opponents({ pm }: { pm: PatternMap }) {
  const byOpp = new Map<string, { w: number; l: number }>();
  for (const o of pm.tables.opponents) {
    const e = byOpp.get(o.opp) ?? { w: 0, l: 0 };
    if (o.won) e.w += o.n;
    else e.l += o.n;
    byOpp.set(o.opp, e);
  }
  if (!byOpp.size) return null;
  return (
    <Card>
      <SectionTitle hint="Who these patterns were seen against (their wins–losses on this map).">Opponents in this sample</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {[...byOpp.entries()].map(([o, e]) => (
          <Chip key={o}>
            {o}{" "}
            <span style={{ color: recordColor(e.w, e.l) }}>
              {e.w}–{e.l}
            </span>
          </Chip>
        ))}
      </div>
    </Card>
  );
}
