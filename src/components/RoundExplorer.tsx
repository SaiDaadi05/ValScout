"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MapCanvas } from "./MapCanvas";
import { FxMark, MarkerLegend, PlayerMarker } from "./MapFx";
import { Card, Icon, SectionTitle, Segmented, Toggle } from "./ui";
import { useReplay } from "@/lib/useData";
import { AbilityName, AgentName, useIcons } from "@/lib/icons";
import { ACCENT, BUY_LABEL, LOSS, title, WIN } from "@/lib/format";

const BUY_LETTER: Record<string, string> = { pistol: "P", eco: "E", half: "H", full: "F" };
import { abilitySpec, lifetime } from "@/lib/abilityData";
import { posAt, runSpeedUV, trail, useWalkGrid } from "@/lib/walk";
import { useMapTransform } from "@/lib/useMapTransform";
import type { OpSource, Replay, ReplayRound, TeamProfile } from "@/lib/types";
import type { Scope } from "@/lib/filters";

const THEM_C = "#FB7185";
const OPP_C = "#CBD5E1";

type Show = "moves" | "trails" | "util" | "kills" | "names";
const SHOW: { k: Show; label: string; tip: string }[] = [
  { k: "moves", label: "Players", tip: "Each player's agent icon, moving from barrier drop. A dashed ring means the position is reconstructed between sightings." },
  { k: "trails", label: "Trails", tip: "The last 5 seconds of movement behind each player." },
  { k: "util", label: "Utility", tip: "Abilities while they are active: smokes as discs, walls as thick lines, damage areas as dashed rings, traps as icons." },
  { k: "kills", label: "Kills", tip: "A line from killer to victim for 3 seconds, then an X where the player died." },
  { k: "names", label: "Names", tip: "Player names under the icons." },
];

