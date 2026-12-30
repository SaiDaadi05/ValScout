"use client";

import { useMemo, useState, type ReactNode } from "react";
import { clock, count, gap, interval, lower, median, plural } from "@/lib/playcall/math";
import { agentName, abilityName } from "@/lib/playcall/names";
import type { Round } from "@/lib/playcall/model";
import { RANGE_NAME, rangeOf, type Duel, type Range } from "../analysis/fights";
import type { EcoRound } from "../analysis/economy";
import type { Trait } from "../analysis/players";
import { useFilm } from "../Film";
import { cx, Fit, useKeys, useKept, useSize } from "../ui/base";
import { AbilityMark, Dot, Flow, MapView, useLook, useScale } from "../ui/map";
import { AbilityIcon, Gun } from "../ui/media";
import { around, BigGun, cap, Figure, Hows, labelsOf, Letters, many, MapPicture, next, Of, onControl, type Rect, useGunFit, useGunName, useNamed, useStage, Walk, wide } from "../kit";

type Ask = "own" | "first" | "alone" | "traded" | "operator" | "kills";
const ASKS: { key: Ask; name: string }[] = [
  { key: "own", name: "What stands out?" },
  { key: "first", name: "Who fights first?" },
  { key: "alone", name: "Who plays alone?" },
  { key: "traded", name: "Who dies untraded?" },
  { key: "operator", name: "Who holds the Operator?" },
  { key: "kills", name: "Who gets the kills?" },
];
interface Answer {
  name: string;
  k: number;
  n: number;
  /** what the number counts, below it */
  line: string;
  head?: string;
  rs: Round[];
  t: number | null;
  /** says what the rounds behind the number are, when that is not the number itself */
  proof?: string;
}
/** The records miss a few names. Someone without a name cannot be prepared for, so only named players can be picked. */
const named = (L: string[]) => L.filter((n) => !/^Player \d+$/.test(n));
const hasOp = (r: Round, name: string) => !!r.O?.some(([j, from]) => j === r.pn.indexOf(name) && j < 5 && from === 0);

function useAnswers() {
  const L = useFilm();
  const { people, pool, side } = L;
  const verb = side === "att" ? "attack" : "defense";
  const habits = useHabits();
  return (ask: Ask, names: string[]): Answer[] => {
    // everyone gets the strongest habit that a teammate does not have already
    const own = new Map<string, Trait>();
    const taken = new Set<string>();
    for (const [name, L] of names.map((n) => [n, habits(n)] as const).sort((a, b) => (b[1][0]?.weight ?? 0) - (a[1][0]?.weight ?? 0))) {
      const x = L.find((q) => !taken.has(q.key === "utility" ? q.head : headOf(q))) ?? L[0];
      if (!x) continue;
      own.set(name, x);
      taken.add(x.key === "utility" ? x.head : headOf(x));
    }
    const rows = names.map((name): Answer => {
      const o = people.on(name, pool);
      const base = { name, rs: o.rs, t: null, n: o.n };
      switch (ask) {
        case "own": {
          const x = own.get(name);
          if (x) return { name, k: x.k, n: x.n, head: headOf(x), line: ownLine(x), rs: x.rs, t: x.t };
          return { ...base, k: o.won, head: "Nothing stands out", line: `${verb} rounds won with ${name}` };
        }
        case "first":
          return { ...base, k: o.opened.length, line: `won ${o.openedWon}, lost ${o.opened.length - o.openedWon}`, rs: o.opened.map((d) => d.r) };
        case "alone":
          return { ...base, k: o.alone.k, n: o.alone.n, line: "recorded moments early in the round without a teammate within 20 m", t: 20 };
        case "traded":
          return { ...base, k: o.traded.n - o.traded.k, n: o.traded.n, line: "deaths that no teammate answered within 5 s", rs: o.deaths.filter((d) => !d.answer).map((d) => d.r) };
        case "operator": {
          const own = o.rs.filter((r) => hasOp(r, name));
          return { ...base, k: own.length, line: own.length ? `rounds with an Operator, won ${own.filter((r) => r.w).length}` : "rounds with an Operator", rs: own, t: 0 };
        }
        default:
          return { ...base, k: o.kills.length, line: `kills in ${o.n} rounds, died ${o.deaths.length} times`, rs: [...new Set(o.kills.map((d) => d.r))], proof: "Every round with a kill" };
      }
    });
    if (ask === "own") return rows;
    return rows.sort((a, b) => b.k / Math.max(1, b.n) - a.k / Math.max(1, a.n));
  };
}
/** What stands out about a player, strongest first. Abilities everyone on that agent uses come last. */
function useHabits() {
  const { people, pool, M } = useFilm();
  return (name: string): Trait[] => {
    const L = [...people.traits(name, pool)];
    const o = people.on(name, pool);
    const five = M.them.lineup.filter((n) => n !== name).map((n) => people.on(n, pool).alone);
    const [k, n] = [five.reduce((s, x) => s + x.k, 0), five.reduce((s, x) => s + x.n, 0)];
    if (o.alone.n >= 15 && n && interval(o.alone.k, o.alone.n)[1] < k / n)
      L.push({ key: "with", head: "Rarely alone", line: `A teammate is within 20 m in ${o.alone.n - o.alone.k} of ${o.alone.n} recorded moments early in the round.`, k: o.alone.n - o.alone.k, n: o.alone.n, team: { k: n - k, n }, weight: k / n - o.alone.k / o.alone.n + 0.12, rs: o.rs, t: 20 });
    const by = (x: Trait) => (x.key === "utility" ? x.weight * 0.2 : x.weight);
    return L.sort((a, b) => by(b) - by(a));
  };
}
const headOf = (x: Trait) => (x.key === "utility" ? `Opens with ${x.head.replace(/ early$/, "")}` : x.head === "Dies with help close" ? "Gets traded" : x.head);
/** What the large number does not say yet. */
function claim(name: string, x: Trait, won: number): string {
  const others = x.team && x.team.n ? ` The others together: ${x.team.k} of ${x.team.n}.` : "";
  switch (x.key) {
    case "first":
      return `rounds in the first fight. ${name} wins ${won} of the ${x.k}.${others}`;
    case "alone":
      return `recorded moments early in the round with no teammate within 20 m.${others}`;
    case "with":
      return x.head === "Rarely alone" ? `recorded moments early in the round with a teammate within 20 m.${others}` : "recorded moments early in the round as the closest teammate.";
    case "traded":
      return `deaths answered by a teammate within 5 s.${others}`;
    case "spot":
      return `rounds at this spot at ${clock(x.t ?? 10)}.`;
    case "utility":
      return `rounds, usually around ${clock(x.t ?? 20)}.`;
    case "operator":
      return "rounds with an Operator at the start.";
    default:
      return x.line;
  }
}
const ownLine = (x: Trait) =>
  ({
    first: x.head === "Fights first" ? "rounds in the first fight" : "rounds in the first fight. The others go more often",
    spot: `rounds, at ${clock(x.t ?? 10)}`,
    alone: "recorded moments without a teammate within 20 m",
    with: x.head === "Rarely alone" ? "recorded moments with a teammate within 20 m" : "recorded moments as the closest teammate",
    traded: "deaths answered within 5 s",
    clutch: "",
    operator: "rounds with an Operator",
    utility: `rounds, usually around ${clock(x.t ?? 20)}`,
    gun: "",
  })[x.key];

