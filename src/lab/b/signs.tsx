"use client";

import { useMemo, useState } from "react";
import { curveMonotoneX, line, scaleLinear } from "d3";
import { usePlaycall, useRounds } from "@/components/playcall/PlaycallContext";
import { Arrow, useScale } from "@/components/playcall/field";
import { Ability } from "@/components/playcall/kit";
import { clock, count, interval, noDot, pct, plural, type Point } from "@/lib/playcall/math";
import { smooth } from "@/lib/playcall/heat";
import type { CastRow, Round } from "@/lib/playcall/model";
import { FEW, endsAt, say, useHowEarly, usePairs, useSigns, type Group, type Sign } from "../facts";
import { Agent, Field, FinishBar, Fit, Icon, OPP, OUR, ShareBar, Sites, Trust, abilityName, cx, useFocus, useLab, useRem } from "../kit";
import { Briefing, LinkTo, NoRounds, Slide, type Chapter } from "./frame";
import { LETTER, Mark, RoundStrip, StandMap, plus } from "./layers";

const OWN = [0, 1, 2, 3, 4];
const five = () => OWN;
const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1);
const place = (z: string) => (z === "Mid" ? "in Mid" : `at ${z}`);

export function Signs() {
  const s = useSigns();
  const { side, M } = usePlaycall();
  const focus = useFocus("sign");
  const att = side === "att";
  const looks = s.works.filter((x) => x.kind === "place" || x.kind === "choice");
  const players = s.works.filter((x) => x.kind === "player");
  const throws = useThrows();
  const moves = useMovers();
  const nothing = useNothing();
  const [a, b] = useMemo(() => [...M.sites].sort((p, q) => s.mix.by[q] - s.mix.by[p]), [M, s.mix]);
  const picked = s.all.find((x) => x.id === focus);
  if (!s.pool.length) return <NoRounds name="Look first" question="What should we look at first?" />;
  const chapters: Chapter[] = [
    {
      key: "look",
      name: att ? "Look first" : "Show first",
      short: looks[0] ? (att ? looks[0].title : `Three at ${looks[0].z}`) : "Nothing holds up yet",
      view: <Looks list={looks} focus={picked && looks.includes(picked) ? picked.id : null} pool={s.pool} />,
    },
  ];
  if (throws.length) chapters.push({ key: "throw", name: "Utility", short: throws[0].name, view: <Throws list={throws} focus={focus} pool={s.pool} /> });
  if (players.length)
    chapters.push({
      key: "player",
      name: "Player",
      short: players[0].read.cue.flatMap((c) => (c.k === "man" ? [c.p] : [])).join(" and "),
      view: <PlayerSigns list={players} focus={picked && players.includes(picked) ? picked.id : null} />,
    });
  if (moves) chapters.push({ key: "moves", name: "Who moves", short: `${moves.who[0][0]} most often`, view: <Movers {...moves} /> });
  if (att && b) chapters.push({ key: "early", name: "How early", short: `${a} or ${b}`, view: <Early a={a} b={b} /> });
  if (nothing.length)
    chapters.push({ key: "ignore", name: att ? "Ignore" : "No effect", short: plural(nothing.length, "sign"), view: <Ignore rows={nothing} pool={s.pool} /> });
  const start = !picked ? null : picked.kind === "utility" ? "throw" : players.includes(picked) ? "player" : s.rest.includes(picked) ? "ignore" : "look";
  return <Briefing chapters={chapters} start={start} />;
}

