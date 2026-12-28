"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { linkHorizontal } from "d3";
import { FLOOR, OPP } from "../colors";
import { useScale } from "../field";
import { usePlaycall, useRounds } from "../PlaycallContext";
import type { Round } from "@/lib/playcall/model";
import { gap, plural } from "@/lib/playcall/math";
import { FEW, SPAN, useTurnKeys } from "./facts";
import { useKept } from "./kept";
import { Field, FinishBar, Fit, Icon, InlinePick, Of, RoundDots, RoundRows, Sites, Slider, Spots, cx, useRem, useRoundText } from "./kit";
import { turnOf } from "./words";
import { useBranches, type Branch, type Level } from "./branches";
import { DotField, pile, wonFirst, type Dot } from "./Dots";
import { Hint, TooFew, Trail, useEscape, Watch, Ways } from "./Side";

const FIVE = () => [0, 1, 2, 3, 4];

/** A tree that only grows where it is opened. The rounds travel along the branch that was picked. */
export function MidRound() {
  const { M, focus, go } = usePlaycall();
  const { pool } = useRounds();
  const keys = useTurnKeys();
  const [asked, setTurn] = useKept("turn", () => focus.moment);
  // filters can take a moment away
  const turn = keys.includes(asked) ? asked : (keys[0] ?? "won");
  const B = useBranches(turn);
  const rem = useRem();
  const [path, setPath] = useKept<string[]>("path", () => []);
  const [versus, setVersus] = useState<string | null>(null);
  const [s, setS] = useState(0);
  const [watch, setWatch] = useState<Round | null>(null);

  // ---- every question answered so far, and the one that is open
  const grown = useMemo(() => {
    const cols: { level: Level; picked: Branch | null }[] = [];
    let rs = pool;
    for (let i = 0; i <= path.length; i++) {
      const level = B.level(path.slice(0, i), rs);
      if (!level?.list.length) break;
      const picked = level.list.find((b) => b.key === path[i]) ?? null;
      cols.push({ level, picked });
      if (!picked) break;
      rs = picked.rs;
    }
    return { cols, rs };
  }, [B, path, pool]);
  const { cols, rs } = grown;
  // filters can empty a branch: then the tree stops where it still has rounds
  const real = cols.flatMap((c) => (c.picked ? [c.picked.key] : []));
  const open = cols.at(-1)!;
  const finding = B.finding(real, rs, open?.picked ? null : (open?.level ?? null));
  const steps = cols.flatMap((c) => (c.picked ? [c.picked] : []));
  const siblings = steps.length ? cols[steps.length - 1].level.list.filter((b) => b.key !== steps.at(-1)!.key && b.rs.length >= 3) : [];
  const against = siblings.find((b) => b.key === versus) ?? null;

  const walk = (next: string[]) => {
    setPath(next);
    setVersus(null);
    setWatch(null);
    setS(0);
  };
  useEscape(() => {
    if (watch) setWatch(null);
    else if (against) setVersus(null);
    else if (real.length) walk(real.slice(0, -1));
  });
  const names = keys.map((k) => [k, k === "won" ? "the first fight" : lower(turnOf(k).name)] as const);

  if (!cols.length)
    return (
      <div className="tree-page">
        <Trail />
        <h1>No rounds left</h1>
      </div>
    );
  if (against)
    return (
      <Versus
        a={steps.at(-1)!}
        b={against}
        title={`${B.nameOf(steps)}, or ${lower(against.name ?? against.label)}`}
        s={s}
        setS={setS}
        at={B.at}
        team={B.T}
        back={() => setVersus(null)}
        watch={(r, own) => (own ? setVersus(null) : walk([...real.slice(0, -1), against.key]), setWatch(r))}
      />
    );

  return (
    <div className="rounds-page wide-map">
      <section className="stage-side">
        <Trail steps={steps.map((b) => ({ ...b, label: b.name ?? b.label }))} onRemove={(i) => walk(real.slice(0, i))} />
        <h1>{finding.text}</h1>
        <p className="lead">{finding.lead && <Counts text={finding.lead} />}</p>
        <p className="lead asks">
          What happens after{" "}
          <InlinePick
            label="Moment"
            value={turn}
            options={names}
            on={(k) => {
              setTurn(k);
              walk([]);
            }}
          />
        </p>
        <Fit>
          {(w, h) => {
            const tree = grow(cols, w, h, rem, pool.length);
            const front = tree.nodes.filter((n) => n.front);
            const say = open.picked?.key ?? finding.key;
            const dots: Dot[] = tree.nodes.flatMap((n) =>
              n.dots.map((d) => ({
                ...d,
                d: n.pitch * 0.82,
                tone: !n.front ? "quiet" : n.key === say ? "say" : open.picked ? "quiet" : "plain",
                tip:
                  n.front && (open.picked?.key === n.key || n.rs.length < 3)
                    ? undefined
                    : `${n.name ?? n.label}|${plural(n.rs.length, "round")}. Click to follow them`,
              })),
            );
            const click = (n: Node) => walk([...real.slice(0, n.col), n.key]);
            return (
              <>
                <h2 className="tree-ask" style={{ transform: `translateX(${front[0]?.left ?? 0}px)` }}>
                  {open.level.ask}
                </h2>
                <DotField
                  w={w}
                  h={h}
                  dots={dots}
                  picked={watch?.id}
                  onPick={(r) => {
                    const n = tree.nodes.find((x) => x.rs.includes(r) && x.dots.length)!;
                    if (n.front && (open.picked?.key === n.key || n.rs.length < 3)) setWatch(r);
                    else click(n);
                  }}
                >
                  {tree.links.map((l) => (
                    <path key={l.key} className={cx("tree-link", l.open && "open")} d={l.d} strokeWidth={l.width} />
                  ))}
                  {tree.nodes.map((n) => (
                    <ellipse key={`${n.col}${n.key}`} cx={n.x} cy={n.y} rx={n.Rx} ry={n.R} className={cx("ring", n.open && "open")} onClick={() => click(n)} />
                  ))}
                  <circle cx={tree.root.x} cy={tree.root.y} r={tree.root.R} className="ring open" onClick={() => walk([])} />
                </DotField>
                <button
                  className="node-count"
                  style={{ transform: `translate(${tree.root.x}px, ${tree.root.y}px) translate(-50%, -50%)` }}
                  onClick={() => walk([])}
                  aria-label="Back to all rounds"
                >
                  {pool.length}
                </button>
                {tree.nodes.map((n) => (
                  <button
                    key={`${n.col}${n.key}`}
                    className={cx("node-label", n.front ? "front" : "back", n.open && "open", n.front && open.picked && open.picked.key !== n.key && "quiet")}
                    style={{
                      transform: n.front
                        ? `translate(${n.x + n.Rx + 0.875 * rem}px, ${n.y}px) translateY(-50%)`
                        : `translate(${n.x}px, ${n.y + n.R + 0.3 * rem}px) translateX(-50%)`,
                    }}
                    onClick={() => click(n)}
                    aria-pressed={n.open || open.picked?.key === n.key}
                  >
                    <b>{n.label}</b>
                    <small>
                      {n.front
                        ? `${plural(n.rs.length, "round")}${n.key === "w" || n.key === "l" ? "" : `, ${B.T.length > 12 ? "" : `${B.T} `}won ${n.rs.filter((r) => r.w).length}`}`
                        : n.open
                          ? ""
                          : n.rs.length}
                    </small>
                  </button>
                ))}
                {tree.nodes
                  .filter((n) => n.open)
                  .map((n) => (
                    <button
                      key={`c${n.col}`}
                      className="node-count"
                      style={{ transform: `translate(${n.x}px, ${n.y}px) translate(-50%, -50%)` }}
                      onClick={() => walk(real.slice(0, n.col))}
                      aria-label={`Close ${n.label}`}
                    >
                      {n.rs.length}
                    </button>
                  ))}
              </>
            );
          }}
        </Fit>
        {(open.picked || !real.length) && <Hint>{open.picked ? "Pick a dot to watch that round." : "Pick a branch to follow it."}</Hint>}
      </section>

      <aside className="map-side">
        {watch ? (
          <Watch key={watch.id} r={watch} start={Math.max(0, B.at(watch) - 3)} onClose={() => setWatch(null)} />
        ) : (
          <>
            <h2>
              {steps.length
                ? `${B.nameOf(steps)}, ${plural(rs.length, "round")}`
                : B.fight
                  ? "Where the first fights happen"
                  : `All ${plural(rs.length, "round")}`}
            </h2>
            <After
              rs={rs}
              at={B.at}
              s={s}
              fights={B.fight && steps.length < 2}
              says={open.picked ?? open.level.list.find((b) => b.key === finding.key)}
              onPick={setWatch}
            />
            <Scrub s={s} setS={setS} />
            {rs.length < FEW ? (
              <div className="so-few scroll">
                <TooFew n={rs.length} />
                <RoundRows g={{ rs, hit: (r) => !!r.w, at: B.at }} onPick={setWatch} first={2} />
              </div>
            ) : null}
            <div className="next">
              {siblings.length > 0 && <span className="soft">Compare with</span>}
              {siblings.slice(0, 2).map((b) => (
                <button key={b.key} className="more" onClick={() => setVersus(b.key)}>
                  {b.name ?? b.label}
                </button>
              ))}
              {open.level.list.some((b) => b.key.startsWith("end:")) && (
                <Link className="more" href="/endings">
                  Same start, two endings
                  <Icon name="right" size={0.8} />
                </Link>
              )}
              {!siblings.length && rs.some((r) => r.site) && (
                <button className="more" onClick={() => go("/overview", { finish: M.topSite(M.mix(rs)) })}>
                  {B.att ? "The rounds that finish at" : "The rounds planted at"} {M.topSite(M.mix(rs))}
                  <Icon name="right" size={0.8} />
                </button>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

const lower = (x: string) =>
  /^(They|One|No|In|At|A|Two|Someone|Nobody|Every|It|Others|Planted|Early|Their|Losing|Where|Reaching|Spike|Away|On) ?/.test(x)
    ? x[0].toLowerCase() + x.slice(1)
    : x;

/** Counts stand out, the words around them do not. */
const Counts = ({ text }: { text: string }) => text.split(/(\d+ of \d+)/).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));

/** The team at the moment and in the seconds after it. Right at a first fight, the fights themselves say more. */
function After({
  rs,
  at,
  s,
  fights,
  says,
  onPick,
}: {
  rs: Round[];
  at: (r: Round) => number;
  s: number;
  fights?: boolean;
  says?: Branch;
  onPick?: (r: Round) => void;
}) {
  const { H, M, frames } = usePlaycall();
  const spots = !!fights && s === 0;
  const few = rs.length < FEW;
  const heat = useMemo(
    () => (spots || few ? null : { points: H.points(rs, (r) => Math.min(at(r) + s, r.dur), { who: FIVE }), sigma: 2.6 }),
    [H, rs, at, s, spots, few],
  );
  const end = useCallback((r: Round) => Math.min(at(r) + SPAN, r.pt && r.pt > at(r) ? r.pt : r.dur, r.dur), [at]);
  const text = useRoundText();
  return (
    <Fit>
      {(w, h) => (
        <Field w={w} h={h} box={frames.full} siteSize={0} heat={heat} dim={0.75}>
          {!spots && few && <Spots rs={rs} at={(r) => Math.min(at(r) + s, r.dur)} />}
          {!spots && !few && <Ways rs={rs} from={at} to={end} min={0.4} />}
          {spots &&
            rs.map((r) => {
              const f = M.fight(r);
              const x = text(r);
              return f ? (
                <FightDot
                  key={r.id}
                  u={(f.from[0] + f.to[0]) / 2}
                  v={(f.from[1] + f.to[1]) / 2}
                  won={!!r.w}
                  say={!!says?.rs.includes(r)}
                  tip={`${x.match}, ${x.date}, round ${x.round}|${r.pn[f.won ? f.own : f.foe]} gets the first kill. ${x.won}`}
                  onPick={onPick && (() => onPick(r))}
                />
              ) : null;
            })}
          <g pointerEvents="none">
            <Sites size={1.375} />
          </g>
        </Field>
      )}
    </Fit>
  );
}
function FightDot({ u, v, won, say, tip, onPick }: { u: number; v: number; won: boolean; say: boolean; tip: string; onPick?: () => void }) {
  const r = (0.36 * useRem()) / useScale();
  const ink = say ? OPP : "#A3B5CF";
  return (
    <g transform={`translate(${u * 1000} ${v * 1000})`} className={cx("fight-dot", onPick && "can")} data-tip={tip} onClick={onPick}>
      <circle r={r * 1.8} fill="transparent" />
      <circle r={r} fill={won ? ink : FLOOR} stroke={ink} strokeWidth={r * 0.32} />
    </g>
  );
}
const Scrub = ({ s, setS }: { s: number; setS: (x: number) => void }) => (
  <div className="clock-row scrub">
    <time>{s ? `${s} s later` : "At that moment"}</time>
    <Slider value={s} min={0} max={SPAN} step={1} on={setS} label="Seconds after the moment" />
  </div>
);

/** Two branches next to each other, on the same clock. */
function Versus({
  a,
  b,
  title,
  s,
  setS,
  at,
  team,
  back,
  watch,
}: {
  a: Branch;
  b: Branch;
  title: string;
  s: number;
  setS: (x: number) => void;
  at: (r: Round) => number;
  team: string;
  back: () => void;
  watch: (r: Round, own: boolean) => void;
}) {
  const { M } = usePlaycall();
  const [A, C] = [M.mix(a.rs), M.mix(b.rs)];
  const g = gap(A.w, A.n, C.w, C.n);
  return (
    <div className="versus-page">
      <header>
        <button className="more" onClick={back}>
          <Icon name="back" size={0.9} />
          Back to the tree
        </button>
        <h1>{title}</h1>
        {!["w", "l"].includes(a.key) && (
          <p className="lead">{!g.clear ? `${team} win about as often in both.` : `${team} win more often ${g.d > 0 ? "on the left" : "on the right"}.`}</p>
        )}
      </header>
      {[a, b].map((x, i) => {
        const mix = M.mix(x.rs);
        return (
          <section key={x.key}>
            <h2>
              {x.name ?? x.label}, {plural(x.rs.length, "round")}
            </h2>
            <After rs={x.rs} at={at} s={s} />
            {!x.key.startsWith("end:") && !["w", "l"].includes(x.key) && <FinishBar mix={mix} read={M.topSite(mix)} />}
            <div className="versus-dots">
              <span>
                {team} win <Of k={mix.w} n={mix.n} />
              </span>
              <RoundDots g={{ rs: x.rs, hit: (r) => !!r.w, at }} onPick={(r) => watch(r, !i)} size={0.9} />
            </div>
          </section>
        );
      })}
      <Scrub s={s} setS={setS} />
    </div>
  );
}

// ---------------------------------------------------------------- the shape of the tree
interface Node extends Branch {
  col: number;
  x: number;
  y: number;
  /** half its height and half its width */
  R: number;
  Rx: number;
  /** left edge of the pile */
  left: number;
  pitch: number;
  /** its rounds have moved on to the next question */
  open: boolean;
  front: boolean;
  dots: { r: Round; x: number; y: number }[];
}
function grow(cols: { level: Level; picked: Branch | null }[], w: number, h: number, rem: number, all: number) {
  const last = cols.length - 1;
  /** half the height and half the width of a pile with its ring */
  const size = (n: number, pitch: number, wide = 1): [number, number] => {
    const p = pile(n, wide);
    const R = (Math.max(p.w / wide, p.h) * pitch) / 2;
    return [R + 0.3 * rem, R * wide + 0.3 * rem];
  };
  const small = 0.5 * rem;
  const root = { x: 2.6 * rem, y: h / 2, R: 2.4 * rem };
  const wide = 7.5 * rem;
  const start = 5.4 * rem + last * wide;
  // the open question has its heading above it
  const top = 3 * rem;
  const list = cols[last].level.list;
  const gapFront = 1.25 * rem;
  const words = Math.min(10, Math.max(...list.map((b) => 1.5 + Math.max(b.label.length * 0.55, last && (b.key === "w" || b.key === "l") ? 4.5 : 9)))) * rem;
  const roomX = w - start - 2.5 * rem - words;
  const fit = (wide: number) => {
    let p = 2 * rem;
    const high = () => list.reduce((s, b) => s + Math.max(2 * size(b.rs.length, p, wide)[0], 2.75 * rem), 0) + gapFront * (list.length - 1);
    while (p > 0.6 * rem && (high() > h - top || Math.max(...list.map((b) => 2 * size(b.rs.length, p, wide)[1])) > roomX)) p -= rem / 32;
    return { wide, pitch: p };
  };
  // round piles, unless a low window would make their dots hard to hit: then they grow sideways
  const round = fit(1);
  const { wide: flat, pitch } = round.pitch >= 1.1 * rem ? round : [1.4, 1.8, 2.2].map(fit).reduce((a, b) => (b.pitch > a.pitch + 0.04 * rem ? b : a), round);
  // short trees spread out, long ones keep every open question in view
  const broad = 2 * Math.max(...list.map((b) => size(b.rs.length, pitch, flat)[1]));
  const lead = start + Math.max(2.5 * rem, Math.min(11 * rem, (w - start - broad - words) * 0.55));
  const nodes: Node[] = [];
  cols.forEach(({ level, picked }, c) => {
    const front = c === last;
    const p = front ? pitch : small;
    // its name and its number, or a name of two lines
    const foot = (b: Branch) => (front ? 0 : (b.label.length > 15 ? 4 : 2.75) * rem);
    const least = front ? 2.75 * rem : 0;
    const broadest = front ? flat : 1;
    const sizes = level.list.map((b) => size(b.rs.length, p, broadest).map((R) => (front ? R : Math.max(R, 1.25 * rem))));
    const heights = sizes.map(([R], i) => Math.max(2 * R, least) + foot(level.list[i]));
    const between = front ? gapFront : 0.75 * rem;
    const total = heights.reduce((a, b) => a + b, 0) + between * (heights.length - 1);
    const ceiling = front ? top : 0;
    let y = ceiling + Math.max(0, (h - ceiling - total) / 2);
    const x = front ? lead + Math.max(...sizes.map((q) => q[1])) : 5.4 * rem + c * wide + wide / 2;
    level.list.forEach((b, i) => {
      const cy = y + Math.max(2 * sizes[i][0], least) / 2;
      const isOpen = !front && picked?.key === b.key;
      const shape = pile(b.rs.length, broadest);
      nodes.push({
        ...b,
        col: c,
        x,
        y: cy,
        R: sizes[i][0],
        Rx: sizes[i][1],
        left: x - Math.max(...sizes.map((q) => q[1])),
        pitch: p,
        open: isOpen,
        front,
        dots: isOpen
          ? []
          : wonFirst(b.rs).map((r, n) => ({ r, x: x + (shape.points[n][0] - shape.w / 2) * p, y: cy - (shape.points[n][1] - shape.h / 2) * p })),
      });
      y += heights[i] + between;
    });
  });
  const line = linkHorizontal<unknown, [number, number]>();
  const links = nodes.map((n) => {
    const from = n.col ? nodes.find((q) => q.col === n.col - 1 && q.open)! : root;
    return {
      key: `${n.col}${n.key}`,
      open: n.open,
      width: Math.max(2, (n.rs.length / Math.max(1, all)) * 2.6 * rem),
      d: line({ source: [from.x + from.R, from.y], target: [n.x - n.Rx, n.y] })!,
    };
  });
  return { nodes, links, root };
}
