"use client";

import { useMemo, useState } from "react";
import { scaleBand, scaleLinear } from "d3";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { clock, day, gap, pct, plural } from "@/lib/playcall/math";
import { FEW, leaders, say, useCompared, useOverview, useSigns, type Group, type OverviewFacts, type PlayerFacts } from "../facts";
import { Agent, FinishBar, Fit, Seg, ShareBar, cx, useFocus, useLab, useRem } from "../kit";
import { Flow, type FlowPick } from "./flow";
import { Briefing, LinkTo, NoRounds, Slide, useShow, type Chapter } from "./frame";
import { RoundStrip, StandMap, asButton } from "./layers";

const endsAt = (z: string) => (r: { site: string | null }) => (z === "no" ? !r.site : r.site === z);
const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1);

/** every set-up they use too rarely to name */
const REST = "Other set-ups";
const named = (s: { key: string }) => s.key !== "over" && s.key !== REST;

export function Overview() {
  const f = useOverview();
  const [finish, start, player] = [useFocus("finish"), useFocus("start"), useFocus("player")];
  if (!f.pool.length) return <NoRounds name="Finish" question="Where do they finish?" />;
  const best = f.finishes.find((x) => x.z === f.top)!;
  const main = f.starts.find(named) ?? f.starts[0];
  const all = changesOf(f);
  // a page about nothing is not worth a chapter. Results says it in one line
  const change = all?.top ? all : null;
  const tops = leaders(f.mix.by);
  const first = [...f.players].sort((a, b) => b.fights[0] / Math.max(1, b.fights[1]) - a.fights[0] / Math.max(1, a.fights[1]))[0];
  const chapters: Chapter[] = [
    {
      key: "finish",
      name: f.att ? "Finish" : "Attacked",
      short: tops.length > 1 ? tops.join(" or ") : `${f.top}, ${say([best.rs.length, f.pool.length])}`,
      view: <Finishes f={f} focus={finish} />,
    },
    { key: "start", name: f.att ? "Start" : "Set-up", short: `${main.name}, ${main.rs.length}`, view: <Starts f={f} /> },
    { key: "five", name: "Players", short: `${first.name} fights first`, view: <Players f={f} focus={player} /> },
  ];
  if (change) chapters.push({ key: "change", name: "Changes", short: change.short, view: <Changes f={f} c={change} /> });
  chapters.push({ key: "strength", name: "Results", short: `Won ${say(f.mapsWon)}`, view: <Strength f={f} still={!!all && !all.top} /> });
  return <Briefing chapters={chapters} start={start ? "start" : player ? "five" : null} />;
}