// ---------------------------------------------------------------- 1. what to look at first
function Looks({ list, focus, pool }: { list: Sign[]; focus: string | null; pool: Round[] }) {
  const { M, side, calls } = usePlaycall();
  const [i, setI] = useState(
    Math.max(
      0,
      list.findIndex((x) => x.id === focus),
    ),
  );
  const s = list[Math.min(i, list.length - 1)];
  const att = side === "att";
  if (!s) {
    const g: Group = { title: "These rounds", means: `${M.them.name} win the round`, rs: pool, hit: (r) => !!r.w, at: () => 20 };
    return (
      <Slide
        rounds={g}
        question={att ? "What should we look at first?" : "What should we show them first?"}
        answer={pool.length < 15 ? `${plural(pool.length, "round")} are too few for a sign. Look at each one.` : "Nothing early gives them away here."}
        note={att ? "Everyone at 1:20." : "Everyone at 1:20, seen from both sides."}
      >
        <RoundStrip g={g} />
      </Slide>
    );
  }
  const g: Group = { title: `${s.title}, ${s.when}`, means: s.means, rs: s.rs, hit: s.hit, at: s.at };
  const say1 = noDot(calls(s.id).say);
  return (
    <Slide
      question={i === 0 ? (att ? "What should we look at first?" : "What should we show them first?") : att ? "And what else?" : "What else can we show them?"}
      answer={
        att
          ? `${s.title} ${s.when}: ${s.then.replace("They", "they")}, ${say([s.k, s.n])}.`
          : `${s.title}: ${lowerFirst(s.means).replace(/ within.*/, "")}, ${say([s.k, s.n])}.`
      }
      tools={
        list.length > 1 && (
          <div className="b-stepper">
            <button onClick={() => setI(Math.max(0, i - 1))} disabled={!i} aria-label="Previous sign">
              <Icon name="left" size={1.125} />
            </button>
            <span>
              {i + 1} of {list.length}
            </span>
            <button onClick={() => setI(Math.min(list.length - 1, i + 1))} disabled={i >= list.length - 1} aria-label="Next sign">
              <Icon name="right" size={1.125} />
            </button>
          </div>
        )
      }
      note={
        <>
          <Trust v={s.judge.verdict} />
          {s.since && M.them.since && <span>{`${M.them.since.label} ${say(s.since)}${s.before ? `, before ${say(s.before)}` : ""}`}</span>}
          {say1 && <b className="b-ours">{`Our call: ${say1}${att ? "" : `. ${noDot(calls(s.id).act)}`}`}</b>}
        </>
      }
      rounds={g}
    >
      <WithWithout s={s} pool={pool} />
    </Slide>
  );
}

