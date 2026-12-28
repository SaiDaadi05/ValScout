"use client";

import { useMemo, useState } from "react";
import { curveMonotoneX, greatest, line, scaleLinear } from "d3";
import { usePlaycall, useRounds } from "@/components/playcall/PlaycallContext";
import { Moves, Spike, useScale, type Box, type HeatLayer } from "@/components/playcall/field";
import { clock, gap, mean, median, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { FEW, endsAt, leadText, say, useAfterPlant, useFights, useTurn, useTurnKeys, type Group, type Turn } from "../facts";
import { Field, FinishBar, Fit, RoundDots, Seg, Sites, cx, useFocus, useLab, useRem } from "../kit";
import { Briefing, LinkTo, NoRounds, Slide, useShow, type Chapter } from "./frame";
import { LETTER, RoundStrip, StandMap, asButton, plus } from "./layers";

export function MidRound() {
  const { side, M } = usePlaycall();
  const { pool } = useRounds();
  const focus = useFocus("turn");
  const att = side === "att";
  const first = useTurn("won");
  const splits = useSplits();
  const plant = useAfterPlant();
  const turns = useTurns();
  const mix = M.mix(pool);
  const [a, b] = [...M.sites].sort((p, q) => mix.by[q] - mix.by[p]);
  if (!pool.length) return <NoRounds name="First fight" question="What happens after the first fight?" />;
  const chapters: Chapter[] = [];
  if (first.yes?.rs.length) chapters.push({ key: "won", name: "Fight won", short: `Win ${say(first.yes.won)}`, view: <AfterFight won /> });
  if (first.no?.rs.length) chapters.push({ key: "lost", name: "Fight lost", short: `Win ${say(first.no.won)}`, view: <AfterFight won={false} /> });
  if (turns.length) chapters.push({ key: "turn", name: turns[0].words.name, short: `Win ${say(turns[0].yes.won)}`, view: <Fork list={turns} focus={focus} /> });
  if (splits)
    chapters.push({
      key: "split",
      name: `${a} or ${b}`,
      short:
        splits.part === null ? `Not before ${clock(splits.lean[splits.lean.length - 1].t)}` : splits.part ? `From ${clock(splits.part)}` : "From the start",
      view: <Split s={splits} />,
    });
  if (plant.length) {
    const all = plant.flatMap((p) => p.rs);
    chapters.push({
      key: "plant",
      name: "After the plant",
      short: `${att ? "Hold" : "Take back"} ${say([all.filter((r) => r.w).length, all.length])}`,
      view: <AfterPlant />,
    });
  }
  if (!chapters.length) {
    const g: Group = { title: "These rounds", means: "Won", rs: pool, hit: (r) => !!r.w, at: () => 30 };
    const view = (
      <Slide question="What happens after the first fight?" answer="None of these rounds had one before the plant.">
        <RoundStrip g={g} />
      </Slide>
    );
    chapters.push({ key: "none", name: "Rounds", short: plural(pool.length, "round"), view });
  }
  const start = focus && (chapters.some((c) => c.key === focus) ? focus : turns.some((t) => t.key === focus) ? "turn" : null);
  return <Briefing chapters={chapters} start={start} />;
}

// ---------------------------------------------------------------- 1 and 2. after the first fight
const FRAMES = [0, 5, 15];
function AfterFight({ won }: { won: boolean }) {
  const { M, side, frames } = usePlaycall();
  const { zones } = useFights();
  const { go } = useLab();
  const show = useShow();
  const [zone, setZone] = useState("all");
  const turn = useTurn("won", zone);
  const h = (won ? turn.yes : turn.no)!;
  const att = side === "att";
  const T = M.them.name;
  const at = h.at;
  const seconds = useMemo(() => FRAMES.map((d) => (d ? plus(at, d) : at)), [at]);
  const n = h.rs.length;
  const where = zone === "all" ? "" : zone === "Mid" ? " in Mid" : ` at ${zone}`;
  const names = [won ? `${T} win the fight` : `${T} lose the fight`, `${FRAMES[1]} seconds later`, `${FRAMES[2]} seconds later`];
  const elsewhere = h.switched.length;
  const answer = !n
    ? "It has not happened there."
    : n < FEW
      ? `Only ${plural(n, "round")}. They win ${h.won[0]}.`
      : won
        ? `They win ${say(h.won)} rounds${att ? ` and plant ${leadText(h.mix.by).replace(/, rarely.*/, "")}` : ""}.`
        : `They win ${say(h.won)}${att && elsewhere >= h.stayed.length ? `, and plant away from the fight in ${elsewhere}` : ""}.`;
  const mover = h.movers[0];
  return (
    <Slide
      question={won ? `What happens when they win the first fight${where}?` : `And when they lose it${where}?`}
      answer={answer}
      tools={
        <Seg
          label="Where the fight was"
          value={zone}
          on={setZone}
          options={[["all", "Anywhere"], ...M.zones.filter((z) => zones.some((q) => q.z === z)).map((z) => [z, z] as const)]}
        />
      }
      note={mover && n >= FEW ? `${mover.name} changes area most often, in ${say([mover.n, n])}.` : n < FEW ? "Everyone 5 seconds after the fight." : ""}
      link={<LinkTo onClick={() => go("overview", att ? `finish:${h.top}` : null)}>{att ? `Everything at ${h.top}` : "Where teams attack them"}</LinkTo>}
      rounds={{ title: `${names[0]}${where}`, means: h.means, rs: h.rs, hit: h.hit, at }}
    >
      {n < FEW ? (
        <RoundStrip g={{ title: `${names[0]}${where}`, means: h.means, rs: h.rs, hit: h.hit, at: seconds[1] }} />
      ) : (
        <>
          <div className="b-columns three b-film">
            {FRAMES.map((d, i) => (
              <div key={d}>
                <h2>{names[i]}</h2>
                <Fit>
                  {(w, hh) =>
                    i === 0 ? (
                      <Field w={w} h={hh} box={frames.full} siteSize={0}>
                        <Sites size={LETTER} />
                        <FightDots rs={h.rs} />
                      </Field>
                    ) : (
                      <StandMap rs={h.rs} at={seconds[i]} span={0} who={OWN} w={w} h={hh} box={frames.full}>
                        {/* the way they came since the picture before */}
                        <Moves rs={h.rs} from={seconds[i - 1]} to={seconds[i]} who={OWN} cap={3} min={0.32} />
                      </StandMap>
                    )
                  }
                </Fit>
              </div>
            ))}
          </div>
          <div className="b-ending">
            <h2>{att ? "Where it finishes" : "Where teams plant"}</h2>
            <FinishBar
              tall
              mix={h.mix}
              read={att ? h.top : ""}
              onPick={(z) =>
                show({ title: `${names[0]}${where}, ${z === "no" ? "no plant" : `plant ${z}`}`, means: h.means, rs: h.rs.filter(endsAt(z)), hit: h.hit, at })
              }
            />
          </div>
        </>
      )}
    </Slide>
  );
}
const OWN = () => [0, 1, 2, 3, 4];

/** Where each fight happened, one dot per round. */
function FightDots({ rs }: { rs: Round[] }) {
  const { M } = usePlaycall();
  const s = useScale();
  const rem = useRem();
  return rs.map((r) => {
    const f = M.fight(r);
    return f ? (
      <circle
        key={r.id}
        className="b-spot hit"
        cx={((f.from[0] + f.to[0]) / 2) * 1000}
        cy={((f.from[1] + f.to[1]) / 2) * 1000}
        r={(0.42 * rem) / s}
        data-tip={`${r.pn[f.own]} ${f.won ? "kills" : "dies to"} ${r.pn[f.foe]}|${r.T.games[r.g].opp}, round ${r.rn}, ${clock(f.t)}`}
      />
    ) : null;
  });
}

// ---------------------------------------------------------------- 3. one moment, two ways
/** The question each moment answers, in the words a coach would use. */
const ASK: Record<string, { name: string; ask: string; yes: string; no: string }> = {
  gainMid: { name: "Mid", ask: "What changes when they hold Mid?", yes: "with Mid", no: "without" },
  hitok: { name: "First push", ask: "What if their first push onto a site stalls?", yes: "after a quick plant", no: "when it stalls" },
  up: { name: "Player up or down", ask: "What does one more player change?", yes: "a player up", no: "a player down" },
  spend: { name: "Their utility", ask: "Does a lot of early utility help them?", yes: "with a lot", no: "with little" },
  quiet: { name: "Our utility", ask: "Does it help us to use a lot early?", yes: "when we use little", no: "when we use a lot" },
  noanchor: { name: "First death", ask: "Does it matter where their first player dies?", yes: "when it is away from the sites", no: "when it is on a site" },
};
/** Moments with enough rounds both ways, the ones that change most first. Mid leads when the map has one. */
function useTurns() {
  const keys = useTurnKeys();
  // not every map has a Mid, and some moments exist on one side only
  const known = (k: string) => (keys.includes(k) ? k : "won");
  const [mid, hit, up] = [useTurn(known("gainMid")), useTurn(known("hitok")), useTurn(known("up"))];
  const [spend, quiet, anchor] = [useTurn(known("spend")), useTurn(known("quiet")), useTurn(known("noanchor"))];
  return useMemo(() => {
    const size = (t: Turn) => Math.abs(gap(...t.yes.won, ...t.no!.won).d);
    const list = [mid, hit, up, spend, quiet, anchor].filter((t) => t.key !== "won" && t.yes && t.no && t.yes.rs.length >= FEW && t.no.rs.length >= FEW);
    return list.sort((a, b) => Number(b.key === "gainMid") - Number(a.key === "gainMid") || size(b) - size(a)).slice(0, 3);
  }, [mid, hit, up, spend, quiet, anchor]);
}
function Fork({ list, focus }: { list: Turn[]; focus: string | null }) {
  const { side } = usePlaycall();
  const [key, setKey] = useState(list.find((t) => t.key === focus)?.key ?? list[0].key);
  const t = list.find((x) => x.key === key) ?? list[0];
  const [pick, setPick] = useState<{ half: 0 | 1; z: string | null } | null>(null);
  const halves = [t.yes, t.no!];
  const h = pick && halves[pick.half];
  // a round can be a player up first and a player down later
  const every = [...new Set(halves.flatMap((x) => x.rs))];
  const both = halves[0].rs.length + halves[1].rs.length - every.length;
  const rs = h ? (pick.z ? h.rs.filter(endsAt(pick.z)) : h.rs) : every;
  const name = h ? `${h.title}${pick.z ? `, ${pick.z === "no" ? "no plant" : `plant ${pick.z}`}` : ""}` : t.words.name;
  const at = (r: Round) => t.yes.time.get(r.id) ?? t.no!.time.get(r.id) ?? 20;
  return (
    <Slide
      question={ASK[t.key].ask}
      answer={`They win ${say(t.yes.won)} ${ASK[t.key].yes}, ${say(t.no!.won)} ${ASK[t.key].no}.`}
      tools={
        list.length > 1 && (
          <Seg
            label="Which moment"
            value={t.key}
            on={(k) => {
              setKey(k);
              setPick(null);
            }}
            options={list.map((x) => [x.key, ASK[x.key].name] as const)}
          />
        )
      }
      note={
        h
          ? `${name}: ${plural(rs.length, "round")}, ${rs.filter((r) => r.w).length} won.`
          : `${t.yes.tilt && side === "att" ? `${t.yes.tilt.k} of their ${t.yes.tilt.n} ${t.yes.tilt.z} plants come ${ASK[t.key].yes}. ` : ""}The thicker the branch, the more rounds. ${side === "att" ? "Pink: where most of them finish." : "Pink: where most are planted."}${both ? ` ${plural(both, "round")} had both.` : ""}`
      }
      rounds={{ title: name, means: t.yes.means, rs, hit: (r) => !!r.w, at }}
    >
      <Fit>{(w, hh) => <Tree t={t} w={w} h={hh} pick={pick} onPick={setPick} />}</Fit>
    </Slide>
  );
}
/** One moment, the two ways it goes, and where each of them ends. */
function Tree({
  t,
  w,
  h,
  pick,
  onPick,
}: {
  t: Turn;
  w: number;
  h: number;
  pick: { half: 0 | 1; z: string | null } | null;
  onPick: (p: { half: 0 | 1; z: string | null } | null) => void;
}) {
  const rem = useRem();
  const { M } = usePlaycall();
  const halves = [t.yes, t.no!];
  const all = halves[0].rs.length + halves[1].rs.length;
  const [x0, x1, x2] = [13 * rem, w * 0.47, w - 17 * rem];
  const thick = (n: number) => Math.max(1.5, ((h * 0.42) / all) * n);
  const leaves = halves.map((q) => [...Object.entries(q.mix.by).filter(([, n]) => n), ...(q.mix.no ? [["no", q.mix.no] as [string, number]] : [])]);
  const total = leaves[0].length + leaves[1].length;
  const row = Math.min(4.25 * rem, h / (total + 0.7));
  const top = (h - row * (total + 0.7)) / 2;
  const yOf = (half: number, i: number) => top + row * ((half ? leaves[0].length + 0.7 : 0) + i + 0.5);
  const mids = leaves.map((l, half) => mean(l.map((_, i) => yOf(half, i))));
  const root = h / 2;
  const curve = (xa: number, ya: number, xb: number, yb: number) => {
    const m = (xa + xb) / 2;
    return `M${xa} ${ya}C${m} ${ya} ${m} ${yb} ${xb} ${yb}`;
  };
  const on = (half: number, z: string | null) => !pick || (pick.half === half && (pick.z === null || z === null || pick.z === z));
  const act = (half: 0 | 1, z: string | null, label: string) => asButton(() => onPick(pick?.half === half && pick.z === z ? null : { half, z }), label);
  // both branches leave the root side by side, as thick as the rounds in them
  const starts = [root - thick(halves[1].rs.length) / 2, root + thick(halves[0].rs.length) / 2];
  const words = t.words.name.split(/(?<=\S{4,}) (?=\S+( \S+)?$)/).filter(Boolean);
  return (
    <svg width={w} height={h} className="b-tree">
      <text x={0} y={root - 0.4 * rem} className="name">
        {t.words.name.length > 16 ? words[0] : t.words.name}
      </text>
      <text x={0} y={root + 1.1 * rem}>
        {plural(new Set(halves.flatMap((q) => q.rs)).size, "round")}
      </text>
      {halves.map((q, i) => {
        const half = i as 0 | 1;
        let from = mids[i] - thick(q.rs.length) / 2;
        const best = M.topSite(q.mix);
        return (
          <g key={q.key}>
            <path d={curve(x0, starts[i], x1 - 7.25 * rem, mids[i])} strokeWidth={thick(q.rs.length)} className={cx("limb", on(half, null) && "on")} />
            {leaves[i].map(([z, n], k) => {
              const y0 = from + thick(n) / 2;
              from += thick(n);
              const y = yOf(i, k);
              const rs = q.rs.filter(endsAt(z));
              return (
                <g
                  key={z}
                  className={cx("leaf", (pick?.z ? on(half, z) : z === best) && "best", !on(half, z) && "dim")}
                  {...act(half, z, `${q.title}, ${z === "no" ? "no plant" : `plant ${z}`}, ${n}`)}
                >
                  <path d={curve(x1 + 7.25 * rem, y0, x2, y)} strokeWidth={thick(n)} />
                  <rect x={x2} y={y - row / 2} width={17 * rem} height={row} fill="transparent" />
                  <text x={x2 + 0.875 * rem} y={y} dy=".34em">
                    <tspan className="name">{z === "no" ? "No plant" : `Plant ${z}`}</tspan>
                    <tspan dx={0.6 * rem}>{n}</tspan>
                    <tspan dx={0.6 * rem}>{`won ${rs.filter((r) => r.w).length}`}</tspan>
                  </text>
                </g>
              );
            })}
            <g className={cx("knot", !on(half, null) && "dim")} {...act(half, null, `${q.title}, ${q.rs.length} rounds`)}>
              <rect
                x={x1 - 7.25 * rem}
                y={mids[i] - Math.max(2.25 * rem, thick(q.rs.length) / 2)}
                width={14.5 * rem}
                height={Math.max(4.5 * rem, thick(q.rs.length))}
              />
              <text x={x1} y={mids[i] - 0.3 * rem} textAnchor="middle" className="name">
                {q.title}
              </text>
              <text x={x1} y={mids[i] + 1.1 * rem} textAnchor="middle">
                {plural(q.rs.length, "round")}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------- 4. same start, two endings
interface Splits {
  a: string;
  b: string;
  A: Round[];
  B: Round[];
  /** how many more of their players are on the side the round ends at, second by second */
  lean: { t: number; d: number }[];
  part: number | null;
  /** the second it shows most */
  most: number;
}
const LOOKS = [5, 15, 25, 35];
/** Rounds that end at the two busiest sites, and the second from which one more player is already on the right side. */
function useSplits(): Splits | null {
  const { M, side } = usePlaycall();
  const { pool } = useRounds();
  return useMemo(() => {
    const mix = M.mix(pool);
    const [a, b] = [...M.sites].sort((p, q) => mix.by[q] - mix.by[p]);
    const [A, B] = [pool.filter((r) => r.site === a), pool.filter((r) => r.site === b)];
    if (A.length < FEW || B.length < FEW) return null;
    const near = side === "att" ? M.near : M.nearDef;
    const lean: { t: number; d: number }[] = [];
    for (let t = 0; t <= 45; t += 2.5) {
      const [x, y] = [A, B].map((rs) => rs.filter((r) => M.live(r, t)));
      if (Math.min(x.length, y.length) < 5) break;
      const at = (rs: Round[], z: string) => mean(rs.map((r) => near(r, t, z)));
      lean.push({ t, d: (at(x, a) - at(y, a) + (at(y, b) - at(x, b))) / 2 });
    }
    const i = lean.findIndex((_, k) => lean.slice(k, k + 3).every((p) => p.d >= 1) && k + 1 < lean.length);
    return { a, b, A, B, lean, part: i < 0 ? null : lean[0].d >= 0.6 ? 0 : lean[i].t, most: greatest(lean, (p) => p.d)!.t };
  }, [M, side, pool]);
}
function Split({ s }: { s: Splits }) {
  const { side, frames } = usePlaycall();
  const { go } = useLab();
  const att = side === "att";
  // when the sides already differ at the start, the clearest second says more than the first
  const mark = s.part || s.most;
  const nearest = LOOKS.reduce((best, t, k) => (Math.abs(t - mark) < Math.abs(LOOKS[best] - mark) ? k : best), 0);
  // the maps move along so that one of them shows exactly that second
  const looks = LOOKS.map((t) => t + mark - LOOKS[nearest]);
  const [i, setI] = useState(nearest);
  const show = useShow();
  return (
    <Slide
      question={att ? `When do ${s.a} and ${s.b} rounds look different?` : `When does the team shift to the right site, ${s.a} or ${s.b}?`}
      answer={
        s.part === null
          ? `Not before ${clock(s.lean[s.lean.length - 1].t)}. ${att ? "Until then they stand much the same" : "One player may go sooner, the rest hold"}.`
          : s.part
            ? `At ${clock(s.part)}. Before that they look much the same.`
            : `From the start, and most at ${clock(s.most)}.`
      }
      note={
        att ? `Pink: more often there in ${s.a} rounds. White: in ${s.b} rounds.` : `Where they stand. Pink: when ${s.a} is attacked. White: when ${s.b} is.`
      }
      link={att && <LinkTo onClick={() => go("signs")}>Signs that give it away</LinkTo>}
    >
      <div className="b-columns b-looks" role="group" aria-label="Moments">
        {looks.map((t, k) => (
          <button key={t} aria-pressed={k === i} onClick={() => setI(k)} className={cx(k === i && "big")}>
            <h2>{clock(t)}</h2>
            <Fit>{(w, h) => <Difference s={s} t={t} w={w} h={h} box={frames.full} />}</Fit>
          </button>
        ))}
      </div>
      <div className="b-lean">
        <div className="b-which">
          {[
            [s.a, s.A, "a"],
            [s.b, s.B, "b"],
          ].map(([z, rs, c]) => (
            <button
              key={z as string}
              className={c as string}
              onClick={() => show({ title: `Rounds that finish at ${z}`, means: "Won", rs: rs as Round[], hit: (r) => !!r.w, at: () => looks[i] })}
            >
              {z as string} rounds, {(rs as Round[]).length}
            </button>
          ))}
        </div>
        <Fit>{(w, h) => <LeanLine s={s} mark={mark} looks={looks} now={looks[i]} w={w} h={h} />}</Fit>
      </div>
    </Slide>
  );
}
function Difference({ s, t, w, h, box }: { s: Splits; t: number; w: number; h: number; box: Box }) {
  const { H } = usePlaycall();
  const heat = useMemo((): HeatLayer => {
    const [a, b] = [s.A, s.B].map((rs) => H.density(H.points(rs, t), 2.8));
    return { a, b, less: "#ffffff" };
  }, [H, s, t]);
  return (
    <Field w={w} h={h} box={box} heat={heat} siteSize={0}>
      <Sites size={LETTER} />
    </Field>
  );
}
/** How many more players already are on the side where the round will end. */
function LeanLine({ s, mark, looks, now, w, h }: { s: Splits; mark: number; looks: number[]; now: number; w: number; h: number }) {
  const rem = useRem();
  const [left, right] = [2.5 * rem, w - 1.5 * rem];
  const end = s.lean[s.lean.length - 1].t;
  const x = scaleLinear([0, end], [left, right]);
  const y = scaleLinear([Math.min(0, ...s.lean.map((p) => p.d)), Math.max(2, ...s.lean.map((p) => p.d))], [h - 1.75 * rem, 2.25 * rem]);
  const at = s.lean.find((p) => p.t === mark)!;
  const d = line<Splits["lean"][number]>()
    .x((p) => x(p.t))
    .y((p) => y(p.d))
    .curve(curveMonotoneX)(s.lean);
  return (
    <svg width={w} height={h} className="b-lean-line">
      {[0, 1, 2].map((v) => (
        <g key={v}>
          <line x1={left} x2={right} y1={y(v)} y2={y(v)} className="b-grid" />
          <text x={left - 0.75 * rem} y={y(v)} dy=".34em" textAnchor="end">
            {v ? `+${v}` : 0}
          </text>
        </g>
      ))}
      {looks
        .filter((t) => t <= end)
        .map((t) => (
          <text key={t} x={x(t)} y={h - 0.25 * rem} textAnchor="middle" className={cx(t === now && "now")}>
            {clock(t)}
          </text>
        ))}
      <path d={d ?? ""} />
      <circle cx={x(mark)} cy={y(at.d)} r={0.4 * rem} />
      <text x={left} y={0.875 * rem}>
        Extra players on the side where the round finishes
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------- 5. after the plant
const SETTLE = 5;
function AfterPlant() {
  const { M, side } = usePlaycall();
  const list = useAfterPlant();
  const show = useShow();
  const att = side === "att";
  const all = list.flatMap((p) => p.rs);
  const [k, n] = [all.filter((r) => r.w).length, all.length];
  const group = (z: string, rs: Round[]): Group => ({
    title: att ? `Holding ${z} after the plant` : `Taking ${z} back`,
    means: `${M.them.name} win the round`,
    rs,
    hit: (r) => !!r.w,
    at: (r) => r.pt ?? 30,
  });
  const best = [...list].filter((p) => p.rs.length >= FEW).sort((a, b) => b.won[0] / b.won[1] - a.won[0] / a.won[1]);
  return (
    <Slide
      question={att ? "Do they hold it after the plant?" : "Do they take it back after the plant?"}
      answer={`${say([k, n])} times${best[1] ? `, and ${say(best[0].won)} at ${best[0].z}` : ""}.`}
      note={`Each dot is one of their players ${SETTLE} s after the plant. Pink: rounds they won.`}
      rounds={{ ...group("a site", all), title: att ? "After the plant" : "After a plant against them" }}
    >
      <div className={cx("b-columns b-plants", list.length === 2 && "two", list.length === 3 && "three")}>
        {list.map((p) => (
          <div key={p.z}>
            <h2>
              {att ? "Hold" : "Take back"} {p.z} <span>{say(p.won)}</span>
            </h2>
            <button className="b-as-map" onClick={() => show(group(p.z, p.rs))} aria-label={`Show the rounds at ${p.z}`} data-tip="Show these rounds">
              <Fit>{(w, h) => <SiteMap z={p.z} rs={p.rs} w={w} h={h} />}</Fit>
            </button>
            <RoundDots g={group(p.z, p.rs)} onPick={(r) => show(group(p.z, [r, ...p.rs.filter((q) => q !== r)]))} />
          </div>
        ))}
      </div>
    </Slide>
  );
}
/** One site up close, with everybody of the scouted team who is still alive. */
function SiteMap({ z, rs, w, h }: { z: string; rs: Round[]; w: number; h: number }) {
  const { M, H, side } = usePlaycall();
  const [u, v] = [
    median(rs.map((r) => r.puv?.[0])) ?? M.map.sites.find((s) => s.name === z)!.u,
    median(rs.map((r) => r.puv?.[1])) ?? M.map.sites.find((s) => s.name === z)!.v,
  ];
  const points = useMemo(() => H.points(rs, (r) => (r.pt ?? 0) + SETTLE).sort((a, b) => a.r.w - b.r.w), [H, rs]);
  // whoever takes a site back comes from further away, so the picture reaches further and leans to where they are
  const size = side === "att" ? 400 : 540;
  const lean = side === "att" ? 0 : 0.5;
  const x = u + lean * ((median(points.map((p) => p.u)) ?? u) - u);
  const y = v + lean * ((median(points.map((p) => p.v)) ?? v) - v);
  const k = size / Math.min(w, h);
  const box: Box = [x * 1000 - (w * k) / 2, y * 1000 - (h * k) / 2, w * k, h * k];
  return (
    <Field w={w} h={h} box={box} siteSize={0}>
      <Sites size={LETTER} />
      <PlantDots points={points} />
      <Spike u={u} v={v} size={0.7} tip="Where the spike usually goes down" />
    </Field>
  );
}
function PlantDots({ points }: { points: { u: number; v: number; j: number; r: Round }[] }) {
  const s = useScale();
  const rem = useRem();
  return points.map((p) => (
    <circle
      key={`${p.r.id}${p.j}`}
      className={cx("b-spot", !!p.r.w && "hit")}
      cx={p.u * 1000}
      cy={p.v * 1000}
      r={(0.4 * rem) / s}
      data-tip={`${p.r.pn[p.j]}|${p.r.T.games[p.r.g].opp}, round ${p.r.rn}`}
    />
  ));
}