/** One sentence that answers the question for all five, or says that there is no clear answer. */
function verdict(ask: Ask, L: Answer[]): string {
  const [a] = L;
  const rest = L.slice(1);
  const [k, n] = [rest.reduce((s, x) => s + x.k, 0), rest.reduce((s, x) => s + x.n, 0)];
  const clear = a.n >= 8 && gap(a.k, a.n, k, n).clear;
  const low = L[L.length - 1];
  if (ask === "own") return "The strongest habit of each of the five on this map. Press one to meet the player.";
  if (ask === "operator" && !a.k) return "Nobody held one at the start of a recorded round here.";
  if (ask === "kills") return `${a.name} gets the most per round, ${(a.k / Math.max(1, a.n)).toFixed(2)}. ${low.name} gets the fewest, ${(low.k / Math.max(1, low.n)).toFixed(2)}.`;
  const first = "The first fight of a round, before the plant.";
  if (!clear) return `${ask === "first" ? `${first} ` : ""}No clear answer. It runs from ${a.name} with ${a.k} of ${a.n} to ${low.name} with ${low.k} of ${low.n}.`;
  const say: Record<Exclude<Ask, "own">, string> = {
    first: `${first} ${a.name} takes it in ${a.k} of ${a.n} rounds, the other four together in ${k} of ${n}.`,
    alone: `${a.name} does, ${a.k} of ${a.n} times. The other four together: ${k} of ${n}.`,
    traded: `${a.name} does, ${a.k} of ${a.n} times. The other four together: ${k} of ${n}.`,
    operator: `${a.name} does, in ${a.k} of ${a.n} rounds. The other four together: ${k} of ${n}.`,
    kills: "",
  };
  return say[ask];
}

export function PlayerStats() {
  const { place, tune, M } = useFilm();
  const name = place.params.player && named(M.them.roster).includes(place.params.player) ? place.params.player : null;
  const vs = place.params.vs && place.params.vs !== name && named(M.them.roster).includes(place.params.vs) ? place.params.vs : null;
  const chapter = (CHAPTERS.find((c) => c.key === place.params.key)?.key ?? null) as Chapter | null;
  const walkers = named(M.them.roster);
  const ref = useKeys((k) => {
    if (!name) return;
    if (k === "ArrowRight") return (tune({ player: next(walkers.filter((x) => x !== vs), name, 1) }), true);
    if (k === "ArrowLeft") return (tune({ player: next(walkers.filter((x) => x !== vs), name, -1) }), true);
    if (vs) return k === "Escape" ? (tune({ vs: undefined }), true) : undefined;
    const steps: (Chapter | null)[] = [null, ...CHAPTERS.map((c) => c.key)];
    if (k === "ArrowDown") return (tune({ key: next(steps, chapter, 1) ?? undefined }), true);
    if (k === "ArrowUp") return (tune({ key: next(steps, chapter, -1) ?? undefined }), true);
    if (k === "Escape") return (tune(chapter ? { key: undefined } : { player: undefined }), true);
  });
  const [box, W, H] = useSize();
  return (
    <div ref={ref} className="a-ps">
      <div ref={box} className="a-fill">
        {W > 10 && (name && vs ? <FaceOff a={name} b={vs} W={W} H={H} /> : name ? <Profile name={name} chapter={chapter} W={W} H={H} /> : <Lineup W={W} H={H} />)}
      </div>
    </div>
  );
}

// ---- the five next to each other, in the order the question gives them

