"use client";

import { useMemo, useState } from "react";
import { Page } from "@/components/Page";
import { Card, SectionTitle, Stacked, Stat } from "@/components/ui";
import { BUY_COLOR, BUY_LABEL, LOSS, pct, rateBg, rateColor, title, WIN } from "@/lib/format";
import type { Buy, League, RoundRow, TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";

const BUYS: Buy[] = ["pistol", "eco", "half", "full"];
const LETTER: Record<Buy, string> = { pistol: "P", eco: "E", half: "H", full: "F" };

export default function EconomyPage() {
  return (
    <Page href="/economy" title={({ them }) => `${them.team.name} economy`}>
      {({ them, us, league, scope, usScope }) => <Economy them={them} us={us} league={league} scope={scope} usScope={usScope} />}
    </Page>
  );
}

function wr(rs: RoundRow[]) {
  return rs.length ? rs.filter((r) => r.won).length / rs.length : null;
}

/** Win-rate cell: green above 55%, yellow around 50%, red below 45%. */
function cell(v: number | null) {
  return { background: rateBg(v), color: rateColor(v) };
}

/** Economy rates computed from whichever rounds are in scope. */
function econ(R: RoundRow[]) {
  const after = (won: boolean) => R.filter((r) => (r.rn === 2 || r.rn === 14) && r.after === won);
  const lossNext = after(false);
  return {
    pistol: wr(R.filter((r) => r.buy === "pistol")),
    conv: wr(after(true)),
    brk: wr(lossNext),
    force: lossNext.length ? lossNext.filter((r) => r.buy === "half" || r.buy === "full").length / lossNext.length : null,
    eco: wr(R.filter((r) => r.buy === "eco")),
    anti: wr(R.filter((r) => r.buy === "full" && r.obuy === "eco")),
  };
}

function Economy({ us, league, scope, usScope }: { them: TeamProfile; us: TeamProfile; league: League | undefined; scope: Scope; usScope: Scope }) {
  const R = scope.rounds;
  const e = useMemo(() => econ(R), [R]);
  const ue = useMemo(() => econ(usScope.rounds), [usScope]);
  const lg = (k: string) => league?.metrics[k]?.mean;
  // stat cards: green = better than the league average, red = worse, yellow = about the same
  const vsLeague = (v: number | null, k: string) => (lg(k) === undefined ? rateColor(v) : rateColor(v, lg(k)!, 0.04));
  const matrix = useMemo(
    () => BUYS.filter((b) => b !== "pistol").map((b) => ({ b, cells: BUYS.filter((o) => o !== "pistol").map((o) => R.filter((r) => r.buy === b && r.obuy === o)) })),
    [R],
  );
  const followUp = useMemo(() => {
    const out: { label: string; rounds: RoundRow[] }[] = [];
    const r2w = R.filter((r) => (r.rn === 2 || r.rn === 14) && r.after === true);
    const r2l = R.filter((r) => (r.rn === 2 || r.rn === 14) && r.after === false);
    out.push({ label: "Round after a pistol win", rounds: r2w }, { label: "Round after a pistol loss", rounds: r2l });
    const r3 = R.filter((r) => r.rn === 3 || r.rn === 15);
    out.push({ label: "Third round of the half", rounds: r3 });
    return out;
  }, [R]);
  // the round before each round of the same map, to see what they buy next
  const next = useMemo(() => {
    const byGame = new Map<string, RoundRow[]>();
    for (const r of R) byGame.set(r.gid, [...(byGame.get(r.gid) ?? []), r]);
    const rows = { won: [] as RoundRow[], lost: [] as RoundRow[], lost2: [] as RoundRow[], eco: [] as RoundRow[], fullLost: [] as RoundRow[] };
    for (const rs of byGame.values()) {
      const s = [...rs].sort((a, b) => a.rn - b.rn);
      for (let i = 1; i < s.length; i++) {
        const r = s[i];
        const p = s[i - 1];
        // skip pistols and the first round after the side swap, where money resets
        if (r.buy === "pistol" || p.rn + 1 !== r.rn || r.rn === 13) continue;
        (p.won ? rows.won : rows.lost).push(r);
        if (!p.won && i >= 2 && !s[i - 2].won && s[i - 2].rn + 2 === r.rn) rows.lost2.push(r);
        if (p.buy === "eco") rows.eco.push(r);
        if (!p.won && p.buy === "full") rows.fullLost.push(r);
      }
    }
    return [
      { label: "After a round they won", rounds: rows.won },
      { label: "After a round they lost", rounds: rows.lost },
      { label: "After losing two in a row", rounds: rows.lost2 },
      { label: "After losing a full buy", rounds: rows.fullLost },
      { label: "After an eco round", rounds: rows.eco },
    ].filter((x) => x.rounds.length);
  }, [R]);
  const [showAll, setShowAll] = useState(false);
  const recent = scope.games.slice(0, 10);
  const orderedGames = useMemo(
    () => recent.map((game) => ({ game, rounds: R.filter((r) => r.gid === game.gid) })).filter((x) => x.rounds.length),
    [recent, R],
  );

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Stat label="Pistol win" value={pct(e.pistol)} color={vsLeague(e.pistol, "pistol_wr")} sub={`League ${pct(lg("pistol_wr"))} · ${us.team.name} ${pct(ue.pistol)}`} />
        <Stat label="Bonus round win" value={pct(e.conv)} color={vsLeague(e.conv, "conv_after_pistol")} sub={`League ${pct(lg("conv_after_pistol"))}`} />
        <Stat label="Bonus broken" value={pct(e.brk)} color={vsLeague(e.brk, "break_after_pistol_loss")} sub={`League ${pct(lg("break_after_pistol_loss"))}`} />
        <Stat label="Force after pistol loss" value={pct(e.force)} sub={`League ${pct(lg("force_after_pistol_loss"))}`} />
        <Stat label="Eco win" value={pct(e.eco)} color={vsLeague(e.eco, "eco_wr")} sub={`League ${pct(lg("eco_wr"))}`} />
        <Stat label="Anti-eco win" value={pct(e.anti)} color={vsLeague(e.anti, "anti_eco_wr")} sub={`League ${pct(lg("anti_eco_wr"))}`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <SectionTitle step="1" hint="How often they make each kind of buy, and how often they win with it, on attack and on defense." sub="Team loadout at barrier drop: eco under 6,000, half buy under 18,500, full buy above. Rounds 1 and 13 are pistols.">Win rate by their buy</SectionTitle>
          <div className="overflow-x-auto">
          <table className="t min-w-[520px]">
            <thead>
              <tr>
                <th>Buy</th>
                <th>Atk share</th>
                <th>Atk win</th>
                <th>Def share</th>
                <th>Def win</th>
              </tr>
            </thead>
            <tbody>
              {BUYS.map((b) => {
                const a = R.filter((r) => r.side === "attacker");
                const d = R.filter((r) => r.side === "defender");
                const ab = a.filter((r) => r.buy === b);
                const db = d.filter((r) => r.buy === b);
                return (
                  <tr key={b}>
                    <th>
                      <span className="whitespace-nowrap font-medium">{BUY_LABEL[b]}</span>
                    </th>
                    <td className="tabular-nums">{pct(ab.length / Math.max(1, a.length))}</td>
                    <td className="font-semibold tabular-nums" style={cell(wr(ab))}>
                      {pct(wr(ab))}
                    </td>
                    <td className="tabular-nums">{pct(db.length / Math.max(1, d.length))}</td>
                    <td className="font-semibold tabular-nums" style={cell(wr(db))}>
                      {pct(wr(db))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </Card>
        <Card>
          <SectionTitle step="2" hint="Their win % when their buy (left) meets the opponent's buy (top). Shows if they win anti-ecos and how dangerous their ecos are." sub="A dash means fewer than 5 rounds.">Their buy vs opponent&apos;s buy</SectionTitle>
          <table className="t">
            <thead>
              <tr>
                <th className="whitespace-nowrap text-[12px]">Their buy ↓ · Opp. →</th>
                {BUYS.filter((b) => b !== "pistol").map((b) => (
                  <th key={b}>{BUY_LABEL[b]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map(({ b, cells }) => (
                <tr key={b}>
                  <th className="whitespace-nowrap font-semibold">{BUY_LABEL[b]}</th>
                  {cells.map((c, i) => (
                    <td key={i} title={`${c.length} rounds`} className="text-center font-semibold tabular-nums" style={cell(c.length >= 5 ? wr(c) : null)}>
                      {c.length >= 5 ? pct(wr(c)) : "–"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card>
        <SectionTitle step="3" hint="What they buy in the round after a pistol round, and how those rounds go.">After the pistol round</SectionTitle>
        <div className="grid gap-4 md:grid-cols-3">
          {followUp.map((f) => (
            <div key={f.label} className="flex flex-col gap-2.5 rounded-lg bg-canvas p-3.5">
              <span className="text-[13px] font-medium">{f.label}</span>
              <Stacked parts={BUYS.map((b) => ({ label: BUY_LABEL[b], value: f.rounds.filter((r) => r.buy === b).length, color: BUY_COLOR[b] }))} height={14} />
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                {BUYS.filter((b) => f.rounds.some((r) => r.buy === b)).map((b) => {
                  const rs = f.rounds.filter((r) => r.buy === b);
                  return (
                    <span key={b}>
                      <span className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: BUY_COLOR[b] }} />
                      {BUY_LABEL[b]} {rs.length}× <span className="text-slate-400">·</span> <span className="font-semibold" style={{ color: rateColor(wr(rs)) }}>{pct(wr(rs))} won</span>
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle step="4" hint="What they bought in the next round after each situation, and how often they won it. Use it to guess their buy before the round starts.">
          Predict their next buy
        </SectionTitle>
        <div className="overflow-x-auto">
          <table className="t min-w-[560px]">
            <thead>
              <tr>
                <th>Situation (last round)</th>
                <th>Rounds</th>
                <th className="w-[45%]">What they bought next</th>
                <th>Won</th>
              </tr>
            </thead>
            <tbody>
              {next.map((x) => (
                <tr key={x.label}>
                  <th className="font-medium">{x.label}</th>
                  <td className="tabular-nums text-slate-500">{x.rounds.length}</td>
                  <td>
                    <div className="flex flex-col gap-1">
                      <Stacked parts={BUYS.filter((b) => b !== "pistol").map((b) => ({ label: BUY_LABEL[b], value: x.rounds.filter((r) => r.buy === b).length, color: BUY_COLOR[b] }))} height={10} />
                      <span className="text-[12px] text-slate-500">
                        {BUYS.filter((b) => b !== "pistol" && x.rounds.some((r) => r.buy === b))
                          .map((b) => `${BUY_LABEL[b]} ${pct(x.rounds.filter((r) => r.buy === b).length / Math.max(1, x.rounds.length))}`)
                          .join(" · ")}
                      </span>
                    </div>
                  </td>
                  <td className="font-semibold tabular-nums" style={{ color: rateColor(wr(x.rounds)) }}>{pct(wr(x.rounds))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <SectionTitle step="5" hint="Every round of their last maps. Read along a row to see how they spend after wins and losses: a run of losses followed by Eco means they saved, Half right after a loss means they forced.">
          Recent maps, round by round
        </SectionTitle>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded" style={{ background: WIN }} /> Won
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded" style={{ background: LOSS }} /> Lost
          </span>
          <span>Letter = their buy: P pistol · E eco · H half · F full</span>
        </div>
        <div className="flex flex-col gap-3">
          {orderedGames.slice(0, showAll ? 10 : 4).map(({ game, rounds }) => {
            const sorted = [...rounds].sort((a, b) => a.rn - b.rn);
            const halves = [sorted.filter((r) => r.rn <= 12), sorted.filter((r) => r.rn > 12 && r.rn <= 24), sorted.filter((r) => r.rn > 24)].filter((h) => h.length);
            return (
              <div key={game.gid} className="flex flex-col gap-1.5 rounded-lg bg-canvas px-3 py-2.5">
                <span className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                  <span className="font-semibold text-slate-900">{title(game.map)}</span>
                  <span className="text-slate-400">vs</span>
                  <span>{game.opp}</span>
                  <span className="font-display text-[15px] font-semibold tabular-nums" style={{ color: game.won ? WIN : LOSS }}>
                    {game.score}–{game.oscore}
                  </span>
                  <span className="text-[12px] text-slate-400">{game.date}</span>
                </span>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {halves.map((h, hi) => (
                    <div key={hi} className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                        {hi === 2 ? "Overtime" : `${hi === 0 ? "1st" : "2nd"} half · ${h[0].side === "attacker" ? "attack" : "defense"}`}
                      </span>
                      <div className="flex gap-[3px]">
                        {h.map((r) => (
                          <span
                            key={r.rn}
                            title={`Round ${r.rn}: ${BUY_LABEL[r.buy]} vs ${BUY_LABEL[r.obuy].toLowerCase()}, ${r.won ? "won" : "lost"}`}
                            className="flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold"
                            style={{ background: r.won ? WIN : LOSS, color: "#0B1120" }}
                          >
                            {LETTER[r.buy]}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {orderedGames.length > 4 && (
            <button onClick={() => setShowAll((x) => !x)} className="self-start rounded-md bg-canvas px-3 py-1.5 text-[13px] font-medium text-slate-600 hover:text-slate-900">
              {showAll ? "Show fewer maps" : `Show ${Math.min(10, orderedGames.length) - 4} more maps`}
            </button>
          )}
        </div>
      </Card>
    </>
  );
}
