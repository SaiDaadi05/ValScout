"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Round } from "@/lib/playcall/model";
import { clock, interval, median, plural } from "@/lib/playcall/math";
import { polyline } from "@/lib/playcall/heat";
import { isEnd, type End } from "../analysis/endings";
import { useFilm } from "../Film";
import { cx, useDrag, useKeys, useKept, usePlay, useSize, type Play } from "../ui/base";
import { Dot, Flow, Formation, isTheirs, MapView, RoundLayer, useLook, type Box } from "../ui/map";
import { around, Letters, next, Of, onControl, usePlayed, usePosts, useStage, useStands, useWhere, Walk, WORD } from "../kit";

type Tab = "both" | "twins" | "tell";
type Show = "heat" | "more" | "players";
const LAST = 45;
const grid = (t: number) => Math.round(t / 2.5) * 2.5;

export function TwoEndings() {
  const L = useFilm();
  const { pool, endings, scope, place, tune, side, M } = L;
  const att = side === "att";
  const tabs: { key: Tab; name: string }[] = [{ key: "both", name: "All rounds" }, { key: "twins", name: "Two rounds" }, ...(att ? [{ key: "tell" as Tab, name: "Can we tell?" }] : [])];
  const tab = tabs.find((x) => x.key === place.params.key)?.key ?? "both";
  const [from, setFrom] = useKept<string>(scope, "se.from", "all");
  const starts = att ? M.openings.map((o) => ({ key: o.key, name: o.name, tip: o.about, n: pool.filter((r) => r.opening === o.key).length })).filter((o) => o.n && o.key !== "over") : [];
  const start = starts.some((o) => o.key === from) ? from : "all";
  const rs = useMemo(() => (start === "all" ? pool : pool.filter((r) => r.opening === start)), [pool, start]);
  const asked = place.params.site && M.sites.includes(place.params.site) ? place.params.site : null;
  const [kept, setKept] = useKept<[End, End] | null>(scope, `se.ends.${side}`, null);
  const two = useMemo((): [End, End] => {
    const own = kept ?? endings.start(pool);
    return asked && !own.includes(asked) ? [asked, own[0]] : own;
  }, [kept, endings, pool, asked]);
  /** The ending of the other half, picked here, makes the two swap. */
  const pick = (i: 0 | 1, k: End) => setKept(i === 0 ? [k, k === two[1] ? two[0] : two[1]] : [k === two[0] ? two[1] : two[0], k]);
  const ref = useKeys((k) => {
    if (/^[1-3]$/.test(k) && tabs[+k - 1]) return (tune({ key: tabs[+k - 1].key }), true);
  });
  const [box, W, H] = useSize();
  const name = (k: End) => ({ no: "No plant", win: "Won", lose: "Lost" })[k] ?? k;
  const pickers = (i: 0 | 1) => (
    <Walk className="a-ends2" label={i ? "Ending on the right" : "Ending on the left"} value={two[i]} onPick={(k) => pick(i, k)} items={endings.all.map((k) => ({ key: k, name: name(k), off: !rs.some(isEnd(k)), tip: `${plural(rs.filter(isEnd(k)).length, "round")}` }))} />
  );
  const foot = (
    <div className="a-sefoot">
      {pickers(0)}
      {starts.length > 1 ? <Walk className="a-from" label="How they start" value={start} onPick={setFrom} items={[{ key: "all", name: "Any start", tip: plural(pool.length, "round") }, ...starts.map((o) => ({ key: o.key, name: o.name, tip: `${o.tip}|${plural(o.n, "round")}` }))]} /> : <span />}
      {pickers(1)}
    </div>
  );
  if (!pool.length) return <p className="a-nothing">No recorded round fits these filters. Change them at the top right.</p>;
  const p = { rs, two, name, W, H, foot };
  return (
    <div ref={ref} className="a-se">
      <div ref={box} className="a-fill">
        <Walk className="a-tabs" label="How to look at it" value={tab} onPick={(key) => tune({ key })} items={tabs} />
        {W > 10 && (tab === "tell" ? <Tell {...p} /> : tab === "twins" ? <Twins key={`${two}${start}${side}`} {...p} /> : <Together key={`${two}${start}${side}`} {...p} />)}
      </div>
    </div>
  );
}
interface Part { rs: Round[]; two: [End, End]; name: (k: End) => string; W: number; H: number; foot: ReactNode }

// ---- one map that comes apart into two