function Lineup({ W, H }: { W: number; H: number }) {
  const { M, people, tune, scope, side, setSide } = useFilm();
  const { show } = useStage();
  const [ask, setAsk] = useKept<Ask>(scope, "ps.ask", "own");
  const [over, setOver] = useState<string | null>(null);
  const answers = useAnswers();
  const five = M.them.lineup;
  const list = useMemo(() => answers(ask, five), [ask, five, side, answers]); // eslint-disable-line react-hooks/exhaustive-deps
  const ref = useKeys((k, e) => {
    const i = ASKS.findIndex((x) => x.key === ask);
    if (k === "ArrowRight" || k === "ArrowDown") return (setAsk(ASKS[(i + 1) % ASKS.length].key), true);
    if (k === "ArrowLeft" || k === "ArrowUp") return (setAsk(ASKS[(i + ASKS.length - 1) % ASKS.length].key), true);
    if (k === "Enter" && !onControl(e)) return (tune({ player: list[0].name }), true);
  });
  const pad = 44;
  const slot = (W - 2 * pad) / five.length;
  const others = named(M.them.roster).filter((n) => !five.includes(n));
  const ranked = ask !== "own";
  const size = H * 1.02;
  const low = H < 700;
  return (
    <div ref={ref} className="a-lineup">
      <div className="a-crowd">
        {five.map((name) => {
          const i = list.findIndex((x) => x.name === name);
          const front = ranked && i === 0;
          return (
            <Figure
              key={name} agent={people.who(name).agent} x={pad + slot * (i + 0.46)} y={H * (low ? 0.33 : 0.3) - (front ? H * 0.03 : 0)} size={size * (front ? 1.12 : ranked ? 0.96 : 1)}
              z={front ? 9 : over === name ? 8 : 5 - i} dark={over === name || front || (!ranked && !over) ? 0 : 0.45}
            />
          );
        })}
      </div>
      <div className="a-ask">
        <Walk label="Question" value={ask} onPick={setAsk} items={ASKS} />
        <p>{verdict(ask, list)}{others.length > 0 && <> Also played here: {others.map((n) => <button key={n} className="a-link" onClick={() => tune({ player: n })}>{n}</button>)}</>}</p>
      </div>
      <div className="a-slots" style={{ gridTemplateColumns: `repeat(${five.length}, minmax(0, 1fr))` }}>
        {five.map((name) => {
          const i = list.findIndex((x) => x.name === name);
          const x = list[i];
          const w = people.who(name);
          return (
            <div key={name} className="a-slot" style={{ transform: `translateX(${(i - five.indexOf(name)) * slot}px)` }} onMouseEnter={() => setOver(name)} onMouseLeave={() => setOver(null)}>
              <button className="a-body" aria-label={`Meet ${name}`} onClick={() => tune({ player: name })} />
              <button className="a-name" onClick={() => tune({ player: name })}><b>{name}</b> {w.agentName}</button>
              {x.head && <h3>{x.head}</h3>}
              <button className="a-num" data-tip="Show the rounds" disabled={!x.rs.length} onClick={() => show({ title: ask === "kills" ? `${name}: ${x.k} kills` : `${name}: ${x.k} of ${x.n}`, line: x.proof ? `${x.proof}: ${x.rs.length} of ${x.n}` : `${x.head ? `${x.head}. ` : ""}Counted: ${x.line}.`, rs: x.rs, t: x.t, params: { player: name } })}>
                {ask === "kills" ? <Of k={x.k} /> : <Of k={x.k} n={x.n} />}
              </button>
              <p>{x.line}</p>
            </div>
          );
        })}
      </div>
      {!people.on(five[0], []).n && list.every((x) => !x.n) && (
        <p className="a-empty">No {side === "att" ? "attack" : "defense"} rounds with these filters. <button className="a-link" onClick={() => setSide(side === "att" ? "def" : "att")}>Look at the other side</button></p>
      )}
    </div>
  );
}

// ---- one player steps forward

type Chapter = "place" | "fights" | "guns" | "utility" | "season";
const CHAPTERS: { key: Chapter; name: string }[] = [
  { key: "place", name: "Place" },
  { key: "fights", name: "Fights" },
  { key: "guns", name: "Guns" },
  { key: "utility", name: "Utility" },
  { key: "season", name: "Season" },
];

function Profile({ name, chapter, W, H }: { name: string; chapter: Chapter | null; W: number; H: number }) {
  const { people, tune, M } = useFilm();
  const w = people.who(name);
  const five = named(M.them.roster);
  // someone with the same role says more than the next name in the row
  const mate = five.find((n) => n !== name && people.who(n).role === w.role && people.who(n).agent !== w.agent) ?? next(five, name, 1);
  return (
    <div className={cx("a-profile", chapter && "a-inside")}>
      <div className="a-crowd">
        <Figure key={w.agent} agent={w.agent} className="a-step" x={chapter ? W * 0.115 : W * 0.3} y={H * (chapter ? 0.2 : 0.215)} size={H * (chapter ? 1.12 : 1.42)} dark={chapter ? 0.25 : 0} />
      </div>
      {chapter ? (
        <div className="a-chapter">
          <div className="a-tabs">
            <Walk label="About this player" value={chapter} onPick={(k) => tune({ key: k })} items={CHAPTERS} />
            <button className="a-link" onClick={() => tune({ key: undefined })}>Back to the portrait</button>
          </div>
          {chapter === "place" ? <Place name={name} /> : chapter === "fights" ? <Fighting name={name} /> : chapter === "guns" ? <Guns name={name} /> : chapter === "utility" ? <Utility name={name} /> : <Season name={name} />}
        </div>
      ) : (
        <Portrait name={name} />
      )}
      <div className="a-names" role="group" aria-label="Players">
        {five.map((n) => (
          <button key={n} aria-pressed={n === name} onClick={() => tune(n === name ? { key: undefined } : { player: n })}>{n}</button>
        ))}
        <button className="a-link a-vs" onClick={() => tune({ vs: mate, key: undefined })}>Compare with {mate}</button>
        <button className="a-link a-vs" onClick={() => tune({ player: undefined, key: undefined })}>All five</button>
      </div>
    </div>
  );
}