// ---------------------------------------------------------------- 1. where rounds finish
function Finishes({ f, focus }: { f: OverviewFacts; focus: string | null }) {
  const { M } = usePlaycall();
  const { go } = useLab();
  const [pick, setPick] = useState<FlowPick | null>(focus ? { s: null, z: focus } : null);
  // in the order of the map, so ribbons cross as little as they can
  const starts = useMemo(() => {
    const order = [...M.zones, "spread", "over"];
    return [...f.starts].sort((a, b) => (f.att ? order.indexOf(a.key) - order.indexOf(b.key) : Number(a.key === REST) - Number(b.key === REST)));
  }, [f, M]);
  const at = pick ?? { s: null, z: f.top };
  const s = f.starts.find((x) => x.key === at.s);
  const z = f.finishes.find((x) => x.z === at.z);
  const rs = f.pool.filter((r) => (!s || f.startKey(r) === s.key) && (!z || endsAt(z.z)(r)));
  const line =
    s && z ? `${s.name}, then ${lowerFirst(z.name)}: ${rs.length} of ${plural(s.rs.length, "round")}.` : `${(s ?? z)!.name}: ${plural(rs.length, "round")}.`;
  const g: Group = { title: line.slice(0, -1), means: `${f.T} win the round`, rs, hit: (r) => !!r.w, at: (r) => (f.att ? 20 : (r.pt ?? 20)) };
  const best = f.finishes.find((x) => x.z === f.top)!;
  const won = rs.filter((r) => r.w).length;
  const ask = f.att ? "Where do they finish?" : "Where do teams attack them?";
  if (f.pool.length < FEW) {
    const few: Group = { title: "These rounds", means: `${f.T} win the round`, rs: f.pool, hit: (r) => !!r.w, at: (r) => (r.pt ?? 40) - 1 };
    return (
      <Slide
        rounds={few}
        question={ask}
        answer={`Only ${plural(f.pool.length, "round")}: ${f.finishes
          .filter((x) => x.rs.length)
          .map((x) => `${lowerFirst(x.name)} ${x.rs.length}`)
          .join(", ")}.`}
        note="Everyone just before the plant."
      >
        <RoundStrip g={few} />
      </Slide>
    );
  }
  const tops = leaders(f.mix.by);
  const count = (key: string) => f.finishes.find((x) => x.z === key)!.rs.length;
  const flip = f.findings.find((x) => x.id === "finish")?.flip;
  return (
    <Slide
      question={ask}
      answer={
        pick
          ? line
          : tops.length > 1
            ? `At ${tops.join(" or ")}, in ${tops.map(count).join(" and ")} of ${f.pool.length} rounds.`
            : `At ${f.top}, in ${say([best.rs.length, f.pool.length])} rounds.`
      }
      note={`${f.T} win ${won} of ${pick ? "them" : `the ${rs.length} at ${f.top}`}.${flip ? ` ${flip}.` : ""}`}
      link={
        f.att
          ? s && M.zones.includes(s.key) && <LinkTo onClick={() => go("signs", `sign:near${s.key}`)}>How to notice this start</LinkTo>
          : f.pool.some((r) => r.site) && <LinkTo onClick={() => go("midround", "turn:plant")}>Do they take it back?</LinkTo>
      }
      rounds={g}
    >
      <div className="b-flow-heads">
        <h2>{f.att ? "Where three or more stand at 1:20" : "Where they stand at 1:30"}</h2>
        <h2>Where the round finishes</h2>
      </div>
      <Fit>{(w, h) => <Flow starts={starts} finishes={f.finishes} top={f.top} w={w} h={h} pick={pick} onPick={setPick} />}</Fit>
    </Slide>
  );
}

// ---------------------------------------------------------------- 2. how rounds start
function Starts({ f }: { f: OverviewFacts }) {
  const show = useShow();
  const { frames } = usePlaycall();
  const list = f.starts.filter(named).slice(0, 3);
  const top = list[0];
  const flip = f.findings.find((x) => x.id === "start")?.flip;
  if (!top || f.pool.length < FEW) {
    const g: Group = { title: "These rounds", means: `${f.T} win the round`, rs: f.pool, hit: (r) => !!r.w, at: () => (f.att ? 20 : 10) };
    return (
      <Slide
        rounds={g}
        question={f.att ? "How do they start?" : "How do they set up?"}
        answer={`Only ${plural(f.pool.length, "round")} here, so look at each one.`}
        note={f.att ? "Everyone at 1:20." : "Everyone at 1:30."}
      >
        <RoundStrip g={g} />
      </Slide>
    );
  }
  const at = f.att ? 20 : 10;
  const group = (s: (typeof list)[number]): Group => ({
    title: `${s.name}, ${plural(s.rs.length, "round")}`,
    means: `${f.T} win the round`,
    rs: s.rs,
    hit: (r) => !!r.w,
    at: () => at,
  });
  return (
    <Slide
      question={f.att ? "How do they start?" : "How do they set up?"}
      answer={
        f.att ? `${top.name} most, ${say([top.rs.length, f.pool.length])} rounds.` : `Most often ${top.name}: ${say([top.rs.length, f.pool.length])} rounds.`
      }
      note={`${f.att ? "Pink: where they stand at 1:20. Lines: where most go next. Bars: where the round finishes." : "Pink: where they stand at 1:30. Bars: where the attackers plant."}${flip ? ` ${flip}.` : ""}`}
    >
      <div className="b-columns three">
        {list.map((s) => (
          <div key={s.key}>
            <h2>
              {s.name} <span>{plural(s.rs.length, "round")}</span>
            </h2>
            <button className="b-as-map" onClick={() => show(group(s))} aria-label={`Show the rounds: ${s.name}`} data-tip="Show these rounds">
              <Fit>{(w, h) => <StandMap rs={s.rs} at={at} span={f.att ? 20 : 0} cap={2} w={w} h={h} box={frames.full} />}</Fit>
            </button>
            <FinishBar
              mix={s.mix}
              read={f.att ? top3(s) : ""}
              onPick={(z) => show({ ...group(s), title: `${s.name}, ${z === "no" ? "no plant" : `plant ${z}`}`, rs: s.rs.filter(endsAt(z)) })}
            />
          </div>
        ))}
      </div>
    </Slide>
  );
}
/** The site a start clearly leads to, or none when two are close. */
function top3(s: OverviewFacts["starts"][number]) {
  const [a, b] = Object.entries(s.mix.by).sort((x, y) => y[1] - x[1]);
  return s.rs.length >= FEW && a && a[1] >= 2 * (b?.[1] ?? 0) ? a[0] : "";
}

