"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Page } from "@/components/Page";
import { MapCanvas, type Layer, type Pt } from "@/components/MapCanvas";
import { RoundExplorer } from "@/components/RoundExplorer";
import { MovementMap } from "@/components/MovementMap";
import { QUESTIONS, QuestionAnswer, QuestionList, type Question } from "@/components/MapQuestions";
import { Bar, Card, Icon, MiniBars, SectionTitle, Segmented, Toggle } from "@/components/ui";
import { ACCENT, LOSS, pct, rateColor, recordColor, title, WIN } from "@/lib/format";
import type { TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";
import { useMatch } from "@/components/MatchContext";
import { AgentName, useIcons } from "@/lib/icons";
import { duelSvg } from "@/components/DuelOverlay";
import { useMapMeta } from "@/lib/useData";
import { useWalkGrid } from "@/lib/walk";
import { zoneOf } from "@/lib/zones";

const SKY: [string, string, string] = ["#0C4A6E", "#38BDF8", "#E0F2FE"];

type SideF = "attacker" | "defender" | "both";
type View = "fk" | "plants" | "fights" | "util" | "op";
type Phase = "all" | "early" | "mid" | "late";

const VIEWS: { key: View; label: string; icon: string; what: string }[] = [
  { key: "fk", label: "Opening duels", icon: "sword", what: "Where the first kill of each round happened." },
  { key: "fights", label: "Kills & deaths", icon: "target", what: "Where their players got kills and where they died." },
  { key: "util", label: "Utility", icon: "spark", what: "Where they used each ability. Zoom in on a time of the round to see their setups." },
  { key: "plants", label: "Plants", icon: "flag", what: "Where they planted the spike on attack." },
  { key: "op", label: "Operator", icon: "scope", what: "Where their Operator got kills and where the Operator player died." },
];

const PHASES: { key: Phase; label: string; from: number; to: number }[] = [
  { key: "all", label: "Whole round", from: -60, to: 200 },
  { key: "early", label: "First 20 s", from: -60, to: 20 },
  { key: "mid", label: "20 – 50 s", from: 20, to: 50 },
  { key: "late", label: "After 50 s", from: 50, to: 200 },
];

/** Legend entries per view: [swatch kind, color, text]. */
type Swatch = ["dot" | "ring" | "icon" | "line" | "path", string, string];

const ADV_KEY = "scout.advanced";

export default function WarRoomPage() {
  return (
    <Page href="/war-room" title={({ them, scope }) => `${them.team.name} on ${title(scope.map ?? "")}`}>
      {({ them, us, scope }) => <WarRoom them={them} us={us} scope={scope} />}
    </Page>
  );
}

function useAdvanced() {
  const [adv, setAdv] = useState<{ movement: boolean; replay: boolean }>({ movement: true, replay: true });
  useEffect(() => {
    try {
      const s = localStorage.getItem(ADV_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (s) setAdv((a) => ({ ...a, ...JSON.parse(s) }));
    } catch {}
  }, []);
  const set = (k: "movement" | "replay") =>
    setAdv((a) => {
      const n = { ...a, [k]: !a[k] };
      localStorage.setItem(ADV_KEY, JSON.stringify(n));
      return n;
    });
  return [adv, set] as const;
}

function WarRoom({ them, us, scope }: { them: TeamProfile; us: TeamProfile; scope: Scope }) {
  const { filters, setFilters } = useMatch();
  const icons = useIcons();
  const side: SideF = filters.side;
  const setSide = (v: SideF) => setFilters({ side: v });
  const [mode, setMode] = useState<"heat" | "dots">("dots");
  const [callouts, setCallouts] = useState(true);
  const [view, setView] = useState<View>("fk");
  const [phase, setPhase] = useState<Phase>("all");
  const [adv, toggleAdv] = useAdvanced();
  const [qid, setQid] = useState<string | null>(null);
  const q = QUESTIONS.find((x) => x.id === qid) ?? null;
  const pick = (x: Question) => {
    if (x.id === qid) {
      setQid(null);
      return;
    }
    setQid(x.id);
    setSide(x.side);
    setPhase(x.phase);
    setView(x.view);
  };
  const activeMap = scope.map ?? "";
  const sp = them.spatial[activeMap];
  const { roundOk, playerOk } = scope;
  const ph = PHASES.find((p) => p.key === phase)!;
  // side is already part of the round filter; points without a round link still check it here
  const sideOk = (s: 0 | 1, ri?: number) => roundOk(ri) && (side === "both" || (side === "attacker" ? s === 0 : s === 1));
  const tOk = (t: number) => t >= ph.from && t < ph.to;

  const { data: meta } = useMapMeta(activeMap || null);
  const grid = useWalkGrid(activeMap || undefined);
  // null = start on the busiest place; "*" = everywhere
  const [zoneSel, setZone] = useState<string | null>(null);
  const [pathsOn, setPathsOn] = useState(true);
  const duelBase = useMemo(
    () => (sp?.duels ?? []).filter((d) => sideOk(d[2], d[0]) && tOk(d[1]) && playerOk(d[5])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sp, side, phase, scope],
  );
  const duelZones = useMemo(() => {
    const c = new Map<string, { n: number; w: number }>();
    for (const d of duelBase) {
      if (!d[7]) continue;
      const z = zoneOf(meta, d[7][0], d[7][1]);
      const x = c.get(z) ?? { n: 0, w: 0 };
      x.n++;
      x.w += d[3];
      c.set(z, x);
    }
    return [...c.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 8);
  }, [duelBase, meta]);
  const zone = zoneSel === "*" ? null : zoneSel ?? duelZones[0]?.[0] ?? null;
  const duels = useMemo(() => (zone ? duelBase.filter((d) => d[7] && zoneOf(meta, d[7][0], d[7][1]) === zone) : duelBase), [duelBase, zone, meta]);
  // paths need a zone or a small set, or the map turns into spaghetti
  const showPaths = pathsOn && duels.length <= 40;
  const duelEls = useMemo(() => (view === "fk" && mode === "dots" && sp?.duels ? duelSvg(duels, them.names, grid, showPaths) : null), [view, mode, sp, duels, them, grid, showPaths]);

  const { layer, legend, count } = useMemo(() => {
    const L = (pts: Pt[]): Layer => ({ id: view, kind: mode, points: pts, color: ACCENT, palette: SKY, opacity: mode === "heat" ? 0.8 : 0.92 });
    const none = { layer: null as Layer | null, legend: [] as Swatch[], count: "" };
    if (!sp) return none;
    const nm = (pid: string) => them.names[pid] ?? "";
    if (view === "fk" && sp.duels && mode === "dots") {
      const w = duels.filter((d) => d[3]).length;
      return {
        layer: null,
        legend: [
          ["line", WIN, `Won (${w})`],
          ["line", LOSS, `Lost (${duels.length - w})`],
          ["dot", ACCENT, "Their player · white = opponent · arrow points at who died"],
          ...(showPaths ? ([["path", ACCENT, "How they got there, last 10 s (dashed = opponent)"]] as Swatch[]) : []),
        ] as Swatch[],
        count: `${duels.length} opening duels${zone ? ` in ${zone}` : ""}`,
      };
    }
    if (view === "fk") {
      const pts: Pt[] = [];
      for (const k of sp.kills) if (k[6] && sideOk(k[3], k[8]) && tOk(k[2]) && playerOk(k[5])) pts.push({ u: k[0], v: k[1], r: 8, color: WIN, title: `${clock(k[2])} opening kill by ${nm(k[5])} (${title(k[4])})` });
      const won = pts.length;
      for (const k of sp.deaths) if (k[6] && sideOk(k[3], k[8]) && tOk(k[2]) && playerOk(k[5])) pts.push({ u: k[0], v: k[1], r: 8, color: LOSS, ring: true, title: `${clock(k[2])} opening death: ${nm(k[5])}` });
      return { layer: L(pts), legend: [["dot", WIN, `Won, where their player shot from (${won})`], ["ring", LOSS, `Lost, where their player died (${pts.length - won})`]] as Swatch[], count: `${pts.length} opening duels` };
    }
    if (view === "fights") {
      const k = sp.kills.filter((x) => sideOk(x[3], x[8]) && tOk(x[2]) && playerOk(x[5])).map((x) => ({ u: x[0], v: x[1], r: 6, color: WIN, title: `${clock(x[2])} ${nm(x[5])} killed with ${title(x[4])}` }));
      const d = sp.deaths.filter((x) => sideOk(x[3], x[8]) && tOk(x[2]) && playerOk(x[5])).map((x) => ({ u: x[0], v: x[1], r: 6, color: LOSS, ring: true, title: `${clock(x[2])} ${nm(x[5])} died` }));
      return { layer: L([...d, ...k]), legend: [["dot", WIN, `Kill (${k.length})`], ["ring", LOSS, `Death (${d.length})`]] as Swatch[], count: `${k.length} kills and ${d.length} deaths` };
    }
    if (view === "util") {
      const cs = sp.casts.filter((c) => sideOk(c[3], c[9]) && tOk(c[2]) && playerOk(c[6]));
      // with few enough casts, show each one as its ability icon
      const big = mode === "dots" && cs.length <= 300;
      const pts = cs.map((c) => {
        const ic = big ? icons.ability(c[4]) : null;
        return { u: c[0], v: c[1], r: ic ? 12 : 5, icon: ic?.src, color: ic ? "#1E293B" : "#7DD3FC", title: `${c[2] < 0 ? "Buy phase" : clock(c[2])} ${nm(c[6])} (${title(c[5])}): ${ic?.name ?? title(c[4])}` };
      });
      return { layer: L(pts), legend: [[big ? "icon" : "dot", "#7DD3FC", big ? "Each icon is one ability, where it was used. Hover for who and when." : "Each dot is one ability. Narrow the time or filters to see icons."]] as Swatch[], count: `${cs.length} abilities` };
    }
    if (view === "plants") {
      const ps = sp.plants.filter((p) => roundOk(p[5]) && tOk(p[2]) && side !== "defender");
      const w = ps.filter((p) => p[4]).length;
      return {
        layer: L(ps.map((p) => ({ u: p[0], v: p[1], r: 7, color: p[4] ? WIN : LOSS, title: `${clock(p[2])} plant on ${p[3]}, round ${p[4] ? "won" : "lost"}` }))),
        legend: [["dot", WIN, `Round won (${w})`], ["dot", LOSS, `Round lost (${ps.length - w})`]] as Swatch[],
        count: side === "defender" ? "Plants only happen on attack: switch the side to Attack or Both" : `${ps.length} plants`,
      };
    }
    const os = sp.op.filter((o) => sideOk(o[3], o[6]) && tOk(o[2]) && playerOk(o[4]));
    const k = os.filter((o) => o[5]).length;
    return {
      layer: L(os.map((o) => ({ u: o[0], v: o[1], r: 8, color: o[5] ? WIN : LOSS, ring: !o[5], title: `${clock(o[2])} ${nm(o[4])}: ${o[5] ? "Operator kill" : "died holding the Operator"}` }))),
      legend: [["dot", WIN, `Operator kill (${k})`], ["ring", LOSS, `Operator player died (${os.length - k})`]] as Swatch[],
      count: `${k} Operator kills`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp, view, side, mode, phase, scope, them, icons, duels, zone, showPaths]);

  const rounds = scope.rounds;
  const atk = rounds.filter((r) => r.side === "attacker");
  const def = rounds.filter((r) => r.side === "defender");
  const sites = useMemo(() => {
    const s = new Map<string, { n: number; won: number; t: number[] }>();
    for (const r of atk) {
      if (!r.plant) continue;
      const x = s.get(r.plant) ?? { n: 0, won: 0, t: [] };
      x.n++;
      x.won += r.won ? 1 : 0;
      if (r.pt !== null) x.t.push(r.pt);
      s.set(r.plant, x);
    }
    return [...s.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [atk]);
  const retake = useMemo(() => {
    const s = new Map<string, { n: number; won: number }>();
    for (const r of def) {
      if (!r.plant) continue;
      const x = s.get(r.plant) ?? { n: 0, won: 0 };
      x.n++;
      x.won += r.won ? 1 : 0;
      s.set(r.plant, x);
    }
    return s;
  }, [def]);
  const fkZones = useMemo(() => {
    const z = new Map<string, { us: number; them: number }>();
    for (const r of rounds) {
      if (r.fk === null || !r.fkz || (side !== "both" && r.side !== side)) continue;
      const x = z.get(r.fkz) ?? { us: 0, them: 0 };
      if (r.fk) x.them++;
      else x.us++;
      z.set(r.fkz, x);
    }
    return [...z.entries()].sort((a, b) => b[1].us + b[1].them - (a[1].us + a[1].them)).slice(0, 7);
  }, [rounds, side]);
  const plantHist = useMemo(() => {
    const bins = [0, 0, 0, 0, 0, 0, 0];
    for (const r of atk) if (r.pt !== null) bins[Math.min(6, Math.floor(r.pt / 15))]++;
    return bins;
  }, [atk]);
  const pool = them.pool[activeMap];
  const comps = them.comps[activeMap] ?? [];
  const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);

  if (!activeMap) return <Card>No maps recorded for {them.team.name}.</Card>;

  return (
    <>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,1fr)]">
        <Card className="self-start xl:sticky xl:top-4">
          <div className="flex flex-col gap-2">
            <StepLabel n={1}>Show on the map</StepLabel>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5" role="radiogroup" aria-label="Map view">
              {VIEWS.map((v) => {
                const on = v.key === view;
                return (
                  <button
                    key={v.key}
                    role="radio"
                    aria-checked={on}
                    onClick={() => setView(v.key)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[13px] font-semibold transition-colors ${on ? "border-sky-300 bg-sky-400 text-[#0B1120] shadow-[0_0_18px_rgba(56,189,248,.35)]" : "border-edge bg-canvas text-slate-600 hover:border-sky-400/50 hover:text-slate-900"}`}
                  >
                    <Icon name={v.icon} size={20} />
                    <span className="text-center leading-tight">{v.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[13.5px] text-slate-600">{VIEWS.find((v) => v.key === view)!.what}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StepLabel n={2}>When in the round</StepLabel>
            <Segmented value={phase} onChange={setPhase} options={PHASES.map((p) => ({ value: p.key, label: p.label }))} />
          </div>
          {view === "fk" && duelEls && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <StepLabel n={3}>Where</StepLabel>
                <button onClick={() => setZone("*")} className={`rounded-md px-2.5 py-1 text-[12.5px] font-medium ${!zone ? "bg-slate-200 text-slate-950" : "bg-canvas text-slate-500 hover:text-slate-800"}`}>
                  Everywhere
                </button>
                {duelZones.map(([z, x]) => (
                  <button key={z} onClick={() => setZone(z === zone ? "*" : z)} title={`They won ${x.w} of ${x.n}`} className={`rounded-md px-2.5 py-1 text-[12.5px] font-medium ${zone === z ? "bg-sky-400 text-[#0B1120]" : "bg-canvas text-slate-500 hover:text-slate-800"}`}>
                    {z}{" "}
                    <span className="font-semibold tabular-nums" style={{ color: zone === z ? undefined : recordColor(x.w, x.n - x.w) }}>
                      {x.w}–{x.n - x.w}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-[12px] text-slate-400">
                <Toggle on={pathsOn} color={ACCENT} onClick={() => setPathsOn((x) => !x)}>
                  How they got there
                </Toggle>
                {pathsOn && !showPaths && <span>Pick a place or a shorter time to see the paths.</span>}
                <span className="ml-auto">Numbers = duels won–lost</span>
              </div>
            </div>
          )}
          <MapCanvas map={activeMap} layers={layer && layer.points.length ? [layer] : []} callouts={callouts}>
            {duelEls}
          </MapCanvas>
          <div className="flex flex-col gap-1.5">
            {legend.map(([k, c, text]) => (
              <span key={text} className="flex items-center gap-2 text-[13px] text-slate-700">
                {k === "dot" && <span className="h-3 w-3 flex-none rounded-full border border-[#0B1120]" style={{ background: c }} />}
                {k === "ring" && <span className="h-3 w-3 flex-none rounded-full border-[3px] bg-[#0B1120]" style={{ borderColor: c }} />}
                {k === "line" && <span className="h-[3px] w-4 flex-none rounded" style={{ background: c }} />}
                {k === "path" && <span className="w-4 flex-none border-t-2 border-dashed" style={{ borderColor: c }} />}
                {k === "icon" && <span className="flex h-4 w-4 flex-none items-center justify-center rounded-full bg-slate-200 text-slate-600"><Icon name="spark" size={11} /></span>}
                {text}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-[12.5px] text-slate-500">
            <span>
              {count}
              {side !== "both" ? ` on ${side === "attacker" ? "attack" : "defense"}` : ""}
              {phase !== "all" ? `, ${ph.label.toLowerCase()}` : ""}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Toggle on={callouts} color="#CBD5E1" onClick={() => setCallouts((c) => !c)}>
                Callouts
              </Toggle>
              <Segmented value={mode} onChange={setMode} options={[{ value: "dots", label: "Each event" }, { value: "heat", label: "Heat map" }]} />
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <SectionTitle sub="Pick a question: the map switches to the view, side and time that answer it, and a short answer appears here.">Quick answers</SectionTitle>
            <QuestionList active={qid} onPick={pick} />
          </Card>
          {q && <QuestionAnswer q={q} them={them} map={activeMap} rounds={rounds} />}
          <Card>
            <SectionTitle right={pool && <span className="text-[12.5px] text-slate-400"><b className="font-semibold" style={{ color: recordColor(pool.w, pool.l) }}>{pool.w}–{pool.l}</b> in maps</span>}>Sites</SectionTitle>
            <div className="grid grid-cols-2 gap-3">
              {[
                ["Attack win", atk],
                ["Defense win", def],
              ].map(([l, rs]) => (
                <div key={l as string} className="flex flex-col rounded-lg bg-canvas px-3 py-2.5">
                  <span className="text-[12px] text-slate-400">{l as string}</span>
                  {(() => {
                    const list = rs as typeof atk;
                    const v = list.length ? list.filter((r) => r.won).length / list.length : null;
                    return (
                      <span className="font-display text-2xl font-semibold" style={{ color: rateColor(v) ?? "#F8FBFE" }}>
                        {pct(v)}
                      </span>
                    );
                  })()}
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[12px] text-slate-400">Plants · round win · median time</span>
              {sites.map(([s, x]) => (
                <div key={s} className="grid grid-cols-[52px_1fr_auto] items-center gap-2 text-[13px]">
                  <span className="font-semibold">{s}</span>
                  <Bar value={x.n} max={Math.max(...sites.map(([, y]) => y.n))} color={ACCENT} width="100%" />
                  <span className="whitespace-nowrap text-slate-600 tabular-nums">
                    {x.n} · <b className="font-semibold" style={{ color: rateColor(x.won / x.n) }}>won {pct(x.won / x.n)}</b> · {median(x.t) ?? "–"}s
                  </span>
                </div>
              ))}
              <span className="text-[12px] text-slate-400">
                Plant rate {pct(atk.filter((r) => r.plant).length / Math.max(1, atk.length))} · retakes {[...retake.entries()].map(([s, x]) => `${s} ${x.won}/${x.n}`).join(", ") || "none"}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] text-slate-400">Plant time (s)</span>
              <MiniBars values={plantHist} labels={["0", "15", "30", "45", "60", "75", "90+"]} height={48} />
            </div>
          </Card>
          <Card>
            <SectionTitle hint="Click a row to see those duels on the map.">Opening duels by zone</SectionTitle>
            <table className="t">
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Won</th>
                  <th>Lost</th>
                </tr>
              </thead>
              <tbody>
                {fkZones.map(([z, x]) => (
                  <tr key={z} onClick={() => { setView("fk"); setMode("dots"); setZone(z); }} className="cursor-pointer hover:bg-slate-50" title="Show these duels on the map">
                    <th className="font-semibold">{z}</th>
                    <td className="font-semibold tabular-nums" style={{ color: WIN }}>{x.them}</td>
                    <td className="font-semibold tabular-nums" style={{ color: LOSS }}>{x.us}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card>
            <SectionTitle>Compositions</SectionTitle>
            {comps.map((c) => (
              <div key={c.agents.join()} className="flex items-center gap-3 text-[13px]">
                <span className="flex min-w-0 flex-1 flex-wrap gap-1.5 text-slate-700">
                  {c.agents.map((a) => (
                    <AgentName key={a} name={a} size={22} hideName />
                  ))}
                  <span className="ml-1 self-center text-[12px] text-slate-400">{c.agents.join(", ")}</span>
                </span>
                <span className="text-[12px] tabular-nums text-slate-400">{c.n}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-edge bg-panel px-5 py-3">
        <span className="font-display text-[17px] font-semibold uppercase tracking-wide text-slate-950">Advanced</span>
        <span className="text-[13px] text-slate-500">Turn on the deeper views you want to see.</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Switch on={adv.movement} onClick={() => toggleAdv("movement")} label="Movement across rounds" />
          <Switch on={adv.replay} onClick={() => toggleAdv("replay")} label="Round replay" />
        </div>
      </div>
      {adv.movement && <MovementMap key={`mv${activeMap}`} them={them} us={us} map={activeMap} scope={scope} />}
      {adv.replay && <RoundExplorer key={activeMap} them={them} us={us} map={activeMap} scope={scope} />}
    </>
  );
}

const clock = (s: number) => (s < 0 ? "Buy" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

/** Numbered label so the map controls read as steps: what, when, where. */
function StepLabel({ n, children }: { n: number; children: ReactNode }) {
  return (
    <span className="mr-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-slate-500">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-400/20 text-[11px] font-extrabold text-sky-300">{n}</span>
      {children}
    </span>
  );
}

function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} onClick={onClick} className="flex items-center gap-2 rounded-lg bg-canvas px-3 py-2 text-[13px] font-medium text-slate-700">
      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-sky-400" : "bg-slate-200"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}