function Portrait({ name }: { name: string }) {
  const { people, pool, side, tune, mapName } = useFilm();
  const { show } = useStage();
  const gunName = useGunName();
  const w = people.who(name);
  const o = people.on(name, pool);
  const traits = useHabits()(name);
  const [first, ...more] = traits;
  const ideas = people.prepare(name, pool);
  const arm = useMemo(() => people.armory(name), [people, name]);
  const guns = arm.guns.filter(([g]) => g !== "none").slice(0, 3);
  const verb = side === "att" ? "attack" : "defense";
  const rows: { key: Chapter; name: string; text: React.ReactNode }[] = [];
  if (o.habit) rows.push({ key: "place", name: "Place", text: <>{o.habit.callout} at {clock(o.habit.t)}, {o.habit.k} of {o.habit.n} rounds</> });
  if (o.duels.length) rows.push({ key: "fights", name: "Fights", text: <>{o.kills.length} kills and {o.deaths.length} deaths in {o.n} rounds</> });
  if (guns.length) rows.push({ key: "guns", name: "Guns", text: <span className="a-gunline">{guns.map(([g]) => <Gun key={g} gun={g} length={112} color="currentColor" title={`${gunName(g)}|${guns.find((x) => x[0] === g)![1]} of ${arm.n} rounds on every map, pistol rounds left out`} />)}</span> });
  if (o.thrown[0]) rows.push({ key: "utility", name: "Utility", text: <>{o.thrown[0].name} in {o.thrown[0].n} of {o.n} rounds, around {clock(o.thrown[0].t)}</> });
  if (w.pool[0] && w.season) rows.push({ key: "season", name: "Season", text: <>{agentName(w.pool[0].agent)} in {w.pool[0].rounds.toLocaleString("en-US")} of {w.season.rounds.toLocaleString("en-US")} rounds</> });
  return (
    <div className="a-portrait" key={`${name}${side}`}>
      <p className="a-role">{w.role} on {w.agentName}. {o.n} {verb} rounds on {mapName}.</p>
      {first ? (
        <>
          <h1>{headOf(first)}</h1>
          <button className="a-num" data-tip="Show the rounds" onClick={() => show({ title: `${name}: ${lower(headOf(first))}`, line: first.line, rs: first.rs, t: first.t, params: { player: name } })}>
            <Of k={first.k} n={first.n} />
          </button>
          <p className="a-claim">{claim(name, first, o.openedWon)}</p>
        </>
      ) : (
        <>
          <h1>{o.n ? "Nothing stands out" : "Not on the server here"}</h1>
          <p className="a-claim">{o.n ? `${name} plays these ${o.n} rounds much like the others. The places and fights are still worth a look.` : `${name} has no ${verb} rounds in this selection.`}</p>
        </>
      )}
      {more.length > 0 && (
        <p className="a-also">Also: {more.slice(0, 2).map((x, i) => (
          <span key={x.key}>{i ? " and " : ""}<button className="a-link" data-tip={x.line} onClick={() => show({ title: `${name}: ${lower(headOf(x))}`, line: x.line, rs: x.rs, t: x.t, params: { player: name } })}>{lower(headOf(x))}</button> ({x.k} of {x.n})</span>
        ))}</p>
      )}
      <dl>
        {rows.map((r) => (
          <button key={r.key} onClick={() => tune({ key: r.key })}>
            <dt>{r.name}</dt>
            <dd>{r.text}</dd>
          </button>
        ))}
      </dl>
      {ideas.length > 0 && (
        <p className="a-idea">
          <span>Our idea</span>
          <b className="a-ours">{ideas[0].text}</b>
        </p>
      )}
    </div>
  );
}

// ---- where

const TIMES = [5, 10, 15, 20, 30, 40];
function Place({ name }: { name: string }) {
  const { people, pool, H, M, scope, mapName } = useFilm();
  const { show } = useStage();
  const o = people.on(name, pool);
  const [t, setT] = useKept<number>(scope, `ps.place.${name}`, o.habit && TIMES.includes(o.habit.t) ? o.habit.t : 20);
  const alive = useMemo(() => o.rs.filter((r) => r.dur > t && M.aliveAt(r, o.P.slot(r), t)), [o, t, M]);
  const spots = o.P.spots(t).slice(0, 4);
  const pts = useMemo(() => H.points(alive, t, { names: [name] }), [H, alive, t, name]);
  const look = useLook();
  const names = useNamed();
  const at = (callout: string) => alive.filter((r) => M.spotOf(r, t, o.P.slot(r)) === callout);
  const heat = useMemo(() => (pts.length > 24 ? { points: pts, color: look.them, bands: true, sigma: 2.6 } : null), [pts, look.them]);
  const mate = o.mates[0];
  const top = spots[0];
  const open = (callout: string) => show({ title: `${name} at ${callout}`, line: `${at(callout).length} of ${alive.length} rounds at ${clock(t)}`, rs: at(callout), t, params: { player: name } });
  return (
    <div className="a-two">
      <Fit>
        {(w, h) => (
          <MapView w={w} h={h} label={top ? `${name} at ${clock(t)}, ${plural(alive.length, "round")}. Most often at ${spots.map(([c, k]) => `${c} ${k}`).join(", ")}.` : `No round of ${name} is still open at ${clock(t)}.`} heat={heat} letters={0} labels={labelsOf(spots.slice(0, 3).map((s) => s[0]))} onPick={(c) => at(M.names[c]).length > 0 && open(M.names[c])} pickTip={(c) => `${M.names[c]}|${at(M.names[c]).length} of ${alive.length} rounds at ${clock(t)}`}>
            <Letters move avoid={(q) => names(spots.slice(0, 3).map((x) => x[0]), q)} />
            <Flow rs={alive} from={0} to={t} who={(r) => [o.P.slot(r)]} color={look.ink} opacity={0.85} cap={2} width={0.6} />
            {!heat && pts.map((p) => <Dot key={p.r.id} p={p} q={p.q} r={10} tip={M.roundName(p.r)} />)}
          </MapView>
        )}
      </Fit>
      <div className="a-side2">
        <Walk label="Clock" className="a-clocks" value={String(t)} onPick={(k) => setT(+k)} items={TIMES.map((x) => ({ key: String(x), name: clock(x) }))} />
        {top ? (
          <>
            <h2>Most often at {top[0]}</h2>
            <Of k={top[1]} n={alive.length} />
            <p className="a-claim">rounds at {clock(t)} with {name} alive on {mapName}</p>
            <ul className="a-rows">
              {spots.slice(1).map(([c, k]) => (
                <li key={c}><button onClick={() => open(c)}><span>{c}</span><b>{k}</b></button></li>
              ))}
            </ul>
            <button className="a-link" onClick={() => open(top[0])}>See the {plural(top[1], "round")} at {top[0]}</button>
          </>
        ) : (
          <p className="a-claim">No round of {name} is still open at {clock(t)}.</p>
        )}
        {o.alone.n >= 8 && (
          <p className="a-note">{mate ? <><b>{mate[0]}</b> is the closest teammate in {mate[1]} of {o.alone.n} recorded moments between 1:30 and 1:10. </> : null}{name} is alone in {o.alone.k} of them, with nobody within 20 m.</p>
        )}
      </div>
    </div>
  );
}

// ---- how they fight

/** A button when there is something behind it, plain text when there is not. */
export const Press = ({ onClick, className, tip, children }: { onClick?: () => void; className?: string; tip?: string; children: ReactNode }) =>
  onClick ? <button className={className} onClick={onClick} data-tip={tip}>{children}</button> : <span className={className}>{children}</span>;