// ---------------------------------------------------------------- 3. the five
/** One player at a time on one large map. The row of five changes who. */
function Players({ f, focus }: { f: OverviewFacts; focus: string | null }) {
  const rem = useRem();
  const { frames } = usePlaycall();
  const at = f.att ? 20 : 10;
  const box = f.att ? frames.near : frames.back;
  const first = [...f.players].sort((a, b) => b.fights[0] / Math.max(1, b.fights[1]) - a.fights[0] / Math.max(1, a.fights[1]))[0];
  const [name, setName] = useState(focus ?? first.name);
  const p = f.players.find((x) => x.name === name) ?? first;
  const { go } = useLab();
  const show = useShow();
  const signs = useSigns();
  const sign = signs.works.find((s) => s.kind === "player" && s.read.cue.some((c) => c.k === "man" && c.p === p.name));
  const rs = useMemo(() => roundsOf(f, p), [f, p]);
  const own: Group = { title: `Rounds with ${p.name}`, means: `${f.T} win the round`, rs, hit: (r) => !!r.w, at: () => at };
  const deaths: Group | null = p.deaths && {
    title: `${p.name} dies at ${p.deaths.where}`,
    means: `${f.T} win the round`,
    rs: p.deaths.rs,
    hit: (r) => !!r.w,
    at: (r) => (r.K.find((k) => r.pn[k[2]] === p.name)?.[0] ?? 20) - 6,
  };
  return (
    <Slide
      question="Who are the five?"
      answer={p === first && rs.length >= FEW ? `${p.name} takes the first fight most, ${say(p.fights)} rounds.` : `${p.name}. ${p.habit}.`}
      note={
        rs.length < FEW
          ? `Each dot is ${p.name} at ${clock(at)} in one round.`
          : `Pink: where ${p.name} is at ${clock(at)}${f.att ? ". Lines: where next" : ""}.`
      }
      link={sign && <LinkTo onClick={() => go("signs", `sign:${sign.id}`)}>{`What ${p.name} gives away`}</LinkTo>}
      rounds={own}
    >
      <div className="b-five" role="group" aria-label="Players">
        {f.players.map((x) => (
          <button key={x.name} aria-pressed={x === p} onClick={() => setName(x.name)}>
            <Agent a={x.agent} size={3.5 * rem} />
            <span>
              <b>{x.name}</b>
              {x.agentName}
            </span>
          </button>
        ))}
      </div>
      <div className="b-one-player">
        <Fit>{(w, h) => <StandMap rs={rs} at={at} names={[p.name]} w={w} h={h} box={box} />}</Fit>
        <PlayerWords p={p} at={at} deaths={deaths && (() => show(deaths))} />
      </div>
    </Slide>
  );
}
const roundsOf = (f: OverviewFacts, p: PlayerFacts) => f.pool.filter((r) => r.pn.slice(0, 5).includes(p.name));

