"use client";

import { useMemo, useState } from "react";
import { Page } from "@/components/Page";
import { MapCanvas } from "@/components/MapCanvas";
import { OpStarts } from "@/components/OpStarts";
import { Bar, Card, MiniBars, SectionTitle, Stacked, Stat } from "@/components/ui";
import { ACCENT, BUY_LABEL, num, pct, rateColor, title } from "@/lib/format";
import type { Buy, League, OpSource, TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";

const RED = ACCENT;
const TIME_LABELS = ["Buy", "0-10", "10-20", "20-30", "30-45", "45-60", "60-80", "80-100", "100+"];

export default function OperatorPage() {
  return (
    <Page href="/operator" title={({ them }) => `${them.team.name} Operator report`}>
      {({ them, us, league, scope, usScope }) => <Report them={them} us={us} league={league} scope={scope} usScope={usScope} />}
    </Page>
  );
}

interface Holder {
  id: string;
  name: string;
  rounds: number;
  atk: number;
  def: number;
  won: number;
  kills: number;
  fk: number;
  deaths: number;
  src: Record<OpSource, number>;
}

const SRC: { k: OpSource; label: string; color: string; inferred?: boolean }[] = [
  { k: "b", label: "Bought", color: "#38BDF8" },
  { k: "k", label: "Kept from last round", color: "#0284C7" },
  { k: "a", label: "Picked up after a round", color: "#E2E8F0", inferred: true },
  { k: "m", label: "Picked up mid-round", color: "#94A3B8", inferred: true },
];

const TBINS = [0, 10, 20, 30, 45, 60, 80, 100];
const tbin = (t: number) => (t < 0 ? 0 : TBINS.filter((b) => b <= t).length);

function Report({ them, us, league, scope, usScope }: { them: TeamProfile; us: TeamProfile; league: League | undefined; scope: Scope; usScope: Scope }) {
  const R = scope.rounds;
  const maps = useMemo(
    () =>
      Object.entries(them.spatial)
        .filter(([m]) => !scope.map || m === scope.map)
        .map(([m, s]) => [m, s.op.filter((o) => scope.roundOk(o[6]) && scope.playerOk(o[4])).length] as const)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1]),
    [them, scope],
  );
  const [mapSel, setMapSel] = useState<string | null>(null);
  const map = maps.find(([m]) => m === mapSel)?.[0] ?? maps[0]?.[0];
  // buy chips on the angles map: their buy and the other team's buy in that round
  const [ourBuy, setOurBuy] = useState<Buy | "any">("any");
  const [oppBuy, setOppBuy] = useState<Buy | "any">("any");
  const angle = useMemo(() => {
    if (!map) return { pts: [], byBuy: { buy: {}, obuy: {} } as Record<"buy" | "obuy", Partial<Record<Buy, number>>>, n: 0 };
    const base = them.spatial[map].op.filter((o) => scope.roundOk(o[6]) && scope.playerOk(o[4]));
    const rd = (o: (typeof base)[number]) => (o[6] !== undefined ? them.rounds[o[6]] : undefined);
    const byBuy: Record<"buy" | "obuy", Partial<Record<Buy, number>>> = { buy: {}, obuy: {} };
    for (const o of base) {
      const r = rd(o);
      if (!r) continue;
      if (oppBuy === "any" || r.obuy === oppBuy) byBuy.buy[r.buy] = (byBuy.buy[r.buy] ?? 0) + (o[5] ? 1 : 0);
      if (ourBuy === "any" || r.buy === ourBuy) byBuy.obuy[r.obuy] = (byBuy.obuy[r.obuy] ?? 0) + (o[5] ? 1 : 0);
    }
    const sel = base.filter((o) => {
      const r = rd(o);
      return (ourBuy === "any" || r?.buy === ourBuy) && (oppBuy === "any" || r?.obuy === oppBuy);
    });
    const pts = sel.map((o) => {
      const r = rd(o);
      return { u: o[0], v: o[1], r: o[5] ? 8 : 9, color: o[5] ? RED : "#F1F5F9", ring: !o[5], title: `${them.names[o[4]] ?? ""}: ${o[5] ? "Operator kill" : "died holding the Operator"} at ${o[2]}s${r ? ` (${BUY_LABEL[r.buy].toLowerCase()} vs ${BUY_LABEL[r.obuy].toLowerCase()})` : ""}` };
    });
    return { pts, byBuy, n: sel.filter((o) => o[5]).length };
  }, [them, map, scope, ourBuy, oppBuy]);
  const pts = angle.pts;
  const holders = useMemo(() => {
    const h = new Map<string, Holder>();
    for (const r of R) {
      const lines = new Map((r.ps ?? []).map((l) => [l[0], l]));
      (r.oph ?? []).forEach((pid, i) => {
        if (!scope.playerOk(pid)) return;
        const x = h.get(pid) ?? { id: pid, name: them.names[pid] ?? pid, rounds: 0, atk: 0, def: 0, won: 0, kills: 0, fk: 0, deaths: 0, src: { b: 0, k: 0, a: 0, m: 0 } };
        x.src[((r.ops ?? "")[i] as OpSource) || "b"]++;
        const l = lines.get(pid);
        x.rounds++;
        if (r.side === "attacker") x.atk++;
        else x.def++;
        x.won += r.won ? 1 : 0;
        x.kills += l?.[13] ?? 0;
        x.deaths += l?.[2] ?? 0;
        x.fk += l?.[3] && r.fkw === "operator" ? 1 : 0;
        h.set(pid, x);
      });
    }
    return [...h.values()].filter((x) => x.rounds >= (scope.narrowed ? 1 : 3)).sort((a, b) => b.rounds - a.rounds);
  }, [R, scope, them]);
  const rate = (rs: typeof R, side: "attacker" | "defender") => {
    const x = rs.filter((r) => r.side === side);
    return x.length ? x.filter((r) => r.op > 0).length / x.length : null;
  };
  const full = R.filter((r) => r.buy === "full");
  const wrOf = (rs: typeof R) => (rs.length ? rs.filter((r) => r.won).length / rs.length : null);
  const withOp = wrOf(full.filter((r) => r.op > 0));
  const withoutOp = wrOf(full.filter((r) => r.op === 0));
  const opRounds = R.filter((r) => (r.oph ?? []).length > 0);
  const opKills = holders.reduce((a, h) => a + h.kills, 0);
  const main = holders[0];
  const byMap = useMemo(() => {
    const m = new Map<string, { atk: [number, number]; def: [number, number] }>();
    for (const r of R) {
      const x = m.get(r.m) ?? { atk: [0, 0], def: [0, 0] };
      const k = r.side === "attacker" ? "atk" : "def";
      x[k] = [x[k][0] + 1, x[k][1] + (r.op > 0 ? 1 : 0)];
      m.set(r.m, x);
    }
    return [...m.entries()].filter(([, x]) => x.def[1] + x.atk[1] > 0).sort((a, b) => b[1].def[1] + b[1].atk[1] - (a[1].def[1] + a[1].atk[1]));
  }, [R]);
  const byBuy = useMemo(() => {
    const out: Record<string, [number, number]> = {};
    for (const r of R) {
      const x = out[r.buy] ?? [0, 0];
      out[r.buy] = [x[0] + 1, x[1] + (r.op > 0 ? 1 : 0)];
    }
    return out;
  }, [R]);
  const killsTime = useMemo(() => {
    const bins = TBINS.map(() => 0).concat(0);
    for (const sp of Object.values(them.spatial)) for (const o of sp.op) if (o[5] && scope.roundOk(o[6]) && scope.playerOk(o[4])) bins[tbin(o[2])]++;
    return bins;
  }, [them, scope]);
  const srcTotal = holders.reduce((a, h) => ({ b: a.b + h.src.b, k: a.k + h.src.k, a: a.a + h.src.a, m: a.m + h.src.m }), { b: 0, k: 0, a: 0, m: 0 } as Record<OpSource, number>);
  const srcAll = srcTotal.b + srcTotal.k + srcTotal.a + srcTotal.m;
  const opDef = rate(R, "defender");
  const lgDef = league?.metrics.op_rate_def;
  const tips: string[] = [];
  if (main && main.rounds >= 8) {
    tips.push(`${main.name} is the Operator player: ${main.rounds} rounds with it, ${main.kills} kills and ${main.fk} opening kills. Find out where they set up before you dry peek.`);
    const fkRate = main.fk / Math.max(1, main.rounds);
    if (fkRate > 0.18) tips.push(`${main.name} gets the opening kill in ${pct(fkRate)} of Operator rounds. Smoke or flash the long angles before taking space.`);
    if (main.deaths / Math.max(1, main.rounds) > 0.6) tips.push(`The Operator dies in ${pct(main.deaths / main.rounds)} of the rounds it is held. Trade it with a fast swing and take it.`);
  }
  if (lgDef && opDef !== null && opDef > lgDef.mean + lgDef.sd * 0.5) tips.push(`They bring an Operator on defense more than most teams (${pct(opDef)} vs league ${pct(lgDef.mean)}).`);
  if (withOp !== null && withoutOp !== null && full.length >= 10) {
    const d = withOp - withoutOp;
    tips.push(
      d > 0.04
        ? `Full buys with an Operator win ${pct(withOp)}, vs ${pct(withoutOp)} without. Forcing the Operator out of their economy matters.`
        : `Their Operator rounds don't win more often (${pct(withOp)} with vs ${pct(withoutOp)} without).`,
    );
  }
  const low = (byBuy.eco?.[1] ?? 0) + (byBuy.half?.[1] ?? 0);
  if (low >= 3) tips.push(`They still have the Operator on ${low} low-buy rounds. Expect it even when their economy looks broken.`);
  if (!tips.length) tips.push("Not enough Operator rounds in this selection to call a pattern.");
  const op = them.operator;

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Stat label="OP rounds, defense" value={pct(opDef)} sub={`League ${pct(lgDef?.mean)} · ${us.team.name} ${pct(rate(usScope.rounds, "defender"))}`} />
        <Stat label="OP rounds, attack" value={pct(rate(R, "attacker"))} sub={`League ${pct(league?.metrics.op_rate_atk?.mean)} · ${us.team.name} ${pct(rate(usScope.rounds, "attacker"))}`} />
        <Stat label="Full buy, OP / no OP" value={`${pct(withOp)} / ${pct(withoutOp)}`} sub={`${full.length} full buys in scope`} />
        <Stat label="OP kills per OP round" value={num(opKills / Math.max(1, opRounds.length), 2)} sub={`${opKills} kills in ${opRounds.length} rounds`} />
        <Stat label="Facing an enemy OP" value={R.filter((r) => r.oop > 0).length} sub={scope.narrowed ? "in these rounds" : `${op.deathsToOp} of their deaths came from it`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,1fr)]">
        <Card>
          <SectionTitle step="1" hint="Who plays the Operator, how they got it, and how well it goes.">Who holds it</SectionTitle>
          <div className="overflow-x-auto">
            <table className="t min-w-[640px]">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Rounds</th>
                  <th title="Bought, kept, picked up after a round, picked up mid-round">How they got it</th>
                  <th>Atk / def</th>
                  <th>OP kills</th>
                  <th>Kills / rd</th>
                  <th>Opening kills</th>
                  <th>Deaths</th>
                  <th>Round win %</th>
                </tr>
              </thead>
              <tbody>
                {holders.map((h) => (
                  <tr key={h.id}>
                    <th className="font-semibold">{h.name}</th>
                    <td>
                      <Bar value={h.rounds} max={holders[0].rounds} color={RED} width={64} label={h.rounds} />
                    </td>
                    <td className="w-[120px]" title={SRC.map((x) => `${x.label}${x.inferred ? " (inferred)" : ""}: ${h.src[x.k]}`).join("\n")}>
                      <Stacked parts={SRC.map((x) => ({ label: x.label, value: h.src[x.k], color: x.color }))} height={8} />
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {h.atk} <span className="text-slate-400">/</span> {h.def}
                    </td>
                    <td className="font-semibold tabular-nums">{h.kills}</td>
                    <td className="tabular-nums">{num(h.kills / h.rounds, 2)}</td>
                    <td className="tabular-nums">{h.fk}</td>
                    <td className="tabular-nums">{h.deaths}</td>
                    <td className="font-semibold tabular-nums" style={{ color: rateColor(h.won / h.rounds) }}>{pct(h.won / h.rounds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!holders.length && <span className="text-slate-500">No Operator rounds in this selection.</span>}
        </Card>
        <div className="flex flex-col gap-5">
        <Card>
          <SectionTitle sub="The match feed has no pickup events. A pickup after a round is inferred when a player starts the round with an Operator they did not have before, survived the last round, and an Operator holder died in it. A mid-round pickup is an Operator kill by someone who started without one.">
            Where their Operators come from
          </SectionTitle>
          <Stacked parts={SRC.map((x) => ({ label: x.label, value: srcTotal[x.k], color: x.color }))} height={10} />
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {SRC.map((x) => (
              <div key={x.k} className="flex items-start gap-2">
                <span className="mt-1 h-2.5 w-2.5 flex-none rounded-sm" style={{ background: x.color }} />
                <span className="flex flex-col">
                  <span className="text-[13px] text-slate-700">
                    {x.label}
                    {x.inferred && <span className="ml-1 rounded bg-slate-100 px-1 text-[10px] uppercase tracking-wide text-slate-500">inferred</span>}
                  </span>
                  <span className="font-display text-[20px] font-semibold tabular-nums text-slate-950">
                    {srcTotal[x.k]} <span className="text-[13px] font-medium text-slate-400">{pct(srcTotal[x.k] / Math.max(1, srcAll))}</span>
                  </span>
                </span>
              </div>
            ))}
          </div>
          {srcTotal.a + srcTotal.m > 0 && (
            <p className="text-[13px] leading-snug text-slate-600">
              {srcTotal.a + srcTotal.m} Operator rounds started without a purchase. Deny the pickup: after a won round, don&apos;t leave a dropped Operator near their survivors.
            </p>
          )}
        </Card>
        <Card>
          <SectionTitle>How to play it</SectionTitle>
          <ul className="flex flex-col gap-2.5">
            {tips.slice(0, 3).map((t) => (
              <li key={t} className="flex gap-2.5 text-[13.5px] leading-snug text-slate-700">
                <span className="mt-[7px] h-1.5 w-1.5 flex-none rounded-full bg-sky-400" />
                {t}
              </li>
            ))}
          </ul>
        </Card>
        </div>
      </div>

      {map && (
        <Card>
          <SectionTitle
            step="2"
            hint="Where their Operator player stands early in each Operator round, which rounds those were, and what both teams bought."
            right={
              !scope.map && (
                <div className="flex flex-wrap gap-1.5">
                  {maps.map(([m, n]) => (
                    <button key={m} onClick={() => setMapSel(m)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${m === map ? "bg-slate-200 text-slate-950" : "bg-canvas text-slate-500"}`}>
                      {title(m)} {n}
                    </button>
                  ))}
                </div>
              )
            }
          >
            Where the Operator starts
          </SectionTitle>
          <OpStarts key={map} them={them} map={map} scope={scope} />
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,1fr)]">
        <Card>
          <SectionTitle step="3" hint="Blue dot = where the Operator player stood when they got a kill. White ring = where the Operator player died. Use the buy chips to compare ecos and full buys.">Where the Operator gets kills</SectionTitle>
          <BuyChips label="Opponent's buy" value={oppBuy} onChange={setOppBuy} counts={angle.byBuy.obuy} />
          <BuyChips label={`${them.team.name} buy`} value={ourBuy} onChange={setOurBuy} counts={angle.byBuy.buy} />
          {map ? <MapCanvas map={map} callouts layers={[{ id: "op", kind: "dots", points: pts, color: RED }]} /> : <div className="text-slate-500">No Operator events.</div>}
          <span className="text-[12.5px] text-slate-500">
            {angle.n} Operator kills
            {oppBuy !== "any" ? ` when the opponent was on ${BUY_LABEL[oppBuy].toLowerCase()}` : ""}
            {ourBuy !== "any" ? `${oppBuy !== "any" ? " and" : " when"} ${them.team.name} was on ${BUY_LABEL[ourBuy].toLowerCase()}` : ""}
            {scope.narrowed ? ", within the filters on the left" : ""}.
          </span>
        </Card>
        <Card>
          <SectionTitle step="4" hint="How often they bring an Operator on each map and each kind of buy, and when in the round it gets its kills.">When they bring it</SectionTitle>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Rounds with an Operator, by map</span>
            <table className="t">
              <thead>
                <tr>
                  <th>Map</th>
                  <th>Defense</th>
                  <th>Attack</th>
                </tr>
              </thead>
              <tbody>
                {byMap.map(([m, x]) => (
                  <tr key={m}>
                    <th className="font-semibold">{title(m)}</th>
                    <td>
                      <Bar value={x.def[1]} max={x.def[0]} color={ACCENT} width={70} label={pct(x.def[1] / Math.max(1, x.def[0]))} />
                    </td>
                    <td>
                      <Bar value={x.atk[1]} max={x.atk[0]} color={ACCENT} width={70} label={pct(x.atk[1] / Math.max(1, x.atk[0]))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">Rounds with an Operator, by their buy</span>
            {(["pistol", "eco", "half", "full"] as const).map((b) => {
              const [n, o] = byBuy[b] ?? [0, 0];
              return (
                <div key={b} className="grid grid-cols-[80px_1fr] items-center gap-2 text-[13px]">
                  <span className="font-semibold">{BUY_LABEL[b]}</span>
                  <Bar value={o} max={Math.max(1, n)} color={ACCENT} width="100%" label={`${pct(o / Math.max(1, n))} (${o} of ${n} rounds)`} />
                </div>
              );
            })}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-400">When it gets kills (seconds after barriers drop)</span>
            <MiniBars values={killsTime} labels={TIME_LABELS} color={RED} height={70} />
          </div>
        </Card>
      </div>
    </>
  );
}

function BuyChips({ label, value, onChange, counts }: { label: string; value: Buy | "any"; onChange: (b: Buy | "any") => void; counts: Partial<Record<Buy, number>> }) {
  const all = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-[120px] truncate text-[12px] text-slate-400">{label}</span>
      {(["any", "eco", "half", "full", "pistol"] as const).map((b) => {
        const on = value === b;
        const n = b === "any" ? all : counts[b] ?? 0;
        return (
          <button
            key={b}
            onClick={() => onChange(b)}
            aria-pressed={on}
            disabled={b !== "any" && !n && !on}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12.5px] font-medium disabled:opacity-35 ${on ? "bg-sky-400 text-[#0B1120]" : "bg-canvas text-slate-500 hover:text-slate-800"}`}
          >
            {b === "any" ? "Any" : BUY_LABEL[b]}
            <span className={`tabular-nums ${on ? "text-[#0B1120]/70" : "text-slate-400"}`}>{n}</span>
          </button>
        );
      })}
    </div>
  );
}
