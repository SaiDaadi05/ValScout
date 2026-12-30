"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { VERDICT_ORDER } from "@/lib/playcall/cues";
import { polyline } from "@/lib/playcall/heat";
import { clock, median } from "@/lib/playcall/math";
import type { CastRow } from "@/lib/playcall/model";
import type { Moves } from "@/lib/playcall/moves";
import { abilityName, inZone } from "@/lib/playcall/names";
import { DEEP, INK, INK2, OPP } from "../colors";
import { Arrow, Field, useScale, Util } from "../field";
import { Ability, cx, Ends, endsAt, endsText, Fit, Row, Seg, useSince, VerdictMark } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { Empty, useStandout } from "./shared";

type Pair = ReturnType<Moves["sequences"]>[number];
type Sort = "now" | "all" | "read";
/** Seconds of the round the lanes cover. */
const SPAN = 45;

/** Two abilities from two players within four seconds, over and over: that is a rehearsed pair. */
export function Utility() {
  const { M, Q, V, side, open, go, frames } = usePlaycall();
  const { pool } = useRounds();
  const { since } = useSince();
  const standout = useStandout();
  const [key, setKey] = useState<string | null>(null);
  const [sorted, setSort] = useState<Sort>("now");
  const [player, setPlayer] = useState<string | null>(null);
  const sort = sorted === "now" && !since ? "all" : sorted;
  const pairs = useMemo(
    () =>
      V.sequences(pool)
        .filter((s) => s.n >= 4)
        .map((s) => {
          const z = M.topSite(s.mix);
          return { ...s, z, now: s.rs.filter((r) => r.recent).length, judge: Q.judge(s.rs, endsAt(z), Q.share(pool, z), pool) };
        }),
    [V, M, Q, pool],
  );
  const list = [...pairs]
    .sort((a, b) =>
      sort === "all"
        ? b.n - a.n
        : sort === "now"
          ? b.now - a.now || b.n - a.n
          : VERDICT_ORDER[a.judge.verdict] - VERDICT_ORDER[b.judge.verdict] || b.judge.rate - a.judge.rate,
    )
    .slice(0, 14);
  const cur = list.find((s) => s.key === key) ?? list[0];
  const luck = useMemo(() => (cur ? V.pairByLuck(pool, cur.a, cur.b) : null), [V, pool, cur?.a, cur?.b]); // eslint-disable-line react-hooks/exhaustive-deps
  const casts = useMemo(() => M.casts(pool, (c) => c.own && c.t >= 0 && c.t <= SPAN), [M, pool]);
  if (!cur || !luck)
    return (
      <Empty>
        Too few rounds under these filters for any pair of abilities to come back.{" "}
        <Link className="link" href="/utility/league">
          Every ability against the league
        </Link>
      </Empty>
    );
  const names = M.them.roster.filter((n) => casts.some((c) => c.player === n));
  const title = `${abilityName(cur.a)}, then ${abilityName(cur.b)}`;
  const read = standout(cur.rs, pool);
  return (
    <div className="utility">
      <div className="utility-list">
        <Row justify="space-between">
          <h1>Which ability follows which</h1>
          <Seg<Sort>
            label="Sort"
            value={sort}
            on={setSort}
            options={[...(since ? [["now", since.label] as const] : []), ["all", "All year"], ["read", "Best read"]]}
          />
        </Row>
        <div className="utility-head">
          <span>Starts</span>
          <span>Follows</span>
          <span>Rounds</span>
          <span>{side === "att" ? "They plant" : "Attackers plant"}</span>
          <span />
        </div>
        <div className="utility-rows">
          {list.map((s) => {
            const x = Math.max(14, s.gap * 14);
            return (
              <button key={s.key} className={cx(s === cur && "on", since && !s.now && "off")} onClick={() => setKey(s.key)}>
                <span className="pair-side">
                  <Ability a={s.a} size={32} />
                  <em>{s.playerA}</em>
                </span>
                <span className="pair-gap">
                  <svg width="70" height="12">
                    <path d={`M2 6H${x}`} stroke={INK2} strokeWidth="1.5" />
                    <path d={`M${x} 2l6 4-6 4z`} fill={INK2} />
                  </svg>
                  <i className="mono">{s.gap.toFixed(1)} s</i>
                </span>
                <span className="pair-side">
                  <Ability a={s.b} size={32} />
                  <em>{s.playerB}</em>
                </span>
                <span className="pair-n">
                  {s.n}
                  {since && <i>{s.now ? `${s.now} ${since.text}` : "old lineup"}</i>}
                </span>
                <Ends mix={s.mix} read={standout(s.rs, pool)} h={20} fs={12} width={260} />
                <VerdictMark v={s.judge.verdict} word={false} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="utility-side">
        <div>
          <h2>{title}</h2>
          <p className="small">
            {cur.playerA} starts around {clock(cur.t)}, {cur.playerB} follows {cur.gap.toFixed(1)} s later.
            {since && (cur.now ? ` ${cur.now} of ${cur.n} rounds ${since.text}.` : ` Not seen ${since.text}, when the lineup changed.`)}
          </p>
        </div>
        <Fit>
          {(w, h) => (
            <Field w={w} h={h} box={frames.near}>
              <Routes pair={cur} />
            </Field>
          )}
        </Fit>
        <Ends
          mix={cur.mix}
          read={read}
          h={28}
          onPick={(z) => open({ title, sub: endsText(z), rs: cur.rs, hit: endsAt(z), base: Q.share(pool, z), t: cur.t })}
        />
        <div className="utility-facts">
          <span>
            <b>
              {cur.judge.k} of {cur.judge.n}
            </b>
            {side === "att" ? "plant" : "plants at"} {cur.z}, normally {Math.round(cur.judge.base * 100)}%
          </span>
          <VerdictMark v={cur.judge.verdict} />
          <span
            className="small"
            tabIndex={0}
            data-tip={`Seen in ${cur.n} rounds|The same casts dealt out over other rounds meet in about ${Math.round(luck.mean)}, rarely more than ${Math.round(luck.high)}`}
          >
            {cur.n > luck.high ? "They follow each other more often than chance timing gives." : "Could be two habits that happen at the same time."}
          </span>
        </div>
        <Lanes casts={casts} names={names} pair={cur} player={player} onPlayer={setPlayer} />
        <Row gap={16}>
          <button
            className="act"
            onClick={() =>
              open({ title, sub: side === "att" ? `Plants ${cur.z}` : `They plant ${cur.z}`, rs: cur.rs, hit: endsAt(cur.z), base: cur.judge.base, t: cur.t })
            }
          >
            Open {cur.n} rounds
          </button>
          {[cur.a, cur.b].map((a) => (
            <button key={a} className="link" onClick={() => go("/ability", { ability: a })}>
              {abilityName(a)} alone
            </button>
          ))}
          <Link className="link" href="/utility/league">
            Every ability against the league
          </Link>
        </Row>
      </div>
    </div>
  );
}

/** Where the pair is used: throws between the same two areas drawn as one route, every single throw as a dot. */
function Routes({ pair }: { pair: Pair }) {
  const { M } = usePlaycall();
  const size = Math.max(18, 11.2 / useScale());
  const groups = new Map<string, Pair["hits"]>();
  for (const q of pair.hits) {
    const k = `${M.floor.zoneAt(q.x.u, q.x.v)}|${M.floor.zoneAt(q.y.u, q.y.v)}`;
    groups.set(k, [...(groups.get(k) ?? []), q]);
  }
  const routes = [...groups.values()]
    .sort((a, b) => b.length - a.length)
    .filter((g) => g.length > 1)
    .slice(0, 4);
  const center = (g: CastRow[]) => ({ u: median(g.map((c) => c.u)) ?? 0, v: median(g.map((c) => c.v)) ?? 0 });
  return (
    <>
      {pair.hits.map((q, i) => (
        <Fragment key={i}>
          <circle
            cx={q.x.u * 1000}
            cy={q.x.v * 1000}
            r="6"
            fill={OPP}
            opacity=".8"
            data-tip={`${abilityName(pair.a)}, ${q.x.player}|${M.roundTag(q.r)}, ${clock(q.x.t)}`}
          />
          <circle
            cx={q.y.u * 1000}
            cy={q.y.v * 1000}
            r="6"
            fill={INK}
            opacity=".8"
            data-tip={`${abilityName(pair.b)}, ${q.y.player}|${q.d.toFixed(1)} s later`}
          />
        </Fragment>
      ))}
      {routes.map((g, i) => {
        const a = center(g.map((q) => q.x));
        const b = center(g.map((q) => q.y));
        // the two pictures would cover each other when both are thrown from one spot
        const end = Math.hypot(a.u - b.u, a.v - b.v) < 0.075 ? { u: a.u + 0.08, v: a.v - 0.02 } : b;
        const tip = `${g.length} of ${pair.n} go this way`;
        return (
          <g key={i}>
            <Arrow
              d={polyline([
                [a.u * 1000, a.v * 1000],
                [end.u * 1000, end.v * 1000],
              ])}
              width={5 + (8 * g.length) / pair.n}
              color={INK}
              opacity={0.9}
            />
            <Util u={a.u} v={a.v} ability={pair.a} r={23} tip={`${abilityName(pair.a)}|${tip}`} />
            <Util u={end.u} v={end.v} ability={pair.b} r={23} color={INK} tip={`${abilityName(pair.b)}|${tip}`} />
            <g transform={`translate(${a.u * 1000 - 26} ${a.v * 1000 - 26})`}>
              <circle r={size * 0.83} fill={DEEP} stroke="#fff" strokeWidth="2.5" />
              <text dy=".36em" textAnchor="middle" fontSize={size} fontWeight="740" fill="#fff">
                {g.length}
              </text>
            </g>
          </g>
        );
      })}
    </>
  );
}

/** Every throw of the first 45 seconds, one lane a player. */
function Lanes({
  casts,
  names,
  pair,
  player,
  onPlayer,
}: {
  casts: CastRow[];
  names: string[];
  pair: Pair;
  player: string | null;
  onPlayer: (n: string | null) => void;
}) {
  const { M } = usePlaycall();
  return (
    <div className="lanes">
      {names.map((n) => (
        <Fragment key={n}>
          <button className={cx(player === n && "on")} onClick={() => onPlayer(player === n ? null : n)}>
            {n}
          </button>
          <Fit style={{ height: 17 }}>
            {(w, h) => (
              <svg width={w} height={h} opacity={player && player !== n ? 0.35 : 1}>
                <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="#1D2D49" />
                {casts
                  .filter((c) => c.player === n)
                  .map((c, i) => {
                    const first = c.a === pair.a && n === pair.playerA;
                    const on = first || (c.a === pair.b && n === pair.playerB);
                    return (
                      <rect
                        key={i}
                        x={(c.t / SPAN) * (w - 4)}
                        y={on ? 1 : 4}
                        width="2.5"
                        height={on ? h - 2 : h - 8}
                        fill={on ? (first ? OPP : INK) : "#4B6187"}
                        opacity={on ? 0.85 : 0.55}
                        data-tip={`${abilityName(c.a)}, ${clock(c.t)}|${M.roundTag(c.r)}`}
                      />
                    );
                  })}
              </svg>
            )}
          </Fit>
        </Fragment>
      ))}
      <span />
      <div className="lanes-axis mono">
        {[0, 10, 20, 30, 40].map((t) => (
          <i key={t} style={{ left: `${(t / SPAN) * 100}%` }}>
            {clock(t)}
          </i>
        ))}
      </div>
    </div>
  );
}

export const fromZone = (z: string) => (z === "Mid" ? "Mid" : z === "Spawn" ? "Spawn" : inZone(z).replace("around", "Around"));
