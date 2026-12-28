"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useMatch } from "@/components/MatchContext";
import { title } from "@/lib/format";
import { EVERY_ROUND } from "@/lib/playcall/engine";
import type { Round, Side } from "@/lib/playcall/model";
import { gap, plural } from "@/lib/playcall/math";
import { shortTeam } from "@/lib/playcall/names";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { DotField, stack, type Dot } from "./Dots";
import { endsAt, FEW, leadText, useCompared, type Compared } from "./facts";
import { useKept } from "./kept";
import { Field, Fit, Icon, InlinePick, OPP, OUR, Sites, Spots, cx, useRem } from "./kit";
import { Hint, Team, Trail, useEscape, Watch, Ways } from "./Side";
import { startName } from "./words";

type View = "league" | "us";

/** The scouted team next to somebody else: a dot is a team of the league, or a round of either team on this map. */
export function Teams() {
  const { M } = usePlaycall();
  const [view, setView] = useKept<View>("view", () => "league");
  const heading = (
    <h1>
      {M.them.name} next to{" "}
      <InlinePick<View>
        label="Next to whom"
        value={view}
        on={setView}
        options={[
          ["league", "the league"],
          ["us", M.us.name],
        ]}
      />
    </h1>
  );
  return view === "league" ? <League heading={heading} /> : <Ours heading={heading} />;
}

// ---------------------------------------------------------------- every team as a dot
function League({ heading }: { heading: React.ReactNode }) {
  const { M } = usePlaycall();
  const { index } = useMatch();
  const list = useCompared();
  const names = useMemo(() => new Map((index?.teams ?? []).map((t) => [t.id, shortTeam(t.name)])), [index]);
  const top = list[0];
  return (
    <div className="league-page">
      <header>
        <div>
          {heading}
          <p className="lead">
          {top ? (
            <>
              What sets them apart most: {top.label[0].toLowerCase() + top.label.slice(1)}, <b>{top.text(top.own)}</b>, {top.rankText}. Every map of the season
              counts.
            </>
          ) : (
            "There are no league numbers for this team."
          )}
        </p>
        </div>
        <span className="dot-key">
          <i style={{ background: OPP, borderColor: OPP }} />
          {M.them.name}
          <i style={{ background: OUR, borderColor: OUR }} />
          {M.us.name}
          <i className="other" />
          Another team
        </span>
      </header>
      <div className="strips">
        {list.map((q) => (
          <Strip key={q.key} q={q} names={names} />
        ))}
      </div>
      <Link className="more" href="/opponent/metrics">
        Every metric
        <Icon name="right" size={0.8} />
      </Link>
    </div>
  );
}

/** One number of every team on a line. Teams that would cover each other move up or down. */
function Strip({ q, names }: { q: Compared; names: Map<string, string> }) {
  const { M } = usePlaycall();
  const rem = useRem();
  return (
    <div className="strip">
      <span data-tip={q.about ? `${q.label}|${q.about}` : undefined}>{q.label}</span>
      <Fit style={{ alignSelf: "stretch" }}>
        {(w, h) => {
          const x = (v: number) => rem + ((w - 2 * rem) * (v - q.lo)) / (q.hi - q.lo || 1);
          const own = [
            { id: M.them.id, v: q.own, r: 0.5 * rem, color: OPP, name: M.them.name },
            ...(q.ours === null ? [] : [{ id: M.us.id, v: q.ours, r: 0.5 * rem, color: OUR, name: M.us.name }]),
          ];
          const others = q.values
            .filter((o) => !own.some((k) => k.id === o.id))
            .map((o) => ({ ...o, r: 0.3125 * rem, color: "#5F769C", name: names.get(o.id) ?? "Another team" }));
          const placed: { x: number; y: number; r: number; color: string; name: string; v: number }[] = [];
          for (const o of [...own, ...others]) {
            const room = h / 2 - o.r - 1;
            const free = [0, 1, -1, 2, -2, 3, -3].map((k) => k * 0.36 * rem).filter((y) => Math.abs(y) <= room);
            const y = free.find((d) => !placed.some((p) => Math.hypot(p.x - x(o.v), p.y - d) < p.r + o.r + 1)) ?? 0;
            placed.push({ ...o, x: x(o.v), y });
          }
          return (
            <svg width={w} height={h} role="img" aria-label={`${q.label}: ${M.them.name} ${q.text(q.own)}, ${q.rankText}. Average ${q.text(q.average)}`}>
              <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="#1b2940" strokeWidth="2" />
              <line x1={x(q.average)} x2={x(q.average)} y1="2" y2={h - 2} stroke="#8195b3" strokeWidth="2" data-tip={`Average|${q.text(q.average)}`} />
              {placed.reverse().map((p, i) => (
                <circle key={i} cx={p.x} cy={h / 2 + p.y} r={p.r} fill={p.color} stroke="#070b12" strokeWidth="1.5" data-tip={`${p.name}|${q.text(p.v)}`} />
              ))}
            </svg>
          );
        }}
      </Fit>
      <b>{q.text(q.own)}</b>
      <em>{q.rankText}</em>
    </div>
  );
}