/** The rounds with a sign beside the rounds without it: where everybody stands, where they go, how it ends. */
function WithWithout({ s, pool }: { s: Sign; pool: Round[] }) {
  const { M, side, frames } = usePlaycall();
  const att = side === "att";
  const without = useMemo(() => {
    const has = new Set(s.rs.map((r) => r.id));
    return pool.filter((r) => !has.has(r.id) && r.dur > s.t);
  }, [s, pool]);
  const box = att ? frames.near : frames.back;
  // a sign about an area lights the area, one about a callout gets a ring
  const fill = useMemo(() => {
    const zones = att && !s.callout ? s.read.cue.flatMap((c) => ("z" in c && c.z ? [c.z] : [])) : [];
    return Object.fromEntries(M.map.reg.flatMap((z, i) => (zones.includes(z) ? [[i, { color: "#ffffff", opacity: 0.16 }]] : [])));
  }, [M, s, att]);
  // a sign about where we go needs us on the map as well
  const ours = s.kind === "choice";
  const cols = [
    { key: "with", name: s.title, rs: s.rs, k: s.k, n: s.n },
    {
      key: "without",
      name: s.id.startsWith("show") ? "When they do not" : "Every other round",
      rs: without,
      k: without.filter(s.hit).length,
      n: without.length,
    },
  ];
  return (
    <div className="b-columns two">
      {cols.map((c) => (
        <div key={c.key}>
          <h2>
            {c.name} <span>{plural(c.n, "round")}</span>
          </h2>
          <Fit>
            {(w, h) => (
              <StandMap rs={c.rs} at={s.at} who={att ? undefined : five} us={ours} fill={fill} w={w} h={h} box={box}>
                {s.callout && <Mark u={s.spot.u} v={s.spot.v} name={s.callout} />}
              </StandMap>
            )}
          </Fit>
          {att ? (
            <FinishBar tall mix={M.mix(c.rs)} read={s.z} />
          ) : (
            <div className="b-says">
              <ShareBar k={c.k} n={c.n} />
              <p>
                <b>{say([c.k, c.n])}</b> {lowerFirst(s.means)}
              </p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- 2. what they throw early
interface Throw {
  id: string;
  /** one ability, or two in the order they come */
  a: string[];
  name: string;
  about: string;
  casts: CastRow[];
  /** a filled dot */
  hit: (r: Round) => boolean;
  means: string;
  strong: boolean;
  /** what the row adds up to: points at a site, thrown together, or simply used most */
  sort: "sign" | "pair" | "most";
  since?: string;
}
const UNTIL = 40;
function useThrows(): Throw[] {
  const { M, side } = usePlaycall();
  const { pool } = useRounds();
  const s = useSigns();
  const pairs = usePairs();
  return useMemo(() => {
    const once = (list: CastRow[]) => {
      const seen = new Set<string>();
      return list.filter((c) => !seen.has(c.r.id) && seen.add(c.r.id));
    };
    const signs = s.works
      .filter((x) => x.kind === "utility")
      .slice(0, 3)
      .map((x): Throw => {
        const p = x.read.cue[0] as { k: "cast"; a: string; z?: string; t: number };
        const casts = once(M.casts(x.rs, (q) => q.own && q.a === p.a && q.t >= 0 && q.t <= p.t && M.floor.zoneAt(q.u, q.v) === p.z));
        return {
          id: x.id,
          a: [p.a],
          name: `${abilityName(p.a)} ${place(p.z ?? x.z)}`,
          about: `${x.then}, ${say([x.k, x.n])}`,
          casts,
          hit: x.hit,
          means: x.means,
          strong: true,
          sort: "sign",
          since: x.since && M.them.since ? `${say(x.since)} ${M.them.since.text}` : undefined,
        };
      });
    const two = pairs
      .filter((p) => p.n >= FEW)
      .slice(0, signs.length ? 6 - signs.length : 3)
      .slice(0, 3)
      .map((p): Throw => {
        const strong = side === "att" && (p.judge.verdict === "held" || p.judge.verdict === "lean");
        return {
          id: p.key,
          a: [p.a, p.b],
          name: `${abilityName(p.a)}, then ${abilityName(p.b)}`,
          about: strong ? `${p.z} in ${say([p.judge.k, p.judge.n])}, more than usual` : `${p.n} rounds${side === "att" ? ", no site stands out" : ""}`,
          casts: p.hits.map((q) => q.y),
          hit: strong ? endsAt(p.z) : () => false,
          means: strong ? `Plant ${p.z}` : "",
          strong,
          sort: "pair",
        };
      });
    // where nothing points at a site, what they use most is still worth knowing
    const early = M.casts(pool, (q) => q.own && q.t >= 0 && q.t <= UNTIL && M.floor.zoneAt(q.u, q.v) !== "Spawn");
    const by = new Map<string, CastRow[]>();
    for (const c of early) {
      const k = `${c.a}|${M.floor.zoneAt(c.u, c.v)}`;
      by.set(k, [...(by.get(k) ?? []), c]);
    }
    const most = signs.length
      ? []
      : [...by]
          .map(([k, list]) => ({ k, list: once(list) }))
          .sort((p, q) => q.list.length - p.list.length)
          .slice(0, 6 - two.length)
          .map(({ k, list }): Throw => {
            const [a, z] = k.split("|");
            return {
              id: k,
              a: [a],
              name: `${abilityName(a)} ${place(z)}`,
              about: `${list.length} of ${plural(pool.length, "round")}`,
              casts: list,
              hit: () => false,
              means: "",
              strong: false,
              sort: "most",
            };
          });
    return [...signs, ...most, ...two].filter((x) => x.casts.length);
  }, [M, side, pool, s.works, pairs]);
}
function Throws({ list, focus, pool }: { list: Throw[]; focus: string | null; pool: Round[] }) {
  const rem = useRem();
  const { M, frames, side } = usePlaycall();
  const [id, setId] = useState(list.find((x) => x.id === focus)?.id ?? list[0].id);
  const x = list.find((q) => q.id === id) ?? list[0];
  const best = list[0];
  const att = side === "att";
  const g: Group = {
    title: `${x.name}, by 1:00`,
    means: x.means || `${M.them.name} win the round`,
    rs: x.casts.map((c) => c.r),
    hit: x.strong ? x.hit : (r) => !!r.w,
    at: (r) => x.casts.find((c) => c.r === r)?.t ?? 10,
  };
  const who = count(x.casts, (c) => c.player).slice(0, 2);
  const gone = who.find(([p]) => !M.them.lineup.includes(p));
  return (
    <Slide
      question="What do they throw early?"
      answer={
        best.sort === "sign"
          ? `${best.name}. ${best.about.replace(", ", " in ")} rounds.`
          : `${best.name}, in ${best.casts.length} of ${plural(pool.length, "round")}.`
      }
      note={
        <>
          <span>{`${x.strong ? `Pink rounds ${lowerPlant(x.means)}.` : "Each dot is one round."} Thrown by ${who.map(([p, n]) => `${p} (${n})`).join(" and ")}.${gone ? ` ${gone[0]} has left.` : ""}`}</span>
          {x.since && <span>{x.since}</span>}
        </>
      }
      rounds={g}
    >
      <div className="b-throws">
        <div className="b-throw-rows" role="group" aria-label="Abilities">
          {list.map((q) => (
            <button key={q.id} aria-pressed={q === x} onClick={() => setId(q.id)}>
              <span className="icons">
                {q.a.map((a) => (
                  <Ability key={a} a={a} size={2.25 * rem} />
                ))}
              </span>
              <span className="words">
                <b>{q.name}</b>
                {q.about}
              </span>
              <Fit>{(w, h) => <Casts x={q} on={q === x} w={w} h={h} />}</Fit>
            </button>
          ))}
          <div className="b-axis">
            {[0, 10, 20, 30, 40].map((t) => (
              <time key={t} style={{ left: `${(100 * t) / UNTIL}%` }}>
                {clock(t)}
              </time>
            ))}
          </div>
        </div>
        <Fit>
          {(w, h) => (
            <Field w={w} h={h} box={att ? frames.near : frames.back} siteSize={0}>
              <Sites size={LETTER} />
              <CastSpots x={x} />
            </Field>
          )}
        </Fit>
      </div>
    </Slide>
  );
}
const lowerPlant = (s: string) => s.replace("Plant ", "end at ");
/** One dot per round at the second it was thrown. Dots of the same second stack. */
function Casts({ x, on, w, h }: { x: Throw; on: boolean; w: number; h: number }) {
  const rem = useRem();
  const r = 0.3 * rem;
  const step = 2.3 * r;
  // a second with more throws than the row is high spills over to the right
  const most = Math.max(1, Math.floor((h - 2 * r) / step));
  const seconds = new Map<number, CastRow[]>();
  for (const c of [...x.casts].sort((a, b) => Number(x.hit(b.r)) - Number(x.hit(a.r)))) {
    let s = Math.round(((c.t / UNTIL) * w) / step);
    while ((seconds.get(s)?.length ?? 0) >= most) s += 1;
    seconds.set(s, [...(seconds.get(s) ?? []), c]);
  }
  return (
    <svg width={w} height={h} className="b-casts">
      <line x1={0} x2={w} y1={h / 2} y2={h / 2} />
      {[...seconds].flatMap(([s, list]) =>
        list.map((c, i) => (
          <circle
            key={c.r.id}
            cx={Math.min(w - r, Math.max(r, s * step))}
            cy={h / 2 + (i - (list.length - 1) / 2) * step}
            r={r}
            className={cx((x.hit(c.r) || (on && !x.strong)) && "hit")}
          />
        )),
      )}
    </svg>
  );
}
function CastSpots({ x }: { x: Throw }) {
  const s = useScale();
  const rem = useRem();
  const r = (0.42 * rem) / s;
  return x.casts.map((c) => (
    <circle
      key={c.r.id}
      cx={c.u * 1000}
      cy={c.v * 1000}
      r={r}
      className={cx("b-spot", (x.hit(c.r) || !x.strong) && "hit")}
      data-tip={`${c.player} at ${clock(c.t)}|${c.r.site ? `Plant ${c.r.site}` : "No plant"}`}
    />
  ));
}

// ---------------------------------------------------------------- 3a. the player who gives it away
function PlayerSigns({ list, focus }: { list: Sign[]; focus: string | null }) {
  const rem = useRem();
  const { M, V, frames } = usePlaycall();
  const { pool } = useRounds();
  const { go } = useLab();
  const [id, setId] = useState(focus ?? list[0].id);
  const s = list.find((x) => x.id === id) ?? list[0];
  const men = s.read.cue.flatMap((c) => (c.k === "man" ? [c] : []));
  const names = men.map((c) => c.p);
  // the part of the map the sign is about
  const fill = useMemo(() => {
    const m = s.read.cue.find((c) => c.k === "man");
    const there = (n: string, i: number) => m?.k === "man" && (m.c ? m.c.includes(n) : M.map.reg[i] === m.z);
    return Object.fromEntries(M.names.flatMap((n, i) => (there(n, i) ? [[i, { color: "#ffffff", opacity: 0.13 }]] : [])));
  }, [M, s]);
  const has = useMemo(() => new Set(s.rs.map((r) => r.id)), [s]);
  const all = pool.filter((r) => M.live(r, s.t) && names.every((n) => V.slotOf(r, n) >= 0));
  const rest = all.filter((r) => !has.has(r.id));
  const g: Group = { title: `${s.title}, ${s.when}`, means: s.means, rs: s.rs, hit: s.hit, at: s.at };
  return (
    <Slide
      question={names.length > 1 ? "Which players give it away?" : "Which player gives it away?"}
      answer={`${s.title} ${s.when}: ${s.then.replace("They", "they")}, ${say([s.k, s.n])}.`}
      note={
        <>
          <Trust v={s.judge.verdict} />
          <span>{`Each dot is ${names.join(" or ")} in one round at ${clock(s.t)}. Pink rounds finish at ${s.z}.`}</span>
        </>
      }
      link={<LinkTo onClick={() => go("overview", `player:${names[0]}`)}>{`More on ${names[0]}`}</LinkTo>}
      rounds={g}
    >
      <div className="b-gives">
        <Fit>
          {(w, h) => (
            <Field w={w} h={h} box={frames.near} siteSize={0} fill={fill}>
              <Sites size={LETTER} />
              <Spots rs={all} names={names} t={s.t} hit={s.hit} />
            </Field>
          )}
        </Fit>
        <div className="b-gives-side">
          <div>
            <h2>
              When it happens <span>{plural(s.n, "round")}</span>
            </h2>
            <FinishBar tall mix={M.mix(s.rs)} read={s.z} />
          </div>
          <div>
            <h2>
              When it does not <span>{plural(rest.length, "round")}</span>
            </h2>
            <FinishBar tall mix={M.mix(rest)} read={s.z} />
          </div>
          {list.length > 1 && (
            <div className="b-men" role="group" aria-label="Players">
              {list.map((x) => {
                const p = x.read.cue.flatMap((q) => (q.k === "man" ? [q.p] : []));
                return (
                  <button key={x.id} aria-pressed={x === s} onClick={() => setId(x.id)}>
                    <Agent a={M.agentNow(M.them, p[0])} size={2.75 * rem} />
                    <span>
                      <b>{x.title}</b>
                      {x.then}, {say([x.k, x.n])}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Slide>
  );
}
function Spots({ rs, names, t, hit }: { rs: Round[]; names: string[]; t: number; hit: (r: Round) => boolean }) {
  const { M, V } = usePlaycall();
  const s = useScale();
  const rem = useRem();
  const r0 = (0.46 * rem) / s;
  return [...rs]
    .sort((a, b) => Number(hit(a)) - Number(hit(b)))
    .flatMap((r) =>
      names.map((n) => {
        const p = M.at(r, V.slotOf(r, n), t);
        return p ? (
          <circle
            key={r.id + n}
            cx={p.u * 1000}
            cy={p.v * 1000}
            r={r0}
            className={cx("b-spot", hit(r) && "hit")}
            data-tip={`${n}|${r.T.games[r.g].opp}, round ${r.rn}. ${r.site ? `Plant ${r.site}` : "No plant"}`}
          />
        ) : null;
      }),
    );
}

// ---------------------------------------------------------------- 3b. on defense: who moves when we show
function useMovers() {
  const { M, V, side } = usePlaycall();
  const s = useSigns();
  return useMemo(() => {
    const show = side === "def" ? s.works.find((x) => x.id.startsWith("show")) : undefined;
    if (!show) return null;
    const after = V.after(
      show.rs.map((r) => ({ r, t: show.at(r) })),
      15,
      M.defenders,
    );
    const movers = after.movers.filter((m) => M.them.lineup.includes(m.name));
    // out of the rounds each of them played, since one of the five may have joined late
    const who = M.them.lineup
      .map((n): [string, number, number] => [
        n,
        new Set(movers.filter((m) => m.name === n).map((m) => m.r.id)).size,
        show.rs.filter((r) => V.slotOf(r, n) >= 0).length,
      ])
      .filter(([, k]) => k)
      .sort((a, b) => b[1] / b[2] - a[1] / a[2]);
    return who.length ? { show, movers, who } : null;
  }, [M, V, side, s]);
}
function Movers({ show, movers, who }: NonNullable<ReturnType<typeof useMovers>>) {
  const rem = useRem();
  const { M, frames } = usePlaycall();
  const { go } = useLab();
  const [name, setName] = useState(who[0][0]);
  const own = movers.filter((m) => m.name === name);
  const ways = count(own, (m) => `${m.from} to ${m.to}`);
  const g: Group = {
    title: `${name} changes area after three show at ${show.z}`,
    means: "a defender leaves for it",
    rs: [...new Set(own.map((m) => m.r))],
    hit: show.hit,
    at: show.at,
  };
  const [k, n] = who.find((q) => q[0] === name)!.slice(1) as [number, number];
  return (
    <Slide
      question={`Who moves when attackers show three at ${show.z}?`}
      answer={`${who[0][0]} most often, in ${say([who[0][1], who[0][2]])} rounds.`}
      note={`${name} changes area within 15 s in ${say([k, n])}. ${ways[0] ? `Most often ${ways[0][0]}.` : ""}`}
      link={<LinkTo onClick={() => go("overview", `player:${name}`)}>{`More on ${name}`}</LinkTo>}
      rounds={g}
    >
      <div className="b-gives">
        <Fit>
          {(w, h) => (
            <Field w={w} h={h} box={frames.back} siteSize={0}>
              {own.map((m) => (
                <Way key={m.r.id} r={m.r} j={m.j} from={m.t} />
              ))}
              <Sites size={LETTER} />
            </Field>
          )}
        </Fit>
        <div className="b-gives-side">
          <div className="b-men wide" role="group" aria-label="Defenders">
            {who.map(([p, a, b]) => (
              <button key={p} aria-pressed={p === name} onClick={() => setName(p)}>
                <Agent a={M.agentNow(M.them, p)} size={2.75 * rem} />
                <span>
                  <b>{p}</b>
                  {say([a, b])} rounds
                </span>
                <ShareBar k={a} n={b} color={p === name ? OPP : "#5f769c"} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Slide>
  );
}
/** The way one player went in the 15 s after a moment, in one round. */
function Way({ r, j, from }: { r: Round; j: number; from: number }) {
  const { M } = usePlaycall();
  const s = useScale();
  const rem = useRem();
  const to = plus(from, 15)(r);
  const path: Point[] = [];
  for (let t = from; t <= to; t += 1) {
    const p = M.at(r, j, t);
    if (p) path.push([p.u, p.v]);
  }
  return path.length > 1 ? (
    <Arrow d={smooth(path)} width={(0.2 * rem) / s} color={OPP} opacity={0.75} tip={`${r.pn[j]}|${r.T.games[r.g].opp}, round ${r.rn}`} />
  ) : null;
}

// ---------------------------------------------------------------- 4. how early it shows
function Early({ a, b }: { a: string; b: string }) {
  const e = useHowEarly(a, b);
  const { pool } = useRounds();
  const { go } = useLab();
  const n = pool.filter((r) => r.site === a || r.site === b).length;
  if (!e) {
    const g: Group = { title: "These rounds", means: "They plant", rs: pool, hit: (r) => !!r.site, at: () => 20 };
    return (
      <Slide
        rounds={g}
        question={`How early can we tell ${a} from ${b}?`}
        answer={`Too few plants to say, ${n} so far.`}
        note="It needs six rounds at each site."
      >
        <RoundStrip g={g} />
      </Slide>
    );
  }
  const seen = clearFrom(e.see);
  const video = clearFrom(e.video);
  return (
    <Slide
      question={`How early can we tell ${a} from ${b}?`}
      answer={seen !== undefined ? `From ${clock(seen)}, with what defenders can see.` : "Not by waiting. Somebody has to go and look."}
      note={`${n} rounds that finish at ${a} or ${b}. ${video !== undefined && seen === undefined ? `Knowing where all five are tells them apart from ${clock(video)}. What defenders see on their own is no better than a guess.` : seen === undefined ? "What defenders see on their own is no better than a guess." : "Each one is judged by the other matches only."}`}
      link={<LinkTo onClick={() => go("midround", "turn:split")}>{`Where ${a} and ${b} rounds differ`}</LinkTo>}
    >
      <Fit>{(w, h) => <EarlyLine e={e} from={seen ?? video} w={w} h={h} />}</Fit>
    </Slide>
  );
}
type Early = NonNullable<ReturnType<typeof useHowEarly>>;
type Judged = Early["video"][number];
/** What anyone gets right without looking: the busier site, and never worse than a coin between two sites. */
const byGuess = (p: Judged) => Math.max(p.guess, p.n / 2) / p.n;
/** The first second from which it is clearly better than guessing, and mostly stays so for the next half minute. */
function clearFrom(list: Judged[]) {
  const clear = list.map((p) => interval(p.ok, p.n)[0] > byGuess(p));
  return list.find((_, i) => {
    const next = clear.slice(i, i + 12);
    return clear[i] && next.filter(Boolean).length >= 0.7 * next.length;
  })?.t;
}
function EarlyLine({ e, from, w, h }: { e: Early; from?: number; w: number; h: number }) {
  const rem = useRem();
  const [left, right] = [4 * rem, w - 16 * rem];
  const x = scaleLinear([0, 45], [left, right]);
  const all = [...e.video, ...e.see].flatMap((p) => [p.ok / p.n, byGuess(p)]);
  const y = scaleLinear([Math.max(0, Math.min(0.5, ...all) - 0.05), Math.min(1, Math.max(0.8, ...all) + 0.05)], [h - 2.25 * rem, 2 * rem]);
  const path = (list: Judged[], f: (p: Judged) => number) =>
    line<Judged>()
      .x((p) => x(p.t))
      .y((p) => y(f(p)))
      .curve(curveMonotoneX)(list) ?? "";
  const ends = [
    { key: "video", text: "Knowing where all five are", v: e.video },
    { key: "see", text: "What defenders see", v: e.see },
    { key: "guess", text: "A guess", v: e.video },
  ].map((q) => {
    const last = q.v[q.v.length - 1];
    return { ...q, at: y(q.key === "guess" ? byGuess(last) : last.ok / last.n) };
  });
  // the three names at the end of the lines never cover each other
  const names = [...ends].sort((p, q) => p.at - q.at);
  names.forEach((q, i) => i && (q.at = Math.max(q.at, names[i - 1].at + 1.5 * rem)));
  return (
    <svg width={w} height={h} className="b-early">
      <text x={0} y={0.875 * rem}>
        How often the site is called right
      </text>
      {y.ticks(4).map((t) => (
        <g key={t}>
          <line x1={left} x2={right} y1={y(t)} y2={y(t)} className="b-grid" />
          <text x={left - 0.75 * rem} y={y(t)} dy=".34em" textAnchor="end">
            {Math.round(t * 100)}%
          </text>
        </g>
      ))}
      {[0, 10, 20, 30, 40].map((t) => (
        <text key={t} x={x(t)} y={h - 0.375 * rem} textAnchor="middle">
          {clock(t)}
        </text>
      ))}
      {from ? <line x1={x(from)} x2={x(from)} y1={1.5 * rem} y2={h - 2 * rem} className="from" /> : null}
      <path d={path(e.video, byGuess)} className="guess" />
      <path d={path(e.see, (p) => p.ok / p.n)} stroke={OUR} />
      <path d={path(e.video, (p) => p.ok / p.n)} stroke="#fff" />
      {[...e.video.map((p) => ({ p, c: OPP })), ...e.see.map((p) => ({ p, c: OUR }))].map(({ p, c }) => (
        <circle
          key={`${c}${p.t}`}
          cx={x(p.t)}
          cy={y(p.ok / p.n)}
          r={0.8 * rem}
          fill="transparent"
          data-tip={`Right in ${p.ok} of ${p.n} at ${clock(p.t)}|A guess gets ${Math.round(byGuess(p) * p.n)}`}
        />
      ))}
      {names.map((q) => (
        <text key={q.key} x={right + 0.75 * rem} y={q.at} dy=".34em" className={cx("end", q.key)}>
          {q.text}
        </text>
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------- 5. what says nothing
interface Nothing {
  key: string;
  name: string;
  k: number;
  n: number;
  base: number;
  what: string;
  g: Group;
  sign?: Sign;
}
function useNothing(): Nothing[] {
  const { side } = usePlaycall();
  const s = useSigns();
  const pairs = usePairs().filter((p) => p.n >= 12 && (p.judge.verdict === "none" || p.judge.verdict === "gone"));
  const att = side === "att";
  // too few rounds is not the same as no pattern
  const list = s.rest.filter((x) => x.n >= FEW && x.judge.verdict !== "few");
  return [
    ...list.map((x) => ({
      key: x.id,
      name: x.title,
      k: x.k,
      n: x.n,
      base: x.base,
      what: att ? `plant ${x.z}` : lowerFirst(x.means),
      g: { title: x.title, means: x.means, rs: x.rs, hit: x.hit, at: x.at } as Group,
      sign: x,
    })),
    ...(att ? pairs : []).map((p) => ({
      key: p.key,
      name: `${abilityName(p.a)}, then ${abilityName(p.b)}`,
      k: p.judge.k,
      n: p.judge.n,
      base: p.judge.base,
      what: `plant ${p.z}`,
      g: { title: `${abilityName(p.a)}, then ${abilityName(p.b)}`, means: `Plant ${p.z}`, rs: p.rs, hit: endsAt(p.z), at: () => p.t } as Group,
    })),
  ].slice(0, 5);
}
function Ignore({ rows, pool }: { rows: Nothing[]; pool: Round[] }) {
  const att = usePlaycall().side === "att";
  const [key, setKey] = useState(rows[0].key);
  const same = rows.every((r) => Math.abs(r.base - rows[0].base) < 0.005);
  const row = rows.find((r) => r.key === key) ?? rows[0];
  return (
    <Slide
      question={att ? "What can we ignore?" : "What makes no difference?"}
      answer={rows.length > 1 ? `${rows[0].name}, and ${rows.length - 1} more.` : `${rows[0].name}.`}
      note={`${row.name}: ${pct(row.k, row.n)}%, all rounds: ${Math.round(row.base * 100)}%. Too close to plan around.`}
      rounds={row.g}
    >
      {rows.length === 1 && row.sign ? (
        <WithWithout s={row.sign} pool={pool} />
      ) : (
        <div className="b-bars ignore" role="group" aria-label="Signs that say nothing">
          {rows.map((r, i) => (
            <button key={r.key} aria-pressed={r === row} onClick={() => setKey(r.key)}>
              <h2>{r.name}</h2>
              <div className="b-bar">
                {!i && (
                  <span className="b-base" style={{ left: `${r.base * 100}%` }}>
                    {same ? `All rounds: ${Math.round(r.base * 100)}%` : "White line: all rounds"}
                  </span>
                )}
                <ShareBar k={r.k} n={r.n} base={r.base} color="#8fa6c6" />
              </div>
              <p>
                <b>{say([r.k, r.n])}</b> {r.what}
              </p>
            </button>
          ))}
        </div>
      )}
    </Slide>
  );
}