export function RoundExplorer({ them, map, scope }: { them: TeamProfile; us: TeamProfile; map: string; scope: Scope }) {
  const games = scope.games.filter((g) => g.map === map);
  const [gid, setGid] = useState<string | null>(null);
  const active = games.find((g) => g.gid === gid) ?? games[0];
  const { data: rep, loading } = useReplay(active?.gid ?? null);
  // rounds of the open game that pass the filters
  const matching = new Set(scope.rounds.filter((r) => r.gid === active?.gid).map((r) => r.rn));
  const [rnSel, setRn] = useState<number | null>(null);
  const rn = rnSel ?? Math.min(...matching, 99);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<"1" | "2" | "4">("2");
  const [show, setShow] = useState<Record<Show, boolean>>({ moves: true, trails: true, util: true, kills: true, names: false });
  const round = rep?.rounds.find((r) => r.rn === rn) ?? rep?.rounds[0];
  const tid = them.team.id;
  const icons = useIcons();
  const grid = useWalkGrid(map);
  const tf = useMapTransform(map);
  const run = runSpeedUV(tf?.mapUnitsPerMeterOrNull());
  const hasMoves = !!round?.trk && Object.keys(round.trk).length > 0;

  useEffect(() => {
    if (!playing || !round) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * +speed;
      last = now;
      setT((x) => {
        const nx = x + dt;
        if (nx >= round.dur) {
          setPlaying(false);
          return round.dur;
        }
        return nx;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, round, speed]);

  const base = useMemo(() => {
    if (!rep || !round) return null;
    const team = (pid: string) => rep.players[pid]?.team;
    const nm = (pid: string) => rep.players[pid]?.name ?? pid;
    const events = [
      ...round.kills.map((k) => ({ t: k[0], kind: "kill" as const, text: `${nm(k[1])} killed ${nm(k[2])}`, sub: k[3] ? title(k[3]) : "", mine: team(k[1]) === tid })),
      ...round.casts.filter((c) => c[3] === "ULTIMATE").map((c) => ({ t: c[0], kind: "ult" as const, text: `${nm(c[1])} used their ultimate`, sub: c[2], mine: team(c[1]) === tid })),
      ...(round.plant ? [{ t: round.plant.t, kind: "plant" as const, text: `Spike planted on ${round.plant.site ?? "?"}`, sub: nm(round.plant.by), mine: team(round.plant.by) === tid }] : []),
      ...(round.defuse ? [{ t: round.defuse.t, kind: "defuse" as const, text: "Spike defused", sub: nm(round.defuse.by), mine: team(round.defuse.by) === tid }] : []),
    ].sort((a, b) => a.t - b.t);
    const deadAt = new Map<string, number>();
    const deadUV = new Map<string, [number, number] | null>();
    for (const k of round.kills)
      if (!deadAt.has(k[2])) {
        deadAt.set(k[2], k[0]);
        deadUV.set(k[2], k[5]);
      }
    return { events, deadAt, deadUV, nm, team };
  }, [rep, round, tid]);

  const svg = useMemo(() => {
    if (!rep || !round || !base) return null;
    const { team, nm, deadAt, deadUV } = base;
    const col = (pid: string) => (team(pid) === tid ? THEM_C : OPP_C);
    const out: ReactNode[] = [];
    if (show.util) {
      for (const [i, c] of round.casts.entries()) {
        if (!c[4] || c[0] > t) continue;
        // a trap stops when its owner dies
        // Chamber's and Cypher's utility goes when they die; the table says which
        if (abilitySpec(c[2])?.timing.destroyedOnDeath && (deadAt.get(c[1]) ?? 1e9) < t) continue;
        const ic = icons.ability(c[2]);
        out.push(<FxMark key={`c${i}`} u={c[4][0]} v={c[4][1]} dir={c[5]} name={c[2]} age={t - Math.max(c[0], -2)} color={col(c[1])} icon={ic?.src} tf={tf} grid={grid} title={`${clock(Math.max(0, c[0]))} ${nm(c[1])}: ${ic?.name ?? title(c[2])}`} />);
      }
    }
    if (round.plant?.uv && round.plant.t <= t) {
      const [u, v] = round.plant.uv;
      out.push(
        <g key="spike">
          <circle cx={u * 1000} cy={v * 1000} r={16} fill="#F8FAFC" stroke="#0B1120" strokeWidth={3} />
          <text x={u * 1000} y={v * 1000 + 5} textAnchor="middle" fontSize={13} fontWeight={800} fill="#0B1120">
            SPIKE
          </text>
        </g>,
      );
    }
    if (show.kills) {
      for (const [i, k] of round.kills.entries()) {
        if (k[0] > t || t - k[0] > 3 || !k[4] || !k[5]) continue;
        out.push(<line key={`k${i}`} x1={k[4][0] * 1000} y1={k[4][1] * 1000} x2={k[5][0] * 1000} y2={k[5][1] * 1000} stroke={col(k[1])} strokeWidth={3} strokeDasharray="8 6" opacity={1 - (t - k[0]) / 3.5} />);
      }
    }
    const trk = round.trk ?? {};
    const under = out.length; // last-seen markers go below everyone who is moving
    for (const pid of Object.keys(rep.players)) {
      const f = trk[pid];
      const died = deadAt.get(pid);
      if (died !== undefined && died <= t) {
        const d = deadUV.get(pid);
        if (d && show.kills) out.push(<PlayerMarker key={`d${pid}`} u={d[0]} v={d[1]} color={col(pid)} dead title={`${nm(pid)} died at ${clock(died)}`} />);
        continue;
      }
      if (!f || !show.moves) continue;
      if (show.trails) {
        const tr = trail(f, Math.max(0, t - 5), t, grid, 0.4, grid, run);
        if (tr) out.push(<path key={`t${pid}`} d={tr} fill="none" stroke={col(pid)} strokeWidth={3} strokeOpacity={0.45} strokeLinejoin="round" />);
      }
      const p = posAt(f, t, grid, true, run);
      if (!p) continue;
      const agent = rep.players[pid]?.agent;
      const ghost = !!p.held && p.gap > 3;
      const note = ghost && p.seen !== undefined ? `, last seen here at ${clock(p.seen)}` : p.gap > 3 ? ", estimated path" : "";
      const mk = <PlayerMarker key={`p${pid}`} u={p.u} v={p.v} color={col(pid)} icon={icons.agent(agent)} faded={p.gap > 3} ghost={ghost} label={show.names ? nm(pid) : undefined} title={`${nm(pid)} (${title(agent)})${note}`} />;
      if (ghost) out.splice(under, 0, mk);
      else out.push(mk);
    }
    return out;
  }, [rep, round, base, t, show, icons, grid, tf, run, tid]);

  if (!games.length) return null;
  const opp = active ? Object.entries(rep?.teams ?? {}).find(([id]) => id !== tid) : undefined;
  return (
    <Card>
      <SectionTitle
        sub="Pick a round and press play: players move from barrier drop, abilities show while they are active, and kills appear as they happen. Movement is rebuilt from the positions the match feed records, so between sightings it is an estimate."
        right={
          <select value={active?.gid} onChange={(e) => { setGid(e.target.value); setRn(null); setT(0); setPlaying(false); }} className="rounded-md border border-slate-200 bg-canvas px-2 py-1.5 text-[13px]">
            {games.map((g) => (
              <option key={g.gid} value={g.gid}>
                {g.date} vs {g.opp} ({g.score}–{g.oscore})
              </option>
            ))}
          </select>
        }
      >
        Round replay
      </SectionTitle>
      {loading || !rep || !round || !base || !svg ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
      ) : (
        <>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Rounds">
            {rep.rounds.map((r) => {
              const won = r.win === tid;
              const sel = r.rn === round.rn;
              const inScope = matching.has(r.rn);
              return (
                <button
                  key={r.rn}
                  role="tab"
                  aria-selected={sel}
                  onClick={() => { setRn(r.rn); setT(0); setPlaying(false); }}
                  title={`Round ${r.rn}: ${won ? them.team.name : opp?.[1]} won (${r.wt ?? ""}), ${them.team.name} ${BUY_LABEL[r.buy[tid]]}`}
                  className={`flex h-11 w-9 flex-col items-center justify-center rounded-md text-[11px] font-bold ${sel ? "ring-2 ring-slate-900 ring-offset-2 ring-offset-[#111a2d]" : ""}`}
                  style={{ background: won ? `${WIN}2E` : `${LOSS}2E`, color: won ? WIN : LOSS, opacity: inScope || sel ? 1 : 0.3 }}
                >
                  {r.rn}
                  <span className="text-[9.5px] font-extrabold opacity-80">{BUY_LETTER[r.buy[tid]]}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-400">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: WIN }} /> {them.team.name} won</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: LOSS }} /> {them.team.name} lost</span>
            <span>Letter = their buy (P E H F)</span>
            {matching.size < rep.rounds.length && <span>Faded rounds don&apos;t match the filters</span>}
          </div>
          <RoundStory rep={rep} round={round} tid={tid} />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[12px] text-slate-400">Show</span>
                {SHOW.map((x) => (
                  <span key={x.k} title={x.tip}>
                    <Toggle on={show[x.k]} color={ACCENT} onClick={() => setShow((s) => ({ ...s, [x.k]: !s[x.k] }))}>
                      {x.label}
                    </Toggle>
                  </span>
                ))}
              </div>
              <MapCanvas map={map} callouts showSites>
                {svg}
              </MapCanvas>
              {show.moves && hasMoves && <MarkerLegend />}
              {!hasMoves && <span className="text-[12px] text-slate-400">This data was built before movement was added. Run the pipeline again to see players move.</span>}
              <div className="flex items-center gap-3">
                <button onClick={() => { if (t >= round.dur) setT(0); setPlaying((p) => !p); }} className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-sky-400 text-[#0B1120]" aria-label={playing ? "Pause" : "Play"}>
                  <Icon name={playing ? "pause" : "play"} size={16} />
                </button>
                <span className="w-12 font-display text-[20px] font-semibold tabular-nums">{clock(Math.min(t, round.dur))}</span>
                <Scrubber round={round} t={t} tid={tid} team={base.team} onSeek={(x) => { setT(x); setPlaying(false); }} />
                <Segmented value={speed} onChange={setSpeed} options={[{ value: "1", label: "1×" }, { value: "2", label: "2×" }, { value: "4", label: "4×" }]} />
              </div>
              <UtilityLanes rep={rep} round={round} tid={tid} t={t} deadAt={base.deadAt} onSeek={(x) => { setT(x); setPlaying(false); }} />
            </div>
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(rep.teams).map(([id, name]) => {
                  const roster = Object.entries(rep.players).filter(([, p]) => p.team === id);
                  const alive = roster.filter(([pid]) => (base.deadAt.get(pid) ?? 1e9) > t).length;
                  const mine = id === tid;
                  return (
                    <div key={id} className="flex flex-col gap-1.5 rounded-lg bg-canvas p-2.5" style={{ boxShadow: `inset 0 3px 0 ${mine ? THEM_C : OPP_C}` }}>
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="truncate text-[13px] font-semibold" style={{ color: mine ? THEM_C : OPP_C }}>{name}</span>
                        <span className="font-display text-[18px] font-bold tabular-nums text-slate-950" title="Players alive">{alive}</span>
                      </div>
                      <span className="text-[11.5px] text-slate-400">
                        {round.sides[id] === "attacker" ? "Attack" : "Defense"} · {BUY_LABEL[round.buy[id]]} · {(round.lv[id] ?? 0).toLocaleString()}
                      </span>
                      <ul className="flex flex-col gap-0.5">
                        {roster.map(([pid, p]) => {
                          const dead = (base.deadAt.get(pid) ?? 1e9) <= t;
                          const op = round.weapons[pid] === "operator" || round.opsrc?.[pid] === "m";
                          const src = round.opsrc?.[pid];
                          return (
                            <li key={pid} className={`flex items-center justify-between gap-1 text-[12px] ${dead ? "text-slate-400 line-through decoration-slate-500" : "text-slate-800"}`}>
                              <span className="flex min-w-0 items-center gap-1.5 truncate">
                                <AgentName name={p.agent} size={16} hideName /> {p.name}
                              </span>
                              {op && (
                                <span className="flex-none rounded bg-sky-400/15 px-1 text-[10px] font-semibold text-sky-300" title={src ? SRC_LABEL[src] : "Operator"}>
                                  OP{src === "a" || src === "m" ? "*" : ""}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
              <ol className="flex max-h-[440px] flex-col overflow-y-auto pr-1 text-[13px]">
                {base.events.map((e, i) => (
                  <li key={i}>
                    <button onClick={() => { setT(Math.max(0, e.t - 2)); setPlaying(false); }} className={`flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-slate-100 ${e.t <= t ? "" : "opacity-35"}`}>
                      <span className="w-9 flex-none pt-px font-display text-[14px] font-semibold tabular-nums text-slate-500">{clock(e.t)}</span>
                      <span className="mt-0.5 flex-none" style={{ color: e.kind === "plant" || e.kind === "defuse" ? "#F8FAFC" : e.mine ? THEM_C : OPP_C }}>
                        <Icon name={e.kind === "kill" ? "target" : e.kind === "ult" ? "spark" : "flag"} size={15} />
                      </span>
                      <span className="flex flex-col">
                        <span className="font-medium text-slate-900">{e.text}</span>
                        {e.sub && (e.kind === "ult" ? <AbilityName name={e.sub} size={14} className="text-[12px] text-slate-400" /> : <span className="text-[12px] text-slate-400">{e.sub}</span>)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {Object.values(round.opsrc ?? {}).some((x) => x === "a" || x === "m") && <span className="text-[11.5px] text-slate-400">OP* = Operator picked up, not bought (inferred from the feed).</span>}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

/** Round time bar with a tick for every kill and the plant. */
function Scrubber({ round, t, tid, team, onSeek }: { round: ReplayRound; t: number; tid: string; team: (pid: string) => string | undefined; onSeek: (t: number) => void }) {
  const dur = Math.max(1, round.dur);
  return (
    <div className="relative h-8 flex-1">
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-slate-100" />
      <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-sky-400" style={{ width: `${(Math.min(t, dur) / dur) * 100}%` }} />
      {round.kills.map((k, i) => (
        <span key={i} className="absolute top-0 h-2.5 w-0.5 rounded" style={{ left: `${(k[0] / dur) * 100}%`, background: team(k[1]) === tid ? THEM_C : OPP_C }} title={`Kill at ${clock(k[0])}`} />
      ))}
      {round.plant && <span className="absolute bottom-0 h-2.5 w-1 rounded bg-white" style={{ left: `${(round.plant.t / dur) * 100}%` }} title={`Plant at ${clock(round.plant.t)}`} />}
      <input aria-label="Round time" type="range" min={0} max={dur} step={0.1} value={Math.min(t, dur)} onChange={(e) => onSeek(+e.target.value)} className="absolute inset-0 w-full cursor-pointer opacity-0" />
      <span className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0B1120] bg-white" style={{ left: `${(Math.min(t, dur) / dur) * 100}%` }} />
    </div>
  );
}

/** One row per player: a bar for each ability from when it was used until it wears off. */
function UtilityLanes({ rep, round, tid, t, deadAt, onSeek }: { rep: Replay; round: ReplayRound; tid: string; t: number; deadAt: Map<string, number>; onSeek: (t: number) => void }) {
  const icons = useIcons();
  const dur = Math.max(1, round.dur);
  const rows = Object.entries(rep.players)
    .sort((a, b) => (a[1].team === tid ? 0 : 1) - (b[1].team === tid ? 0 : 1))
    .map(([pid, p]) => ({ pid, p, casts: round.casts.filter((c) => c[1] === pid) }))
    .filter((r) => r.casts.length);
  const [open, setOpen] = useState(true);
  if (!rows.length) return null;
  const pctOf = (x: number) => `${(Math.max(0, Math.min(dur, x)) / dur) * 100}%`;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-canvas p-3">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center justify-between text-left text-[13px] font-semibold text-slate-800">
        <span>
          When each ability was up <span className="font-normal text-slate-400">· bar = time active (approximate)</span>
        </span>
        <span className={`transition-transform ${open ? "rotate-180" : ""}`}>
          <Icon name="chevron" size={16} />
        </span>
      </button>
      {open && (
        <div className="relative flex flex-col gap-1">
          <span className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-white/70" style={{ left: `calc(112px + (100% - 112px) * ${Math.min(t, dur) / dur})` }} />
          {rows.map(({ pid, p, casts }) => (
            <div key={pid} className="grid grid-cols-[112px_1fr] items-center gap-0 text-[12px]">
              <span className="flex min-w-0 items-center gap-1.5 truncate pr-2" style={{ color: p.team === tid ? THEM_C : OPP_C }}>
                <AgentName name={p.agent} size={14} hideName />
                <span className="truncate">{p.name}</span>
              </span>
              <div className="relative h-5 rounded bg-slate-100/60">
                {casts.map((c, i) => {
                  const spec = abilitySpec(c[2]);
                  const life = lifetime(spec);
                  const s = Math.max(0, c[0]);
                  const e = Math.min(life.persists ? (spec?.timing.destroyedOnDeath ? deadAt.get(pid) ?? dur : dur) : s + life.seconds, dur);
                  const ic = icons.ability(c[2]);
                  return (
                    <button
                      key={i}
                      onClick={() => onSeek(s)}
                      title={`${ic?.name ?? title(c[2])} at ${clock(s)}${c[0] < 0 ? " (placed in buy phase)" : ""}, ${spec ? spec.category : "unknown ability"}${life.known ? "" : ", duration not published"}`}
                      className="absolute top-0 flex h-5 items-center rounded"
                      style={{ left: pctOf(s), width: `max(20px, calc(${pctOf(e)} - ${pctOf(s)}))`, background: (p.team === tid ? THEM_C : OPP_C) + "40" }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {ic && <img src={ic.src} alt="" width={14} height={14} className="ml-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const SRC_LABEL: Record<OpSource, string> = {
  b: "Operator bought this round",
  k: "Operator kept from last round",
  a: "Operator picked up after last round (inferred)",
  m: "Operator picked up during this round (inferred)",
};

const WIN_TEXT: Record<string, string> = {
  opponentEliminated: "by killing everyone",
  bombExploded: "when the spike exploded",
  bombDefused: "by defusing the spike",
  timeExpired: "when time ran out",
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** One plain sentence per round: who won, how, and the moments that decided it. */
function RoundStory({ rep, round, tid }: { rep: Replay; round: ReplayRound; tid: string }) {
  const nm = (pid: string) => rep.players[pid]?.name ?? pid;
  const teamName = (id: string) => rep.teams[id] ?? "?";
  const other = Object.keys(rep.teams).find((id) => id !== tid) ?? "";
  const before = rep.rounds.filter((r) => r.rn < round.rn);
  const sc = (id: string) => before.filter((r) => r.win === id).length;
  const fb = round.kills[0];
  const winner = round.win;
  const loser = winner === tid ? other : tid;
  const left = Object.values(rep.players).filter((p) => p.team === winner).length - round.kills.filter((k) => rep.players[k[2]]?.team === winner).length;
  const parts = [
    `${teamName(winner)} (${round.sides[winner] === "attacker" ? "attack" : "defense"}, ${BUY_LABEL[round.buy[winner]].toLowerCase()}) won ${WIN_TEXT[round.wt ?? ""] ?? ""} against a ${BUY_LABEL[round.buy[loser]].toLowerCase()} at ${clock(round.dur)}, with ${Math.max(0, left)} alive.`,
    fb ? `First blood ${clock(fb[0])}: ${nm(fb[1])} on ${nm(fb[2])}${fb[3] ? ` (${title(fb[3])})` : ""}.` : "",
    round.plant ? `Spike down on ${round.plant.site ?? "?"} at ${clock(round.plant.t)} by ${nm(round.plant.by)}.` : "No plant.",
  ];
  const won = winner === tid;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-canvas px-4 py-3" style={{ boxShadow: `inset 3px 0 0 ${won ? WIN : LOSS}` }}>
      <div className="flex flex-col">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Round {round.rn}</span>
        <span className="font-display text-[22px] font-bold leading-none tabular-nums text-slate-950">
          <span style={{ color: THEM_C }}>{sc(tid)}</span>
          <span className="px-1 text-slate-400">–</span>
          {sc(other)}
        </span>
      </div>
      <p className="min-w-[260px] flex-1 text-[13.5px] leading-snug text-slate-700">{parts.filter(Boolean).join(" ")}</p>
    </div>
  );
}
