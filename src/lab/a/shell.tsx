"use client";

/** What the three pages of design A share: one map that never goes away, one panel that explains, one clock under the map. */
import { useEffect, useMemo, type ReactNode } from "react";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { PlayButton } from "@/components/playcall/kit";
import { clock } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { inOrder, type Group } from "../facts";
import { Fit, Icon, KillFeed, ReplayMap, RoundClock, RoundRows, RoundsFilter, Slider, cx, useRem, useReplay, useRoundText, type Player } from "../kit";

/** key: what the marks on the map mean, in one line on the map itself. stage: takes the place of the map and its clock. */
export function Layout({
  map,
  marks,
  clock: bar,
  stage,
  children,
}: {
  map: (w: number, h: number) => ReactNode;
  marks?: string | null;
  clock: ReactNode;
  stage?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="a-page">
      {stage ? (
        <div className="a-stage">{stage}</div>
      ) : (
        <div className="a-map">
          <Fit>{map}</Fit>
          {marks && <p className="a-key">{marks}</p>}
        </div>
      )}
      <aside className="a-panel scroll" aria-live="polite">
        {children}
      </aside>
      {!stage && <div className="a-time">{bar}</div>}
      <div className="a-foot">
        <RoundsFilter up />
      </div>
    </div>
  );
}

/** Escape takes one step back, wherever the reader is. */
export function useEscape(back: (() => void) | null) {
  useEffect(() => {
    if (!back) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector(".lab .pop, .match-panel") && back();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [back]);
}

export const Back = ({ on, children = "Back" }: { on: () => void; children?: ReactNode }) => (
  <button className="a-back" onClick={on}>
    <Icon name="back" />
    {children}
  </button>
);

/** A line that leads somewhere, with what it is about on the right. */
export function Line({ children, note, on, open }: { children: ReactNode; note?: ReactNode; on: () => void; open?: boolean }) {
  return (
    <button className={cx("a-line", open && "open")} onClick={on} aria-expanded={open}>
      <span>{children}</span>
      {note}
      <Icon name={open === undefined ? "right" : "down"} size={0.875} />
    </button>
  );
}

// ---------------------------------------------------------------- the clock
export interface Tick {
  id: string;
  t: number;
  label: string;
  on?: boolean;
  pick: () => void;
}
/** The one clock under the map. It stands for the round, or for the seconds after a moment. */
export function Clock({ p, max, text, steps, ticks = [] }: { p: Player; max: number; text: (t: number) => string; steps: number[]; ticks?: Tick[] }) {
  const rem = useRem();
  // the thumb stops half its width from both ends, and so do the marks
  const left = (t: number) => `calc(7.5px + ${t / max} * (100% - 15px))`;
  // one mark a second, for the best thing that happens then
  const seconds = [...new Set(ticks.map((x) => x.t))].map((t) => ticks.filter((x) => x.t === t));
  return (
    <div className="a-clock">
      <PlayButton p={p} size={2.5 * rem} />
      <div className="rail">
        <Slider value={p.t} max={max} step={1} on={(t) => (p.stop(), p.set(t))} label="Time" />
        {seconds.map((list) => {
          const first = list.find((x) => x.on) ?? list[0];
          return (
            <button
              key={first.t}
              className={cx("tick", list.some((x) => x.on) && "on", first.t > p.t && "later")}
              style={{ left: left(first.t) }}
              onClick={first.pick}
              aria-label={first.label}
              data-tip={`${text(first.t)}|${list.map((x) => x.label).join(". ")}`}
            />
          );
        })}
        {steps.map((t) => (
          <span key={t} style={{ left: left(t), transform: t === max ? "translateX(-100%)" : undefined }}>
            {text(t)}
          </span>
        ))}
      </div>
      <time>{text(p.t)}</time>
    </div>
  );
}
/** The clock runs many times a second. Pictures made from hundreds of positions follow it in steps. */
export const inSteps = (t: number, step: number) => Math.round(t / step) * step;
export const roundTime = (t: number) => clock(t);
export const secondsAfter = (t: number) => (t < 0.5 ? "0 s" : `+${Math.round(t)} s`);

/** The one to light up, if there is just one. */
export const only = (list: string[]) => (list.length === 1 ? list[0] : null);
/** Few rounds are shown as rounds, and the page says so once. */
export const FewRounds = ({ n }: { n: number }) => <p className="soft">{n === 1 ? "Only one round." : `Only ${n} rounds, so here they are one by one.`}</p>;

// ---------------------------------------------------------------- rounds, then one round
/** The rounds behind a finding. */
export function RoundsPanel({ g, back, watch }: { g: Group; back: () => void; watch: (r: Round) => void }) {
  return (
    <>
      <Back on={back} />
      <div>
        <h1>{g.title}</h1>
        <p className="a-under">
          Pick a round to watch it on the map. Filled: {/^They |^Plant |^A |^No /.test(g.means) ? g.means[0].toLowerCase() + g.means.slice(1) : g.means}.
        </p>
      </div>
      <RoundRows g={g} onPick={watch} first={8} />
    </>
  );
}

/** One round on the same map, with the same clock. */
export function Watch({ g, r, on, back }: { g: Group; r: Round; on: (r: Round) => void; back: () => void }) {
  return <Playing key={r.id} g={g} r={r} on={on} back={back} />;
}
function Playing({ g, r, on, back }: { g: Group; r: Round; on: (r: Round) => void; back: () => void }) {
  const p = useReplay(r, Math.max(0, Math.min(g.at(r) - 4, r.dur - 2)));
  const { frames } = usePlaycall();
  const x = useRoundText()(r);
  const list = useMemo(() => inOrder(g), [g]);
  const i = list.findIndex((q) => q.id === r.id);
  useEscape(back);
  return (
    <Layout map={(w, h) => <ReplayMap r={r} t={p.t} w={w} h={h} box={frames.full} />} clock={<RoundClock r={r} p={p} />}>
      <Back on={back} />
      <div>
        <h1>{x.match}</h1>
        <p className="a-under">
          {x.date}, round {x.round}. {x.end}, {x.won}.
        </p>
      </div>
      <KillFeed r={r} t={p.t} onPick={(t) => (p.stop(), p.set(t))} />
      {list.length > 1 && (
        <div className="a-steps">
          <button disabled={i <= 0} onClick={() => on(list[i - 1])}>
            <Icon name="left" /> Previous
          </button>
          <span>
            {i + 1} of {list.length}
          </span>
          <button disabled={i >= list.length - 1} onClick={() => on(list[i + 1])}>
            Next <Icon name="right" />
          </button>
        </div>
      )}
    </Layout>
  );
}