export const Split = ({ k, n, name, onClick }: { k: number; n: number; name: string; onClick?: () => void }) => (
  <Press className="a-split" onClick={n && k ? onClick : undefined}>
    <span>{name}</span>
    <i><u style={{ width: `${(100 * k) / Math.max(1, n)}%` }} /></i>
    <b>{k} of {n}</b>
  </Press>
);
function Fighting({ name }: { name: string }) {
  const { people, pool, M, scope, fights } = useFilm();
  const { show } = useStage();
  const o = people.on(name, pool);
  const [only, setOnly] = useKept<"first" | "all">(scope, "ps.fights", "first");
  const [place, setPlace] = useState<string | null>(null);
  const list = only === "first" ? o.opened : o.duels;
  const names = useNamed();
  const areas = fights.group(list, (d) => d.callout).filter((a) => a.n >= (only === "first" ? 1 : 2));
  const marks = areas.slice(0, 11).map((a) => ({ name: a.key, u: mid(a.duels, "u"), v: mid(a.duels, "v"), k: a.k, n: a.n }));
  const shown = place && areas.some((a) => a.key === place) ? list.filter((d) => d.callout === place) : list;
  const won = shown.filter((d) => d.won).length;
  const single = only === "first" ? list.length <= 48 : !!place;
  const range = (Object.keys(RANGE_NAME) as Range[]).map((g) => ({ g, L: shown.filter((d) => rangeOf(d.dist) === g) }));
  const open = (L: Duel[], text: string) => show({ title: `${name}: ${text}`, line: `Won ${L.filter((d) => d.won).length} of ${plural(L.length, "fight")}`, rs: L.map((d) => d.r), t: (r) => (L.find((d) => d.r === r)?.t ?? 3) - 1.5, params: { player: name } });
  const mates = M.them.lineup.filter((n) => n !== name).map((n) => people.on(n, pool));
  const rest = { k: mates.reduce((s, x) => s + x.opened.length, 0), n: mates.reduce((s, x) => s + x.n, 0) };
  const says = `${only === "first" ? "First fights" : "Fights"} of ${name}${place ? ` at ${place}` : ""}: ${shown.length ? `${won} of ${shown.length} won` : "none recorded"}.${!place && areas.length ? ` Most at ${areas.slice(0, 5).map((a) => `${a.key}, ${a.k} of ${a.n} won`).join("; ")}.` : ""}`;
  return (
    <div className="a-two">
      <Fit>
        {(w, h) => (
          <MapView w={w} h={h} label={says} interactive={shown.length > 0} letters={0} labels={place ? labelsOf([place]) : single ? labelsOf(areas.slice(0, 5).map((a) => a.key)) : undefined}>
            {single ? (
              <>
                <Letters move avoid={(q) => [...shown.flatMap((d) => [around(d.from.u * 1000, d.from.v * 1000, 16), around(d.to.u * 1000, d.to.v * 1000, 16)]), ...names(place ? [place] : areas.slice(0, 5).map((a) => a.key), q)]} />
                {shown.map((d) => <DuelMark key={d.id} d={d} onClick={() => open([d], `${d.won ? "kills" : "dies to"} ${d.rival}`)} />)}
              </>
            ) : <Marks list={marks} onPick={setPlace} />}
          </MapView>
        )}
      </Fit>
      <div className="a-side2">
        <Walk label="Which fights" value={only} onPick={(k) => (setOnly(k), setPlace(null))} items={[{ key: "first", name: "First fights" }, { key: "all", name: "All fights" }]} />
        <h2>{place ? `${only === "first" ? "First fights" : "Fights"} at ${place}` : only === "first" && shown.length < 8 ? (shown.length ? `Only ${plural(shown.length, "first fight")} in ${o.n} rounds` : `No first fight in ${o.n} rounds`) : only === "first" ? `Wins ${interval(won, shown.length)[0] > 0.5 ? "most" : interval(won, shown.length)[1] < 0.5 ? "few" : "about half"} of the first fights` : `${o.kills.length} kills, ${o.deaths.length} deaths`}</h2>
        <Of k={won} n={shown.length} />
        <p className="a-claim">{only === "first" ? "first fights" : "fights that ended in a kill"} won{place ? "" : `, in ${o.n} rounds`}.{single ? " Filled dots on the map are the wins." : ""}</p>
        <div className="a-splits">
          {range.filter((x) => x.L.length).map(({ g, L }) => <Split key={g} name={RANGE_NAME[g]} k={L.filter((d) => d.won).length} n={L.length} onClick={() => open(L, `fights ${lower(RANGE_NAME[g])}`)} />)}
          {o.traded.n > 0 && !place && <Split name="Deaths answered" k={o.traded.k} n={o.traded.n} onClick={() => open(o.deaths.filter((d) => d.answer), "deaths a teammate answered within 5 s")} />}
        </div>
        {place ? <button className="a-link" onClick={() => setPlace(null)}>Back to every place</button> : <button className="a-link" onClick={() => open(shown, only === "first" ? "first fights" : "fights")}>See the rounds</button>}
        {!place && rest.n > 0 && o.n > 0 && (
          <div className="a-scale">
            <p>Rounds in the first fight before the plant</p>
            <Split name={name} k={o.opened.length} n={o.n} onClick={() => open(o.opened, "first fights")} />
            <Split name="The others" k={rest.k} n={rest.n} onClick={() => open(mates.flatMap((x) => x.opened), "first fights of the others")} />
          </div>
        )}
      </div>
    </div>
  );
}
const mid = (L: Duel[], k: "u" | "v") => L.reduce((s, d) => s + d[k], 0) / Math.max(1, L.length);
export function DuelMark({ d, onClick }: { d: Duel; onClick: () => void }) {
  const look = useLook();
  const { M } = useFilm();
  return (
    <g onClick={onClick} style={{ cursor: "pointer" }} data-tip={`${d.won ? "Kills" : "Dies to"} ${d.rival}|${M.roundName(d.r)} at ${clock(d.t, d.r.pt)}, ${Math.round(d.dist)} m`}>
      <line x1={d.from.u * 1000} y1={d.from.v * 1000} x2={d.to.u * 1000} y2={d.to.v * 1000} stroke={d.won ? look.them : look.ink} strokeWidth={2.5} opacity={d.won ? 0.55 : 0.28} />
      <Dot p={d.from} r={11} hollow={!d.won} />
    </g>
  );
}
interface Mark { name: string; u: number; v: number; k: number; n: number }
/** Won and fought, area by area. Marks that would cover each other are pushed apart, and a name shows only where it is free. */
export function Marks({ list, onPick, names = 5 }: { list: Mark[]; onPick: (name: string) => void; names?: number }) {
  const look = useLook();
  const s = useScale();
  const max = Math.max(1, ...list.map((a) => a.n));
  const at = list.map((a) => ({ ...a, x: a.u * 1000, y: a.v * 1000, r: Math.max(16 / s, 18 + 24 * Math.sqrt(a.n / max)) }));
  for (let turn = 0; turn < 40; turn++)
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const [p, q] = [at[i], at[j]];
        const [dx, dy] = [q.x - p.x || 1, q.y - p.y || 1];
        const d = Math.hypot(dx, dy);
        const over = p.r + q.r + 7 / s - d;
        if (over <= 0) continue;
        // the area with more fights stays closer to its place
        const w = q.n / (p.n + q.n);
        p.x -= (dx / d) * over * w; p.y -= (dy / d) * over * w;
        q.x += (dx / d) * over * (1 - w); q.y += (dy / d) * over * (1 - w);
      }
  const taken = at.map((a): Rect => [a.x - a.r, a.y - a.r, a.x + a.r, a.y + a.r]);
  const named = at.map((a, i) => {
    if (i >= names) return false;
    const w = wide(a.name, 13 / s) / 2;
    const box: Rect = [a.x - w, a.y + a.r + 4 / s, a.x + w, a.y + a.r + 21 / s];
    if (taken.some((t, j) => j !== i && box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return false;
    return taken.push(box), true;
  });
  return (
    <>
      <Letters move avoid={taken} />
      {at.map((a, i) => {
        const round = 2 * Math.PI * a.r;
        return (
          <g key={a.name} transform={`translate(${a.x} ${a.y})`} onClick={() => onPick(a.name)} style={{ cursor: "pointer" }} data-tip={`${a.name}|Won ${a.k} of ${a.n} fights`}>
            <circle r={a.r} fill={look.token} stroke="#55524d" strokeWidth={5} />
            <circle r={a.r} fill="none" stroke={look.them} strokeWidth={5} strokeDasharray={`${(round * a.k) / a.n} ${round}`} transform="rotate(-90)" />
            <text dy=".36em" textAnchor="middle" fontSize={Math.max(13 / s, a.r * 0.7)} fontWeight="700" fill={look.ink}>{a.k}/{a.n}</text>
            {named[i] && <text y={a.r + 17 / s} textAnchor="middle" fontSize={13 / s} fill={look.label} stroke={look.halo} strokeWidth={3.5 / s} paintOrder="stroke">{a.name}</text>}
          </g>
        );
      })}
    </>
  );
}

// ---- what they hold

function Guns({ name }: { name: string }) {
  const { people, go, pool, mapName } = useFilm();
  const { show } = useStage();
  const gunName = useGunName();
  const fit = useGunFit();
  const arm = useMemo(() => people.armory(name), [people, name]);
  const guns = arm.guns.filter(([g]) => g !== "none").slice(0, 7);
  const [pick, setPick] = useState<string | null>(null);
  const gun = pick && guns.some(([g]) => g === pick) ? pick : guns[0]?.[0];
  if (!gun) return <p className="a-claim">No round with a primary weapon is recorded for {name}.</p>;
  const own = arm.kits.filter((x) => x.k.gun === gun);
  const how = own.map((x) => x.k.how);
  const won = own.filter((x) => x.r.w).length;
  const kills = people.on(name, pool).kills.filter((d) => d.weapon === gun);
  return (
    <div className="a-gunpage">
      <div className="a-gunhead">
        <h2>{gunName(gun)}</h2>
        <div>
          <Of k={own.length} n={arm.n.toLocaleString("en-US")} />
          <p className="a-claim">rounds on every map with {name} on the server, pistol rounds left out. They won {won} of the {own.length}.</p>
        </div>
      </div>
      <Fit>{(w, h) => <div className="a-hang"><BigGun gun={gun} length={fit(gun, w, h)} /></div>}</Fit>
      <Hows list={how} />
      <div className="a-rack">
        {guns.map(([g, n]) => (
          <button key={g} aria-pressed={g === gun} onClick={() => setPick(g)}>
            <Gun gun={g} length={128} color="currentColor" />
            <span><b>{gunName(g)}</b> {n}</span>
          </button>
        ))}
      </div>
      <p className="a-more">
        <button className="a-link" onClick={() => show({ title: `${name} with ${gun === "operator" || gun === "odin" || gun === "ares" || gun === "outlaw" ? "an" : "a"} ${gunName(gun)}`, line: `${own.length} of ${arm.n} rounds on every map`, eco: own.map((x) => x.r) })}>See the {plural(own.length, "round")}</button>
        <button className="a-link" onClick={() => go("EC", { room: "guns", key: gun })}>All {many(gunName(gun))} of the team</button>
        <span className="a-soft">{kills.length ? `${plural(kills.length, "kill")} with it on ${mapName} in this selection.` : `No kill with it on ${mapName} in this selection.`}</span>
      </p>
    </div>
  );
}

// ---- what they throw

function Utility({ name }: { name: string }) {
  const { people, pool, M, scope } = useFilm();
  const { show } = useStage();
  const look = useLook();
  const o = people.on(name, pool);
  // an agent's kit only makes sense on the rounds with that agent
  const agents = o.agents.slice(0, 4);
  const [agent, setAgent] = useKept<string>(scope, `ps.kit.${name}`, people.who(name).agent);
  const on = agents.some(([a]) => a === agent) ? agent : agents[0]?.[0];
  const rs = o.rs.filter((r) => r.ag[o.P.slot(r)] === on);
  const by = new Map<string, ReturnType<typeof M.casts>>();
  for (const c of M.casts(rs, (c) => c.own && c.player === name && c.t >= -5)) by.set(c.a, [...(by.get(c.a) ?? []), c]);
  const kit = [...by].map(([a, cs]) => ({ a, cs, n: new Set(cs.map((c) => c.r)).size, t: median(cs.map((c) => c.t)) ?? 0 })).sort((a, b) => b.n - a.n);
  const names = useNamed();
  const [pick, setPick] = useState<string | null>(null);
  const x = kit.find((k) => k.a === pick) ?? kit[0];
  if (!x) return <p className="a-claim">No ability of {name} is recorded in this selection.</p>;
  const early = x.cs.filter((c) => c.t <= 45);
  const pts = early.length ? early : x.cs;
  const most = count(pts, (c) => M.names[M.floor.calloutAt(c.u, c.v)]).slice(0, 4);
  const spots = most.map(([c]) => c);
  return (
    <div className="a-two">
      <Fit>
        {(w, h) => (
          <MapView w={w} h={h} label={`Where ${name} stood when using ${abilityName(x.a)}${early.length && early.length < x.cs.length ? " before 0:55" : ""}, ${plural(pts.length, "time")}. Most often at ${most.map(([c, k]) => `${c} ${k}`).join(", ")}.`} interactive={pts.length <= 40} heat={pts.length > 40 ? { points: pts, color: look.them, bands: true, sigma: 2.4 } : null} letters={0} labels={labelsOf(spots)}>
            <Letters move avoid={(q) => [...names(spots, q), ...(pts.length <= 40 ? pts.map((c) => around(c.u * 1000, c.v * 1000, 18)) : [])]} />
            {pts.length <= 40 && pts.map((c, i) => <AbilityMark key={i} u={c.u} v={c.v} ability={c.a} r={15} opacity={0.9} tip={`${M.roundName(c.r)}|${clock(c.t, c.r.pt)}. Where ${name} stood`} onClick={() => show({ title: `${name}: ${abilityName(c.a)}`, rs: [c.r], t: c.t, params: { player: name } })} />)}
          </MapView>
        )}
      </Fit>
      <div className="a-side2">
        {agents.length > 1 && <Walk label="Agent" value={on} onPick={setAgent} items={agents.map(([a, n]) => ({ key: a, name: `${agentName(a)} ${n}` }))} />}
        <div className="a-kit">
          {kit.map((k) => (
            <button key={k.a} aria-pressed={k === x} onClick={() => setPick(k.a)} data-tip={`${abilityName(k.a)}|${k.n} of ${rs.length} rounds`} aria-label={abilityName(k.a)}>
              <AbilityIcon ability={k.a} size={k === x ? 58 : 34} color="currentColor" />
            </button>
          ))}
        </div>
        <h2>{abilityName(x.a)}</h2>
        <Of k={x.n} n={rs.length} />
        <p className="a-claim">rounds on {agentName(on)}, usually around {clock(x.t)}</p>
        <TimeStrip ts={x.cs.map((c) => c.t)} mid={x.t} />
        <p className="a-note">The map shows where {name} stood when using it{early.length && early.length < x.cs.length ? ` before 0:55, ${early.length} of ${x.cs.length} times` : ""}. The records do not say where it landed.</p>
        <button className="a-link" onClick={() => show({ title: `${name}: ${abilityName(x.a)}`, line: `${x.n} of ${rs.length} rounds on ${agentName(on)}`, rs: x.cs.map((c) => c.r), t: (r) => x.cs.find((c) => c.r === r)?.t ?? null, params: { player: name } })}>See the {plural(x.n, "round")}</button>
      </div>
    </div>
  );
}
function TimeStrip({ ts, mid }: { ts: number[]; mid: number }) {
  const max = 100;
  const x = (t: number) => `${(Math.max(0, Math.min(max, t)) / max) * 100}%`;
  return (
    <div className="a-strip" data-tip="Every use in these rounds on the round's clock">
      {ts.map((t, i) => <i key={i} style={{ left: x(t) }} />)}
      <u style={{ left: x(mid) }} />
      {[0, 20, 40, 60, 80].map((t) => <span key={t} style={{ left: x(t) }}>{clock(t)}</span>)}
    </div>
  );
}

// ---- the season, every map

function Season({ name }: { name: string }) {
  const { people, league, set, mapName } = useFilm();
  const w = people.who(name);
  const maps = useMemo(() => people.maps(name), [people, name]);
  const s = useMemo(() => people.sides(name), [people, name]);
  const p = w.season;
  if (!p) return <p className="a-claim">No season numbers for {name}.</p>;
  const total = league.players?.kpr?.length ?? 0;
  const ahead = (x: number | null | undefined) => (x == null ? null : Math.round(x * total));
  const lines: [string, string, number | null, string][] = [
    ["Kills a round", p.kpr.toFixed(2), ahead(w.rank?.kpr), "kills a round"],
    ["Damage a round", String(Math.round(p.adr)), ahead(w.rank?.adr), "damage a round"],
    ["First kills a round", p.fkpr.toFixed(2), ahead(w.rank?.fkpr), "first kills a round"],
  ];
  const best = [...lines].sort((a, b) => (b[2] ?? 0) - (a[2] ?? 0))[0];
  const pool = w.pool.slice(0, 5);
  const per = (x: { k: number; n: number }) => (x.n ? (x.k / x.n).toFixed(2) : "none");
  return (
    <div className="a-season">
      <div className="a-pool">
        <Fit>
          {(cw, ch) => {
            const step = cw / (pool.length + 0.45);
            return pool.map((a, i) => <Figure key={a.agent} agent={a.agent} x={i ? step * (i + 0.95) : step * 0.72} y={ch * (i ? 0.33 : 0.21)} size={Math.min(ch * 1.2, step * 2.75) * (i ? 1 : 1.35)} z={9 - i} dark={i ? 0.25 : 0} />);
          }}
        </Fit>
        <ul style={{ gridTemplateColumns: `1.45fr repeat(${pool.length - 1}, 1fr)` }}>
          {pool.map((a) => <li key={a.agent}><b>{agentName(a.agent)}</b> {a.rounds.toLocaleString("en-US")}</li>)}
        </ul>
        <p className="a-soft">Rounds by agent on every map, {p.rounds.toLocaleString("en-US")} in all.</p>
      </div>
      <div className="a-numbers">
        <h2>{best[2] !== null && total ? `Ahead of ${best[2]} of ${total} league players in ${best[3]}` : `${p.k} kills, ${p.d} deaths`}</h2>
        <table>
          <tbody>
            {lines.map(([n, v, a]) => <tr key={n}><th>{n}</th><td><b>{v}</b></td><td>{a !== null && total ? `more than ${a} of ${total} players` : ""}</td></tr>)}
            <tr><th>Kills a round by side</th><td><b>{per(s.attack)}</b></td><td>on attack, {per(s.defense)} on defense</td></tr>
          </tbody>
        </table>
      </div>
      <div className="a-permap">
        <h3>Kills a round, map by map</h3>
        <ul>
          {maps.slice(0, 9).map((m) => (
            <li key={m.map} className={m.map === set.map ? "a-on" : undefined} data-tip={`${m.map === set.map ? mapName : cap(m.map)}|${m.k} kills and ${m.d} deaths in ${m.n} rounds`}>
              <MapPicture map={m.map} size={62} color={m.map === set.map ? "#F3F1EC" : "#5D5A55"} />
              <b>{m.n >= 20 ? (m.k / m.n).toFixed(2) : `${m.k} in ${m.n}`}</b>
              <span>{cap(m.map)}</span>
              <em>{m.n} rounds</em>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---- two of them, face to face

function FaceOff({ a, b, W, H }: { a: string; b: string; W: number; H: number }) {
  const { people, pool, tune, M, side } = useFilm();
  const { show } = useStage();
  const [A, B] = [a, b].map((n) => ({ n, w: people.who(n), o: people.on(n, pool) }));
  const ops = useMemo(() => [a, b].map((n) => people.armory(n)), [people, a, b]);
  type Line = { name: string; a: [number, number]; b: [number, number]; more: [string, string]; rs?: [Round[], Round[]]; eco?: [EcoRound[], EcoRound[]]; t?: number };
  const [opA, opB] = ops.map((x) => x.kits.filter((q) => q.k.gun === "operator"));
  const lines: Line[] = [
    { name: "rounds in the first fight", a: [A.o.opened.length, A.o.n], b: [B.o.opened.length, B.o.n], more: ["goes in first more often", "waits"], rs: [A.o.opened.map((d) => d.r), B.o.opened.map((d) => d.r)] },
    { name: "first fights won", a: [A.o.openedWon, A.o.opened.length], b: [B.o.openedWon, B.o.opened.length], more: ["wins more first fights", "loses more of them"], rs: [A.o.opened.filter((d) => d.won).map((d) => d.r), B.o.opened.filter((d) => d.won).map((d) => d.r)] },
    { name: "deaths a teammate answered", a: [A.o.traded.k, A.o.traded.n], b: [B.o.traded.k, B.o.traded.n], more: ["gets traded more often", "dies alone more often"], rs: [A.o.deaths.filter((d) => d.answer).map((d) => d.r), B.o.deaths.filter((d) => d.answer).map((d) => d.r)] },
    { name: "early moments without a teammate close by", a: [A.o.alone.k, A.o.alone.n], b: [B.o.alone.k, B.o.alone.n], more: ["plays alone more often", "stays with the others"], rs: [A.o.rs, B.o.rs], t: 20 },
    { name: "rounds with an Operator, every map", a: [opA.length, ops[0].n], b: [opB.length, ops[1].n], more: ["holds the Operator more often", "rarely does"], eco: [opA.map((x) => x.r), opB.map((x) => x.r)] },
  ];
  const judged = lines.map((l) => ({ ...l, g: gap(l.a[0], l.a[1], l.b[0], l.b[1]) }));
  const count2 = (l: (typeof judged)[number], i: 0 | 1) => {
    const [who, [k, n], rs, eco] = [i ? b : a, i ? l.b : l.a, l.rs?.[i], l.eco?.[i]];
    const open = rs?.length || eco?.length ? () => show({ title: `${who}: ${k} of ${n.toLocaleString("en-US")}`, line: `${cap(l.name)}.${l.t ? ` The map shows ${clock(l.t)} of each round.` : ""}`, rs, eco, t: l.t, params: { player: who } }) : undefined;
    return <Press className={cx("a-count2", l.g.clear && l.g.d > 0 === !i && "a-lead")} onClick={open} tip="Show the rounds"><b>{k}</b> of {n.toLocaleString("en-US")}</Press>;
  };
  const main = judged.filter((l) => l.g.clear).sort((x, y) => Math.abs(y.g.d) - Math.abs(x.g.d))[0];
  const flip = main && main.g.d < 0;
  const names = (now: string, not: string, key: "player" | "vs") => (
    <Walk label={key === "player" ? "Left player" : "Right player"} value={now} onPick={(k) => tune({ [key]: k })} items={named(M.them.roster).filter((n) => n !== not).map((n) => ({ key: n, name: n }))} />
  );
  return (
    <div className="a-faceoff">
      <div className="a-crowd">
        <Figure key={A.w.agent} agent={A.w.agent} x={W * 0.17} y={H * 0.24} size={H * 1.25} className="a-step" />
        <Figure key={`${B.w.agent}b`} agent={B.w.agent} x={W * 0.83} y={H * 0.24} size={H * 1.25} flip className="a-step" />
      </div>
      <div className="a-duel">
        <h1>{main ? `${flip ? b : a} ${main.more[0]}. ${flip ? a : b} ${main.more[1]}.` : "No clear difference in these rounds"}</h1>
        <ul>
          {judged.filter((l) => l.a[1] && l.b[1]).map((l) => (
            <li key={l.name} className={l.g.clear ? "a-clear" : undefined}>
              {count2(l, 0)}
              <span>{l.name}{l.g.clear ? "" : <em>too close to call</em>}</span>
              {count2(l, 1)}
            </li>
          ))}
        </ul>
        <p className="a-soft">{side === "att" ? "Attack" : "Defense"} rounds on this map unless it says every map.</p>
        <button className="a-link" onClick={() => tune({ vs: undefined })}>Back to {a}</button>
      </div>
      <div className="a-corner a-l"><button onClick={() => tune({ vs: undefined })} data-tip={`Meet ${a}`}><b>{a}</b><span>{A.w.agentName}, {lower(A.w.role)}</span></button>{names(a, b, "player")}</div>
      <div className="a-corner a-r"><button onClick={() => tune({ player: b, vs: undefined })} data-tip={`Meet ${b}`}><b>{b}</b><span>{B.w.agentName}, {lower(B.w.role)}</span></button>{names(b, a, "vs")}</div>
    </div>
  );
}