function Halves({ W, H, box, open, draw, label, interactive, heat, middle, outside, heads }: {
  W: number; H: number; box: Box; open: boolean;
  /** what is drawn on a half; null: on the whole map */
  draw: (half: 0 | 1 | null) => ReactNode;
  /** the same in words, and whether something in it takes the focus */
  label: (half: 0 | 1 | null) => string;
  interactive?: boolean;
  heat?: (half: 0 | 1 | null) => { layers: Parameters<typeof MapView>[0]["heat"]; key: string };
  /** between the two halves */
  middle: ReactNode;
  /** left and right of the whole map */
  outside: [ReactNode, ReactNode];
  heads: [ReactNode, ReactNode];
}) {
  const low = H < 660;
  const strip = low ? 66 : 84;
  const top = low ? 98 : 134;
  const h = H - top - strip - (low ? 160 : 184);
  const w = Math.min(W * 0.385, (h * box[2]) / box[3]);
  const pad = 44;
  const mid = (W - w) / 2;
  const half = (i: 0 | 1) => {
    const own = open ? i : null;
    const q = heat?.(own);
    return (
      <div className={cx("a-half", i === 1 && !open && "a-gone")} style={{ width: w, height: h, top: strip, transform: `translateX(${open ? (i ? W - pad - w : pad) : mid}px)` }} aria-hidden={i === 1 && !open}>
        <MapView w={w} h={h} label={label(own)} interactive={interactive} box={box} letters={0} heat={q?.layers}>{(i === 0 || open) && draw(own)}</MapView>
      </div>
    );
  };
  return (
    <div className={cx("a-halves", open && "a-open")} style={{ top, height: h + strip }}>
      {half(0)}
      {half(1)}
      <div className="a-end1">{heads[0]}{!open && outside[0]}</div>
      <div className="a-end1 a-end2">{heads[1]}{!open && outside[1]}</div>
      {open && <div className="a-middle" style={{ left: pad + w + 14, right: pad + w + 14 }}>{middle}</div>}
    </div>
  );
}

/** One line that forks: the further apart the two branches, the more of the five stand somewhere else. */
function Fork({ W, points, grow = 10, at, max, play, plants, names, label }: {
  W: number; points: { t: number; gap: number }[]; grow?: number; at: number | null; max: number; play: Play; plants?: [number | null, number | null]; names: [string, string]; label: string;
}) {
  const look = useLook();
  const w = W - 88 - 66;
  const h = 74;
  const X = (t: number) => (w * Math.min(t, max)) / max;
  const Y = (g: number, s: 1 | -1) => h / 2 - s * (1.5 + Math.min(g * grow, 34));
  const end = points[points.length - 1];
  const line = (s: 1 | -1) => polyline([...points.map((p): [number, number] => [X(p.t), Y(p.gap, s)]), ...(end && end.t < max ? [[w, Y(end.gap, s)] as [number, number]] : [])]);
  const drag = useDrag((x) => (play.stop(), play.set(x * max)));
  const ticks = Array.from({ length: Math.floor(Math.min(max, 99) / 10) + 1 }, (_, i) => i * 10);
  return (
    <div className="a-fork">
      <button className="a-play" aria-label={play.on ? "Pause" : "Play"} data-tip={`${play.on ? "Pause" : "Play"}|Space bar`} onClick={play.toggle}>
        <svg viewBox="0 0 20 20">{play.on ? <path d="M4 2h4v16H4zM12 2h4v16h-4z" /> : <path d="M4 2l13 8-13 8z" />}</svg>
      </button>
      <div className="a-forkin" style={{ width: w }}>
        <div {...drag} style={{ width: w, height: h }} data-tip={label}>
          <svg width={w} height={h}>
            {at !== null && <path d={`M${X(at)} 0V${h}`} stroke={look.ink} strokeWidth="1.5" strokeDasharray="3 4" />}
            {points.length > 0 && <path d={line(1)} fill="none" stroke={look.them} strokeWidth="3.5" strokeLinejoin="round" />}
            {points.length > 0 && <path d={line(-1)} fill="none" stroke={look.ink} strokeWidth="3.5" strokeLinejoin="round" />}
            {plants?.map((t, i) => t !== null && <circle key={i} cx={X(t)} cy={Y(points.findLast((p) => p.t <= t)?.gap ?? 0, i ? -1 : 1)} r="6" fill={i ? look.ink : look.them} stroke={look.token} strokeWidth="2.5" />)}
          </svg>
          <i style={{ left: X(play.t) }} />
        </div>
        {ticks.map((t) => <span key={t} style={{ left: X(t) }}>{clock(t)}</span>)}
        <b style={{ top: Y(Math.max(end?.gap ?? 0, 1), 1) - 13 }}>{names[0]}</b>
        <b className="a-second" style={{ top: Y(Math.max(end?.gap ?? 0, 1), -1) - 13 }}>{names[1]}</b>
      </div>
    </div>
  );
}
const stepKeys = (play: Play, max: number) => (k: string, e: KeyboardEvent) => {
  if (k === " " && !onControl(e)) return (play.toggle(), true);
  if (k === "ArrowRight") return (play.stop(), play.set(Math.min(max, grid(play.t) + 2.5)), true);
  if (k === "ArrowLeft") return (play.stop(), play.set(Math.max(0, grid(play.t) - 2.5)), true);
};