// ---------------------------------------------------------------- the rounds of both teams
type By = "finish" | "start" | "fight" | "result";

function Ours({ heading }: { heading: React.ReactNode }) {
  const { M, side, filter, roundsOf, frames, map } = usePlaycall();
  const { pool } = useRounds();
  const rem = useRem();
  const att = side === "att";
  const [by, setBy] = useKept<By>("by", () => "finish");
  const [who, setWho] = useKept<Side>("who", () => "them");
  const [watch, setWatch] = useState<Round | null>(null);
  useEscape(() => setWatch(null));
  // the matches and opponents of the filter are theirs, so only the buy counts for us
  const ours = useMemo(() => roundsOf("us", att ? 0 : 1, { ...EVERY_ROUND, buy: filter.buy }), [roundsOf, att, filter.buy]);
  const T0 = att ? 20 : 10;
  const later = useCallback((r: Round) => Math.min(T0 + 15, r.pt ?? r.dur, r.dur), [T0]);
  const rounds: Record<Side, Round[]> = { them: pool, us: ours };
  const rows: { key: string; label: string; test: (r: Round) => boolean }[] =
    by === "finish"
      ? [...M.sites, "no"].map((z) => ({ key: z, label: z === "no" ? "No plant" : z, test: endsAt(z) }))
      : by === "start"
        ? [...M.openings].map((o) => ({ key: o.key, label: startName(o.key), test: (r: Round) => r.opening === o.key }))
        : by === "fight"
          ? [
              { key: "won", label: "Won", test: (r) => M.fight(r)?.won === 1 },
              { key: "lost", label: "Lost", test: (r) => M.fight(r)?.won === 0 },
              { key: "none", label: "No early fight", test: (r) => !M.fight(r) },
            ]
          : [
              { key: "won", label: "Won", test: (r) => !!r.w },
              { key: "lost", label: "Lost", test: (r) => !r.w },
            ];
  const options: [By, string][] = [["finish", att ? "Finish" : "Site"], ...(att ? [["start", "Start"] as [By, string]] : []), ["fight", "First fight"], ["result", "Result"]];
  const says = headline(M, by, rounds, rows, att);
  const own = who === "us";
  return (
    <div className={cx("rounds-page", watch && "watching")}>
      <section className="stage-side">
        <Trail both />
        {heading}
        <p className="lead">{ours.length ? says : `${M.us.name} never played ${title(map ?? "")} in this data.`}</p>
        <div className="group-by" role="group" aria-label="Group the rounds by">
          <span>Group by</span>
          {options.map(([b, name]) => (
            <button key={b} aria-pressed={by === b} onClick={() => (setBy(b), setWatch(null))}>
              {name}
            </button>
          ))}
        </div>
        <Fit>
          {(w, h) => {
            const piles = (["them", "us"] as Side[])
              .filter((k) => rounds[k].length)
              .map((k) => ({ key: k, name: M[k].name, rs: rounds[k], rows: rows.map((q) => ({ key: q.key, label: q.label, rs: rounds[k].filter(q.test) })) }));
            if (!piles.length) return null;
            const lay = stack(piles, w, h, rem);
            const dots: Dot[] = lay.rows.flatMap((q) =>
              q.dots.map((d) => ({ ...d, d: lay.pitch * 0.82, tone: q.pile === who ? "say" : "plain", color: q.pile === "us" ? OUR : OPP })),
            );
            return (
              <>
                <DotField w={w} h={h} dots={dots} picked={watch?.id} onPick={(r) => (setWho(r.team), setWatch(r))} />
                {lay.heads.map((q) => (
                  <button
                    key={q.key}
                    className={cx("pile-head", q.key === who && "on")}
                    style={{ transform: `translateY(${q.y}px)` }}
                    aria-pressed={q.key === who}
                    onClick={() => (setWho(q.key), setWatch(null))}
                  >
                    <b>{q.name}</b> {plural(q.n, "round")}
                  </button>
                ))}
                {lay.rows.map((q) => (
                  <span key={q.pile + q.key} className="row-label" style={{ transform: `translateY(${q.y}px)`, lineHeight: `${lay.pitch}px` }}>
                    {q.label}
                    <i style={{ left: q.end }}>{q.dots.length}</i>
                  </span>
                ))}
              </>
            );
          }}
        </Fit>
        <Hint>Pick a team to see its map, or a dot to watch that round.</Hint>
      </section>
      <aside className="map-side">
        {watch ? (
          <Watch key={watch.id} r={watch} start={T0} onClose={() => setWatch(null)} />
        ) : (
          <>
            <h2>
              Where {M[who].name} stand at {att ? "1:20" : "1:30"}
            </h2>
            <Fit>
              {(w, h) => (
                <Field w={w} h={h} box={frames.full} siteSize={0}>
                  {rounds[who].length >= FEW && <Ways rs={rounds[who]} from={T0} to={later} />}
                  <Sites size={1.375} />
                  {rounds[who].length >= FEW ? <Team rs={rounds[who]} t={T0} ours={own} /> : <Spots rs={rounds[who]} at={() => T0} />}
                </Field>
              )}
            </Fit>
          </>
        )}
      </aside>
    </div>
  );
}