function PlayerWords({ p, at, deaths }: { p: PlayerFacts; at: number; deaths: (() => void) | null }) {
  const most = Math.max(1, ...p.areas.map(([, n]) => n));
  const all = p.areas.reduce((s, [, n]) => s + n, 0);
  return (
    <div className="b-player-words">
      {p.agents !== p.agentName && <p>{p.agents}.</p>}
      <h2>Where at {clock(at)}?</h2>
      <div className="b-areas">
        {p.areas.slice(0, 4).map(([z, n]) => (
          <div key={z}>
            <span>{z === "Mid" ? "Mid" : `Around ${z}`}</span>
            <ShareBar k={n} n={all} color={n === most ? undefined : "#5f769c"} />
            <b>{n}</b>
          </div>
        ))}
      </div>
      <h2>First fights</h2>
      <p>
        In {say(p.fights)} rounds. Wins {say(p.fightsWon)}.
      </p>
      {p.deaths && (
        <>
          <h2>Deaths</h2>
          <p>
            Most at {p.deaths.where}, {say([p.deaths.k, p.deaths.n])}. A teammate trades {say([p.deaths.traded, p.deaths.n])}.
          </p>
          {deaths && (
            <button className="more" onClick={deaths}>
              Show the deaths at {p.deaths.where}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 4. what changed
interface Change {
  name: string;
  /** the change in words, without how much */
  says: (more: boolean) => string;
  now: [number, number];
  old: [number, number];
  g: ReturnType<typeof gap>;
}
function changesOf(f: OverviewFacts) {
  if (!f.since || !f.now.length || !f.old.length) return null;
  const make = (name: string, now: [number, number], old: [number, number], says: Change["says"]): Change => ({ name, now, old, g: gap(...now, ...old), says });
  const ends = (z: string) => (more: boolean) =>
    z === "no"
      ? `${more ? "More" : "Fewer"} rounds end without a plant`
      : f.att
        ? `They plant ${z} ${more ? "more" : "less"}`
        : `Teams plant ${z} ${more ? "more" : "less"}`;
  const begins = (name: string) => (more: boolean) =>
    f.att ? `They start ${lowerFirst(name)} ${more ? "more" : "less"}` : `${more ? "More" : "Less"} often ${name}`;
  const finishes = f.finishes.filter((x) => x.now[0] + x.old[0]).map((x) => make(x.name, x.now, x.old, ends(x.z)));
  const starts = f.starts
    .filter(named)
    .slice(0, 4)
    .map((s) => make(s.name, s.now, s.old, begins(s.name)));
  const top = [...finishes, ...starts].filter((c) => c.g.clear).sort((a, b) => Math.abs(b.g.d) - Math.abs(a.g.d))[0];
  const who = f.joined.length && f.left.length ? `${f.joined[0]} for ${f.left[0]}` : null;
  return { finishes, starts, top, short: top ? (finishes.includes(top) || f.att ? top.says(top.g.d > 0) : "Their set-up") : (who ?? "Nothing clear") };
}
function Changes({ f, c }: { f: OverviewFacts; c: NonNullable<ReturnType<typeof changesOf>> }) {
  const { M } = usePlaycall();
  const rem = useRem();
  const since = f.since!;
  const answer = c.top
    ? `${c.top.says(c.top.g.d > 0)}: ${say(c.top.now)}, before ${say(c.top.old)}.`
    : `Nothing clear, in ${plural(f.now.length, "round")} so far.`;
  const recent: Group = { title: since.label, means: `${f.T} win the round`, rs: f.now, hit: (r) => !!r.w, at: () => 20 };
  return (
    <Slide
      question={`What changed ${since.text}?`}
      answer={answer}
      note={c.top ? "Pink: a clear change. Gray: could be chance." : "Gray: every difference here could be chance."}
      rounds={recent}
    >
      <div className="b-columns b-changes">
        <div>
          <h2>{f.att ? "Where they finish" : "Where teams plant"}</h2>
          <Fit>{(w, h) => <Slope list={c.finishes} before={since.before} after={since.label} w={w} h={h} />}</Fit>
        </div>
        <div>
          <h2>{f.att ? "How they start" : "How they set up"}</h2>
          <Fit>{(w, h) => <Slope list={c.starts} before={since.before} after={since.label} w={w} h={h} />}</Fit>
        </div>
        <div className="b-lineup">
          <h2>Who plays</h2>
          {[...f.joined.map((p) => [p, "joined"]), ...f.left.map((p) => [p, "left"])].map(([p, what]) => (
            <div key={p} className={what}>
              <Agent a={M.agentNow(M.them, p)} size={3.25 * rem} dim={what === "left"} />
              <p>
                <b>{p}</b> {what}
              </p>
            </div>
          ))}
          {!f.joined.length && !f.left.length && <p className="soft">The same five all season</p>}
        </div>
      </div>
    </Slide>
  );
}
/** Before on the left, now on the right: the steeper the line, the bigger the change. */
function Slope({ list, before, after, w, h }: { list: Change[]; before: string; after: string; w: number; h: number }) {
  const rem = useRem();
  const share = ([k, n]: [number, number]) => k / Math.max(1, n);
  const top = Math.max(0.1, ...list.flatMap((c) => [share(c.now), share(c.old)]));
  const y = scaleLinear([0, top], [h - rem, 3 * rem]);
  const [x0, x1] = [w * 0.44, w * 0.84];
  const place = (of: "old" | "now") => {
    const at = list.map((c) => ({ c, y: y(share(c[of])) })).sort((a, b) => a.y - b.y);
    const line = 1.375 * rem;
    let last = -Infinity;
    for (const q of at) last = q.y = Math.max(q.y, last + line);
    let next = h - 0.3 * rem + line;
    for (const q of [...at].reverse()) next = q.y = Math.min(q.y, next - line);
    return new Map(at.map((q) => [q.c, q.y]));
  };
  const [left, right] = [place("old"), place("now")];
  return (
    <svg width={w} height={h} className="b-slope">
      <text x={x0} y={rem} textAnchor="end" className="head">
        {before}
      </text>
      <text x={x1} y={rem} textAnchor="start" className="head">
        {after}
      </text>
      {[...list]
        .sort((a, b) => Number(a.g.clear) - Number(b.g.clear))
        .map((c) => (
          <g
            key={c.name}
            className={cx(c.g.clear && "clear")}
            data-tip={`${c.name}|${pct(...c.old)}% before, ${pct(...c.now)}% now${c.g.clear ? "" : ". Could be chance"}`}
          >
            <line x1={x0} y1={y(share(c.old))} x2={x1} y2={y(share(c.now))} />
            <circle cx={x0} cy={y(share(c.old))} r={0.3 * rem} />
            <circle cx={x1} cy={y(share(c.now))} r={0.3 * rem} />
            <text x={x0 - 0.75 * rem} y={left.get(c)} dy=".34em" textAnchor="end">
              <tspan className="name">{c.name}</tspan>
              <tspan dx={0.5 * rem}>{say(c.old)}</tspan>
            </text>
            <text x={x1 + 0.75 * rem} y={right.get(c)} dy=".34em">
              {say(c.now)}
            </text>
          </g>
        ))}
    </svg>
  );
}

// ---------------------------------------------------------------- 5. how strong they are
type StrengthView = "matches" | "teams" | "buys";
function Strength({ f, still }: { f: OverviewFacts; still: boolean }) {
  const { map, M } = usePlaycall();
  const [view, setView] = useState<StrengthView>("matches");
  const place = map ? map[0].toUpperCase() + map.slice(1) : "this map";
  return (
    <Slide
      question={`How strong are they on ${place}?`}
      answer={`They won ${say(f.mapsWon)}. Attack ${say(f.attackWon)} rounds, defense ${say(f.defenseWon)}.`}
      tools={
        <Seg
          label="What to show"
          value={view}
          on={setView}
          options={[
            ["matches", "Matches"],
            ["teams", "Other teams"],
            ["buys", "Buys"],
          ]}
        />
      }
      note={
        view === "matches"
          ? `Up: rounds they won. Down: rounds they lost.${f.us ? ` ${M.us.name} ${f.us.l > f.us.w ? "beat them" : "lost"} ${f.us.l} to ${f.us.w} on ${day(f.us.date)}.` : ""}${still && f.since ? ` Nothing clear changed ${f.since.text}.` : ""}`
          : view === "teams"
            ? "All maps this season, the biggest differences first."
            : `Rounds ${f.T} won ${f.att ? "on attack" : "on defense"}, by what they could buy.`
      }
    >
      {view === "matches" ? (
        <Fit>{(w, h) => <Matches f={f} w={w} h={h} />}</Fit>
      ) : view === "teams" ? (
        <Compared />
      ) : (
        <div className="b-bars">
          {[...f.buys].reverse().map((b, i) => (
            <div key={b.key}>
              <h2>{b.name}</h2>
              <div className="b-bar">
                {!i && (
                  <span className="b-base" style={{ left: `${pct(...f.won)}%` }}>
                    All {f.att ? "attack" : "defense"} rounds: {pct(...f.won)}%
                  </span>
                )}
                <ShareBar k={b.won[0]} n={b.won[1]} base={f.won[0] / f.won[1]} />
              </div>
              <p>
                Won <b>{say(b.won)}</b>
              </p>
            </div>
          ))}
        </div>
      )}
    </Slide>
  );
}
function Matches({ f, w, h }: { f: OverviewFacts; w: number; h: number }) {
  const show = useShow();
  const { filter } = usePlaycall();
  const rem = useRem();
  const foot = 3.5 * rem;
  const x = scaleBand(
    f.matches.map((m) => String(m.i)),
    [0, w],
  ).paddingInner(0.3);
  const most = { up: Math.max(...f.matches.map((m) => m.w)), down: Math.max(...f.matches.map((m) => m.l)) };
  const cell = (h - foot - 3.75 * rem) / Math.max(1, most.up + most.down);
  const base = 3.25 * rem + most.up * cell;
  const bar = Math.min(x.bandwidth(), 5 * rem);
  const split = f.since && f.since.from < f.matches.length ? x(String(f.since.from))! - (x.step() - x.bandwidth()) / 2 : null;
  return (
    <svg width={w} height={h} className="b-matches">
      {split !== null && (
        <g className="split">
          <line x1={split} x2={split} y1={0} y2={h - foot} />
          <text x={split + 0.5 * rem} y={0.875 * rem}>
            {f.since!.label}
          </text>
        </g>
      )}
      {f.matches.map((m) => {
        const mid = x(String(m.i))! + x.bandwidth() / 2;
        const off = filter.opp !== "all" && filter.opp !== String(m.i);
        const g: Group = { title: `${f.T} against ${m.opp}, ${day(m.date)}`, means: `${f.T} win the round`, rs: m.rs, hit: (r) => !!r.w, at: () => 20 };
        return (
          <g key={m.i} className={cx("b-match", off && "off")} {...asButton(() => show(g), `${m.opp}, ${m.w} to ${m.l}`)}>
            <rect x={x(String(m.i))!} width={x.bandwidth()} y={0} height={h} fill="transparent" />
            {Array.from({ length: m.w }, (_, i) => (
              <rect key={`w${i}`} className="won" x={mid - bar / 2} width={bar} y={base - (i + 1) * cell + 1} height={Math.max(1, cell - 2)} />
            ))}
            {Array.from({ length: m.l }, (_, i) => (
              <rect key={`l${i}`} className="lost" x={mid - bar / 2} width={bar} y={base + i * cell + 3} height={Math.max(1, cell - 2)} />
            ))}
            <text x={mid} y={base - m.w * cell - 0.5 * rem} textAnchor="middle" className="score">
              {m.w} to {m.l}
            </text>
            <text x={mid} y={h - 1.75 * rem} textAnchor="middle" className={cx("opp", m.us && "ours")}>
              {short(m.opp, x.step(), rem)}
            </text>
            <text x={mid} y={h - 0.375 * rem} textAnchor="middle" className="date">
              {day(m.date)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
/** Cuts a team name to what fits its column. */
const short = (name: string, room: number, rem: number) => {
  const max = Math.floor((room - 0.25 * rem) / (0.52 * rem));
  const [first, second] = name.split(" ");
  const options = [name, second && `${first} ${second[0]}.`, second && first, `${name.slice(0, Math.max(2, max - 1))}.`];
  return options.find((x) => x && x.length <= max) ?? options[3];
};

function Compared() {
  const { M } = usePlaycall();
  const list = useCompared().slice(0, 6);
  return (
    <div className="b-compared">
      {list.map((c, i) => {
        const at = (v: number) => `${(100 * (v - c.lo)) / (c.hi - c.lo || 1)}%`;
        return (
          <div key={c.key} data-tip={c.about || undefined}>
            <h3>{c.label}</h3>
            <div className="b-league">
              {c.values
                .filter((v) => v.id !== M.them.id && v.id !== M.us.id)
                .map((v) => (
                  <i key={v.id} style={{ left: at(v.v) }} />
                ))}
              {c.ours !== null && (
                <i className="ours" style={{ left: at(c.ours) }}>
                  {!i && <em>{M.us.name}</em>}
                </i>
              )}
              <i className="theirs" style={{ left: at(c.own) }}>
                {!i && <em>{M.them.name}</em>}
              </i>
            </div>
            <p>
              <b>{c.text(c.own)}</b> {c.rankText}
            </p>
          </div>
        );
      })}
    </div>
  );
}