// ---- every round with these endings

const KNOW = ["only the recording shows it", "one look shows it", "a defender can see it"];
function Together({ rs, two, name, W, H, foot }: Part) {
  const { M, Q, T, scope, side, endings, frames, H: Heat, go, mapName } = useFilm();
  const { show } = useStage();
  const look = useLook();
  const att = side === "att";
  const G = useMemo(() => two.map((k) => rs.filter(isEnd(k))) as [Round[], Round[]], [rs, two]);
  const small = Math.min(G[0].length, G[1].length) < 4;
  const part = useMemo(() => endings.part(G[0], G[1]), [endings, G]);
  /** From when at least this many of the five stand elsewhere, more than two halves drawn at random would, and still do 2.5 s later. */
  const split = useMemo(() => {
    const P = part.points;
    const from = (least: number) => P.findIndex((p, i) => p.a && p.gap >= least && p.gap > p.luck && (P[i + 1] ? P[i + 1].gap > P[i + 1].luck : false));
    const i = from(2) >= 0 ? from(2) : from(1);
    return i < 0 ? null : { t: P[i].t, n: Math.round(P[i].gap) };
  }, [part]);
  const max = LAST;
  const id = `se.t.${two}.${side}`;
  const [kept, keep] = useKept<number>(scope, id, split ? Math.min(max, Math.max(20, split.t + 10)) : 20);
  const play = usePlay(max, kept, 5);
  const t = grid(play.t);
  useEffect(() => keep(t), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useKept<Show>(scope, "se.show", "heat");
  // someone can take the map apart by hand where the rounds never part, and put it back together
  const [hand, setHand] = useState<boolean | null>(null);
  const auto = split !== null && t >= split.t;
  const [was, setWas] = useState(auto);
  if (was !== auto) {
    setWas(auto);
    setHand(null);
  }
  const open = hand ?? auto;
  const ref = useKeys(stepKeys(play, max));
  const live = useMemo(() => G.map((g) => g.filter((r) => M.live(r, t))) as [Round[], Round[]], [G, M, t]);
  const heat = useMemo(() => {
    const pts = live.map((g) => Heat.points(g, t));
    const d = pts.map((p) => Heat.density(p, 2.4));
    const color = [look.them, look.ink];
    const fewDots = pts.some((p) => p.length < 20);
    const one = (i: 0 | 1) => (mode === "more" ? { a: d[i].map((x, q) => Math.max(0, x - d[1 - i][q])), color: color[i], opacity: i ? 0.85 : 1 } : { a: d[i], color: color[i], opacity: i ? 0.8 : 1 });
    return (half: 0 | 1 | null) => ({ key: `${half}`, layers: mode === "players" || fewDots ? null : half === null ? [one(0), { ...one(1), opacity: 0.55 }] : one(half) });
  }, [live, Heat, t, mode, look]);
  const layers = useMemo(() => [heat(null).layers, heat(0).layers, heat(1).layers], [heat]);
  const dots = live.some((g) => Heat.points(g, t).length < 20);
  const five = useMemo(() => () => [0, 1, 2, 3, 4], []);
  const both = useMemo(() => [...live[0], ...live[1]], [live]);
  const where = useWhere();
  const posts = usePosts();
  /** the whole map, the left half, the right half */
  const labels = useMemo(() => {
    const own = live.map((g, i) => `${name(two[i])}, ${plural(g.length, "round")}: ${where(Heat.points(g, t))}.`);
    return ([null, 0, 1] as const).map((half) => {
      if (mode === "players") return `Who stands where at ${clock(t)}${half === null ? "" : `, ${name(two[half])}`}: ${posts(half === null ? both : live[half], t)}.`;
      // the difference is drawn from both groups, so each half needs both counts
      if (mode === "more" && !dots) return `${half === null ? "Only the difference" : `Where they stand more often, ${name(two[half])}`} at ${clock(t)}. Recorded positions. ${own.join(" ")}`;
      return `Where they stand at ${clock(t)}. Recorded positions. ${half === null ? own.join(" ") : own[half]}`;
    });
  }, [live, both, two, name, t, mode, dots, Heat, where, posts]);
  const draw = (half: 0 | 1 | null) => {
    const L = half === null ? both : live[half];
    const color = half === 1 ? look.ink : look.them;
    return (
      <>
        <Letters avoid={[]} />
        {mode === "players" ? <Formation rs={L} t={t} color={color} r={22} counts={false} />
          : dots ? ([0, 1] as const).filter((i) => half === null || half === i).flatMap((i) => Heat.points(live[i], t).map((p, k) => <Dot key={`${i}${k}`} p={p} q={p.q} r={9} color={i ? look.ink : look.them} tip={M.roundName(p.r)} />))
          : mode === "heat" && t >= 5 && <Flow rs={L} from={Math.max(0, t - 10)} to={t} who={five} color={half === 1 ? "#0B0B0C" : look.ink} cap={half === null ? 2 : 3} min={0.35} width={0.72} />}
      </>
    );
  };
  const { best, same } = useMemo(() => (att && !small ? Q.giveaways(rs, isEnd(two[0]), isEnd(two[1]), Math.max(20, Math.min(40, t || 20)), 3) : { best: [], same: [] }), [Q, rs, two, att, small, t]);
  const see = (i: 0 | 1, L = G[i], title = `${name(two[i])}`) => show({ title: two[i] === "win" ? "Rounds they won" : two[i] === "lose" ? "Rounds they lost" : two[i] === "no" ? "Rounds without a plant" : `Rounds with a plant at ${title}`, rs: L, t });
  const site = (k: End) => M.sites.includes(k);
  const [a, b] = two.map(name);
  const pair = two.every(site) ? `${a} or ${b}` : two.map((k) => (site(k) ? `a plant at ${k}` : ({ no: "no plant", win: "a win", lose: "a loss" })[k])).join(" or ");
  const now = part.points.find((p) => p.t === t);
  const h1 = small ? "Too few rounds to compare." : !split ? "They stand the same either way." : split.t === 0 ? "Not even the start is the same." : `Much the same until ${clock(split.t)}.`;
  const say = small ? `${T} ${G.map((g, i) => `${g.length} ${two[i] === "no" ? "without a plant" : site(two[i]) ? `with a plant at ${two[i]}` : two[i] === "win" ? "won" : "lost"}`).join(", ")}. The dots are the players of each recorded round.`
    : !split ? `Up to 0:55 nobody of the five clearly stands somewhere else, whether it ends with ${pair}.${att ? "" : " Which site is hit is the attackers' choice."}`
    : <>From {split.t === 0 ? "the first second" : "there"} {split.n === 1 ? "one of the five stands" : `${WORD[split.n].toLowerCase()} of the five stand`} somewhere else on average.{part.at !== null && part.at < split.t ? ` A small difference shows from ${clock(part.at)}.` : ""} What makes them choose is not in the records.</>;
  const head = (i: 0 | 1) => {
    const g = G[i];
    const k = two[i];
    const down = median(g.map((r) => r.pt));
    const won = g.filter((r) => r.w).length;
    return (
      <button className="a-endname" onClick={() => see(i)} data-tip="Show the rounds">
        <h2 className={name(k).length > 2 ? "a-long" : undefined}>{name(k)}</h2>
        <p><b>{g.length}</b> {g.length === 1 ? "round" : "rounds"}{k !== "win" && k !== "lose" && <>, won {won}</>}{down !== null && <><br />spike usually down at {clock(down)}</>}</p>
      </button>
    );
  };
  return (
    <div ref={ref}>
      <header className="a-fhead a-sehead">
        <h1>{h1}</h1><p>{say}</p>
      </header>
      <Halves
        W={W} H={H} box={att ? frames.close : frames.back} open={open} draw={draw} label={(q) => labels[q === null ? 0 : q + 1]} interactive={mode === "players"} heat={(q) => ({ key: "", layers: layers[q === null ? 0 : q + 1] })} heads={[head(0), head(1)]}
        middle={
          <>
            <time>{clock(t)}</time>
            {now?.a && <p className="a-soft">{now.gap.toFixed(1)} of 5 stand elsewhere</p>}
            {best.length > 0 && (
              <ul className="a-gives">
                {best.map((x) => (
                  <li key={x.label}>
                    <button onClick={() => (t === x.t ? show({ title: `${x.label}, ${clock(x.t)}`, line: `${x.a[0]} of ${x.a[1]} and ${x.b[0]} of ${x.b[1]} rounds`, rs: both.filter((r) => x.f(r)), t: x.t }) : (play.stop(), play.set(x.t)))} data-tip={`${t === x.t ? "Show the rounds" : `Go to ${clock(x.t)}`}|${KNOW[x.know]}`}><b>{x.label}</b><em>{clock(x.t)}{x.know === 0 ? "" : `, ${KNOW[x.know]}`}</em></button>
                    <span>{([x.a, x.b] as const).map((v, i) => <button key={i} data-tip="Show the rounds" onClick={() => show({ title: `${x.label}, ${clock(x.t)}`, line: `${v[0]} of ${v[1]} rounds: ${two[i] === "no" ? "no plant" : site(two[i]) ? `plant at ${two[i]}` : name(two[i]).toLowerCase()}`, rs: G[i].filter((r) => M.live(r, x.t) && x.f(r)), t: x.t })} disabled={!v[0]}><b>{v[0]}</b> of {v[1]}</button>)}</span>
                  </li>
                ))}
              </ul>
            )}
            {!best.length && att && !small && <p className="a-soft">No single place or player tells the two apart yet.</p>}
          </>
        }
        outside={[
          same.length > 0 ? (
            <div className="a-same">
              <h3>The same in both</h3>
              {same.slice(0, 3).map((x) => <button key={x.label} onClick={() => (play.stop(), play.set(x.t))} data-tip={`Go to ${clock(x.t)}`}><b>{x.label}, {clock(x.t)}</b><em>{x.a[0]} of {x.a[1]} and {x.b[0]} of {x.b[1]}</em></button>)}
            </div>
          ) : null,
          best.length > 0 ? (
            <div className="a-same">
              <h3>What will tell</h3>
              {best.slice(0, 2).map((x) => <button key={x.label} onClick={() => (play.stop(), play.set(Math.max(x.t, split?.t ?? x.t)))} data-tip={`Go to ${clock(x.t)}`}><b>{x.label}, {clock(x.t)}</b><em>{x.a[0]} of {x.a[1]} and {x.b[0]} of {x.b[1]}</em></button>)}
            </div>
          ) : null,
        ]}
      />
      <footer className="a-seground">
        <Fork W={W} grow={17} points={small ? [] : part.points.filter((p) => p.t <= max).map((p) => ({ t: p.t, gap: Math.max(0, p.gap - p.luck) }))} at={split?.t ?? null} max={max} play={play} names={[a, b]} label="The wider, the more of the five stand somewhere else|One line means no more than chance gives. Drag to move the clock" />
        <Walk label="Show" className="a-show2" value={mode} onPick={setMode} items={[{ key: "heat", name: "Where they stand" }, { key: "more", name: "Only the difference" }, { key: "players", name: "Who stands where" }]} />
        <button className="a-link a-apart" onClick={() => setHand(!open)}>{open ? "Put them together" : "Take them apart"}</button>
        {att && best.length > 0 && <button className="a-link a-tocalls" onClick={() => go("CT", { site: site(two[0]) ? two[0] : undefined })}>Our answers on {mapName}</button>}
        {foot}
      </footer>
    </div>
  );
}

// ---- two recorded rounds that look alike until they part

function Twins({ rs, two, name, W, H, foot }: Part) {
  const { M, endings, scope, side, go, T, place, tune } = useFilm();
  const stands = useStands();
  const look = useLook();
  const { list, close } = useMemo(() => {
    // once a spike is down in one of them, the two are no longer alike
    const twins = endings.twins(rs, isEnd(two[0]), isEnd(two[1]), 40).filter((q) => q.at <= Math.min(q.a.pt ?? 99, q.b.pt ?? 99)).slice(0, 8);
    if (twins.length) return { list: twins, close: true };
    // nobody stays together for 10 s: the pairs that do so the longest
    const all = rs.filter(isEnd(two[0])).flatMap((a) => rs.filter(isEnd(two[1])).filter((b) => b !== a).map((b) => ({ a, b, at: endings.split(a, b) })));
    return { list: all.filter((q): q is typeof q & { at: number } => q.at !== null).sort((p, q) => q.at - p.at).slice(0, 3), close: false };
  }, [endings, rs, two]);
  const [kept, setAt] = useKept<number>(scope, `se.twin.${two}.${side}`, 0);
  const i = Math.min(kept, Math.max(0, list.length - 1));
  const x = list[i];
  const box = usePlayed([x?.a, x?.b]);
  const max = x ? Math.max(x.a.dur, x.b.dur) : 45;
  const play = usePlay(max, x ? Math.min(max, x.at + 4) : 0, 4);
  const [seen, setSeen] = useState(i);
  if (seen !== i) {
    setSeen(i);
    play.set(x ? Math.min(max, x.at + 4) : 0);
  }
  const steps = stepKeys(play, max);
  const ref = useKeys((k, e) => {
    if (list.length > 1 && (k === "ArrowDown" || k === "ArrowUp")) return (setAt((i + (k === "ArrowDown" ? 1 : list.length - 1)) % list.length), true);
    return steps(k, e);
  });
  const points = useMemo(() => {
    if (!x) return [];
    const [p, q] = [endings.track(x.a), endings.track(x.b)];
    return Array.from({ length: Math.min(p.length, q.length) }, (_, k) => ({ t: k * 2.5, gap: endings.apart(p[k], q[k]) }));
  }, [endings, x]);
  if (!x)
    return (
      <div ref={ref}>
        <header className="a-fhead a-sehead"><h1>No two rounds to compare.</h1><p>One of the two endings has no recorded round here. Pick another ending or another start.</p></header>
        <footer className="a-seground">{foot}</footer>
      </div>
    );
  const t = play.t;
  const open = t >= x.at;
  const R = [x.a, x.b] as const;
  const color = [look.them, look.ink];
  const draw = (half: 0 | 1 | null) => (
    <>
      <Letters avoid={R.flatMap((r, k) => (half === null || half === k ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((j) => { const q = M.at(r, j, Math.min(t, r.dur)); return q && (half !== null || isTheirs(r, j)) ? [around(q.u * 1000, q.v * 1000, 24, half === null ? 0 : 40)] : []; }) : []))} />
      {half === null
        ? R.map((r, k) => <RoundLayer key={r.id} r={r} t={Math.min(t, r.dur)} names="none" size={17} trails={10} util={0} only={(j) => isTheirs(r, j)} colorOf={() => color[k]} deaths={false} />)
        : <RoundLayer r={R[half]} t={Math.min(t, R[half].dur)} names="theirs" size={17} trails={8} util={7} colorOf={(j) => (isTheirs(R[half], j) ? color[half] : look.us)} />}
    </>
  );
  const label = (half: 0 | 1 | null) =>
    `At ${clock(t)}. ${R.flatMap((r, k) => (half === null || half === k ? [`${name(two[k])}, ${M.roundName(r)}. ${stands(r, Math.min(t, r.dur), half === null ? (j) => isTheirs(r, j) : undefined)}`] : [])).join(" ")}`;
  const end = (r: Round) => `${r.pt !== null ? `Spike down at ${clock(r.pt)}` : "No plant"}, ${r.w ? "won" : "lost"}`;
  const head = (k: 0 | 1) => (
    <button className="a-endname" onClick={() => go("MV", { round: R[k].id, t: Math.min(t, R[k].dur - 0.5).toFixed(1), vs: R[1 - k].id })} data-tip="Watch both rounds">
      <h2 className={name(two[k]).length > 2 ? "a-long" : undefined}>{name(two[k])}</h2>
      <p><b className="a-textb">{M.roundName(R[k])}</b><br />{end(R[k])}{t > R[k].dur ? ". Over" : ""}</p>
    </button>
  );
  const count = R.map((r) => endings.shape(r, Math.min(t, r.dur)));
  return (
    <div ref={ref}>
      <header className="a-fhead a-sehead"><h1>{close ? <>Alike until {clock(x.at)}.</> : "No two start alike."}</h1><p>{close ? `Two rounds of ${T} that begin alike.` : "These two stay together the longest."} Then two or more of the five go somewhere else. Why is not in the records.</p>
      </header>
      <Halves
        W={W} H={H} box={box} open={open} draw={draw} label={label} heads={[head(0), head(1)]} outside={[null, null]}
        middle={
          <>
            <time>{clock(t)}</time>
            <table className="a-counts2">
              <thead><tr><td className="a-coral">{name(two[0])}</td><td>Players</td><td>{name(two[1])}</td></tr></thead>
              <tbody>{endings.zones.map((z, k) => (count[0][k] || count[1][k] ? <tr key={z} className={count[0][k] !== count[1][k] ? "a-differ" : undefined}><td>{count[0][k]}</td><td>{z === "Mid" ? "in Mid" : `around ${z}`}</td><td>{count[1][k]}</td></tr> : null))}</tbody>
            </table>
          </>
        }
      />
      <footer className="a-seground">
        <Fork W={W} points={points} at={x.at} max={max} play={play} plants={[x.a.pt, x.b.pt]} names={[name(two[0]), name(two[1])]} label="How many of the five stand somewhere else|Drag to move the clock. The dots are the plants" />
        <div className="a-apart a-pairs2">
          <button aria-label="Pair before" onClick={() => setAt((i + list.length - 1) % list.length)} disabled={list.length < 2}><svg viewBox="0 0 10 10"><path d="M7 1L3 5l4 4" /></svg></button>
          Pair {i + 1} of {list.length}
          <button aria-label="Next pair" onClick={() => setAt((i + 1) % list.length)} disabled={list.length < 2}><svg viewBox="0 0 10 10"><path d="M3 1l4 4-4 4" /></svg></button>
        </div>
        {place.params.key === "twins" && <button className="a-link a-tocalls" onClick={() => tune({ key: "both" })}>All rounds with these endings</button>}
        {foot}
      </footer>
    </div>
  );
}

// ---- how early the two endings can be told apart

type Line = "see" | "look" | "tape";
function Tell({ rs, two, name, W, H, foot }: Part) {
  const { Q, R, M, go, scope } = useFilm();
  const { show } = useStage();
  const look = useLook();
  const G = two.map((k) => rs.filter(isEnd(k)));
  const few = Math.min(G[0].length, G[1].length) < 6;
  const lines = useMemo(() => {
    const of = (kind: Line) => (few ? [] : Q.recognise(rs, isEnd(two[0]), isEnd(two[1]), kind, R.look ? { c: R.look.callout, t: R.look.t } : undefined));
    return { see: of("see"), look: R.look ? of("look").filter((p) => p.t >= R.look!.t) : [], tape: of("tape") };
  }, [Q, R, rs, two, few]);
  const own = (["see", "look", "tape"] as Line[]).filter((k) => lines[k].length);
  const [kept, setOn] = useKept<Line>(scope, "se.line", "see");
  const on = own.includes(kept) ? kept : own[0];
  const [t, setT] = useKept<number>(scope, "se.tell", 20);
  const drag = useDrag((x) => setT(grid(Math.max(0, Math.min(LAST, x * LAST)))));
  const ref = useKeys((k) => {
    if (k === "ArrowRight" || k === "ArrowLeft") return (setT(Math.max(0, Math.min(LAST, t + (k === "ArrowRight" ? 2.5 : -2.5)))), true);
    if (on && (k === "ArrowDown" || k === "ArrowUp")) return (setOn(next(own, on, k === "ArrowDown" ? 1 : -1)), true);
  });
  const beats = Object.fromEntries(own.map((k) => [k, Q.beats(lines[k])])) as Partial<Record<Line, { t: number } | undefined>>;
  const NAMES: Record<Line, string> = { see: "What defenders see", look: `One look at ${R.look?.callout ?? ""}`, tape: "The recording" };
  const best = useMemo(() => (few ? undefined : Q.giveaways(rs, isEnd(two[0]), isEnd(two[1]), 40, 8).best.find((x) => x.know > 0)), [Q, rs, two, few]);
  if (!on)
    return (
      <div ref={ref}>
        <header className="a-fhead a-sehead"><h1>{G[0].length} and {G[1].length} rounds.</h1><p>With six on each side it can be tested how early they are told apart. Until then, look at them yourself.</p></header>
        <div className="a-fewends">{G.map((g, i) => g.length > 0 && <button key={i} className="a-num" onClick={() => show({ title: `${name(two[i])}: ${plural(g.length, "round")}`, rs: g })} data-tip="Show the rounds"><Of k={g.length} /><small>{name(two[i])}</small></button>)}</div>
        <footer className="a-seground">{foot}</footer>
      </div>
    );
  const at = lines[on].find((p) => p.t === t) ?? lines[on].reduce((q, p) => (Math.abs(p.t - t) < Math.abs(q.t - t) ? p : q));
  const low = H < 660;
  const [w, h] = [W - 88 - 250, H - (low ? 296 : 372)];
  const share = (p: { ok: number; n: number }) => p.ok / p.n;
  const floor = Math.min(0.35, ...own.flatMap((k) => lines[k].map((p) => Math.min(p.ok, p.guess) / p.n - 0.04)));
  const X = (s: number) => (w * s) / LAST;
  const Y = (v: number) => 10 + (h - 20) * (1 - (v - floor) / (1 - floor));
  const tint: Record<Line, string> = { see: look.us, look: look.ink, tape: look.them };
  const marks = own.map((k) => ({ k, y: Y(share(lines[k][lines[k].length - 1])) })).sort((p, q) => p.y - q.y);
  for (let i = 1; i < marks.length; i++) marks[i].y = Math.max(marks[i].y, marks[i - 1].y + 50);
  const over = marks.length ? Math.max(0, marks[marks.length - 1].y + 20 - h) : 0;
  marks.forEach((m) => (m.y -= over));
  return (
    <div ref={ref}>
      <header className="a-fhead a-sehead"><h1>{beats.see ? `Defenders can tell from ${clock(beats.see.t)}.` : beats.look ? `One look at ${R.look!.callout} can tell.` : beats.tape ? "Defenders cannot tell." : "Nobody can tell them apart early."}</h1><p>How often the ending of {G[0].length + G[1].length} rounds is named right, when each is judged only by what the other matches taught.</p>
        <div className="a-num"><Of k={at.ok} n={at.n} /><small>named right at {clock(at.t)}, a guess gets {at.guess}</small></div>
      </header>
      <div className="a-tell" style={{ top: low ? 142 : 178, height: h }}>
        <div {...drag} style={{ width: w, height: h }} data-tip="Drag to move the clock">
          <svg width={w} height={h}>
            {[0.5, 1].map((v) => <path key={v} d={`M0 ${Y(v)}H${w}`} stroke="#2d2c2b" />)}
            <path d={polyline(lines.tape.length ? lines.tape.map((p) => [X(p.t), Y(p.guess / p.n)]) : [])} fill="none" stroke="#8b8881" strokeWidth="2" strokeDasharray="4 5" />
            {[...own].sort((a) => (a === on ? 1 : -1)).map((k) => <path key={k} d={polyline(lines[k].map((p) => [X(p.t), Y(share(p))]))} fill="none" stroke={tint[k]} strokeWidth={k === on ? 5 : 2} opacity={k === on ? 1 : 0.5} strokeLinejoin="round" />)}
            <path d={`M${X(at.t)} 0V${h}`} stroke={look.ink} strokeWidth="1.5" />
            <circle cx={X(at.t)} cy={Y(share(at))} r="9" fill={tint[on]} stroke={look.token} strokeWidth="3" />
          </svg>
        </div>
        <span className="a-guess" style={{ top: Y(lines.tape[0] ? lines.tape[0].guess / lines.tape[0].n : 0.5) + 5 }}>a guess</span>
        <span className="a-guess a-all" style={{ top: Y(1) + 4 }}>always right</span>
        {[0, 10, 20, 30, 40].map((s) => <span key={s} className="a-tick" style={{ left: X(s), top: h + 4 }}>{clock(s)}</span>)}
        {marks.map(({ k, y }) => (
          <button key={k} className="a-linename" aria-pressed={k === on} onClick={() => setOn(k)} style={{ left: w + 22, top: y - 16, color: tint[k] }} data-tip={(() => { const [lo, hi] = interval(at.ok, at.n); return k === on ? `Right in ${at.ok} of ${at.n}|Likely between ${Math.round(lo * 100)}% and ${Math.round(hi * 100)}%` : "Show this one large"; })()}>
            <b>{NAMES[k]}</b><em>{beats[k] ? `better than a guess from ${clock(beats[k]!.t)}` : "no better than a guess"}</em>
          </button>
        ))}
      </div>
      <footer className="a-seground">
        {best && (
          <p className="a-lookfor">
            <b>Worth a look: {best.label[0].toLowerCase() + best.label.slice(1)} at {clock(best.t)}.</b> {best.a[0]} of {best.a[1]} rounds before {name(two[0])}, {best.b[0]} of {best.b[1]} before {name(two[1])}. {best.know === 1 ? "It takes one look there." : "A defender can have it in view."}
            <button className="a-link" onClick={() => show({ title: `${best.label}, ${clock(best.t)}`, rs: rs.filter((r) => (isEnd(two[0])(r) || isEnd(two[1])(r)) && M.live(r, best.t) && best.f(r)), t: best.t })}>See the rounds</button>
            {R.byId.has("look") && <button className="a-link" onClick={() => go("CS", { read: "look" })}>The call for it</button>}
          </p>
        )}
        {foot}
      </footer>
    </div>
  );
}