/** What the two groups of rounds say next to each other. A gap that could be chance is said as one. */
function headline(M: ReturnType<typeof usePlaycall>["M"], by: By, rounds: Record<Side, Round[]>, rows: { key: string; test: (r: Round) => boolean }[], att: boolean) {
  const [a, b] = [M.them.name, M.us.name];
  if (by === "finish") {
    const at = (rs: Round[]) => leadText(M.mix(rs).by);
    return att ? `${a} finish at ${at(rounds.them)}. ${b} at ${at(rounds.us)}.` : `Attackers plant ${at(rounds.them)} against ${a}, and ${at(rounds.us)} against ${b}.`;
  }
  if (by === "start") {
    const top = (rs: Round[]) => [...rows].filter((q) => q.key !== "over").sort((x, y) => rs.filter(y.test).length - rs.filter(x.test).length)[0];
    const [x, y] = [top(rounds.them), top(rounds.us)];
    const say = (q: { key: string }) => startName(q.key).toLowerCase().replace(/ ([a-c])$/, (s) => s.toUpperCase()).replace("mid", "Mid");
    return x.key === y.key ? `Both start ${say(x)} most often.` : `${a} start ${say(x)} most often. ${b} start ${say(y)}.`;
  }
  const count = (rs: Round[]): [number, number] => {
    const in_ = by === "fight" ? rs.filter((r) => M.fight(r)) : rs;
    return [in_.filter(rows[0].test).length, in_.length];
  };
  const [x, y] = [count(rounds.them), count(rounds.us)];
  const g = gap(...x, ...y);
  const what = by === "fight" ? "win the first fight" : "win the round";
  return `${g.clear ? `${g.d > 0 ? a : b} ${what} more often` : `Both ${what} about as often`}: ${a} ${x[0]} of ${x[1]}, ${b} ${y[0]} of ${y[1]}.`;
}
