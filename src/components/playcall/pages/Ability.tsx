"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { clock, count, gap, pct, plural } from "@/lib/playcall/math";
import { abilityName, agentName, KIND_NAME, KIND_ORDER, kindOf } from "@/lib/playcall/names";
import { Field } from "../field";
import { Ability as Icon, cx, Ends, endsAt, endsText, Fit, Range, Row, Seg, useSince, VerdictMark } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { Empty } from "./shared";
import { fromZone } from "./Utility";

/** By this second a throw is early enough to give something away. */
const EARLY = 25;
const STEP = 4;

/** One ability: from where, when, what usually follows, and whether it points at a site. */
export function Ability() {
  const { M, Q, focus, setFocus, open, go, frames, side } = usePlaycall();
  const { pool } = useRounds();
  const { since } = useSince();
  const T = M.them.name;
  const list = useMemo(
    () =>
      count(
        M.casts(pool, (c) => c.own && c.t >= -1),
        (c) => c.a,
      ).filter(([, n]) => n >= 8),
    [M, pool],
  );
  const a = list.find(([x]) => x === focus.ability)?.[0] ?? list[0]?.[0];
  const [from, setFrom] = useState({ ability: "", zone: "all" });
  const zone = from.ability === a ? from.zone : "all";
  const study = useMemo(() => (a ? Q.castStudy(pool, a, zone) : null), [Q, pool, a, zone]);
  const all = useMemo(() => (a ? M.casts(pool, (c) => c.own && c.a === a && c.t >= -1) : []), [M, pool, a]);
  if (!a || !study) return <Empty>No ability is used often enough under these filters.</Empty>;
  const cs = all.filter((c) => (c.r.pt === null || c.t < c.r.pt) && (zone === "all" || M.floor.zoneAt(c.u, c.v) === zone));
  const rs = [...new Set(cs.filter((c) => c.t <= EARLY).map((c) => c.r))];
  const agent = M.abilityAgent(a);
  const without = pool.filter((r) => !rs.includes(r) && r.ag.slice(0, 5).includes(agent));
  const mix = M.mix(rs);
  const rest = M.mix(without);
  const z = M.topSite(mix);
  const j = Q.judge(rs, endsAt(z), Q.share(pool, z), pool);
  const apart = gap(mix.by[z], mix.n, rest.by[z], rest.n).clear;
  const zones = count(all, (c) => M.floor.zoneAt(c.u, c.v));
  const bins = Array.from({ length: 24 }, (_, i) => cs.filter((c) => c.t >= i * STEP && c.t < (i + 1) * STEP));
  const top = Math.max(1, ...bins.map((b) => b.length));
  const limit = clock(EARLY);
  const where = zone === "all" ? "" : zone === "Mid" ? " from Mid" : ` from ${zone}`;
  const facts: [string, typeof study.entry][] = [
    [`${T} get a kill`, study.killFor],
    [`${T} lose a player`, study.killAgainst],
    [side === "att" ? "Two reach a site" : "Attackers reach a site", study.entry],
    ["Spike goes down", study.plant],
  ];
  return (
    <div className="ability-page">
      <div className="ability-list">
        {KIND_ORDER.map((k) => {
          const L = list.filter(([x]) => kindOf(x) === k);
          return (
            L.length > 0 && (
              <div key={k}>
                <h3>{KIND_NAME[k]}</h3>
                <div>
                  {L.map(([x, n]) => (
                    <button key={x} className={cx(x === a && "on")} onClick={() => setFocus({ ability: x })}>
                      <Icon a={x} size={34} />
                      <span>
                        {abilityName(x)}
                        <em>
                          {agentName(M.abilityAgent(x))}, {n}
                        </em>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )
          );
        })}
      </div>
      <div className="ability-main">
        <Row justify="space-between">
          <Row gap={14}>
            <Icon a={a} size={54} />
            <div>
              <h1>{abilityName(a)}</h1>
              <p className="small">
                {count(cs, (c) => c.player)
                  .slice(0, 2)
                  .map((w) => w.join(" "))
                  .join(", ")}{" "}
                casts.{" "}
                <Link className="link" href="/utility/league">
                  Against the league
                </Link>
              </p>
            </div>
          </Row>
          <Seg
            label="Cast from"
            value={zone}
            on={(q) => setFrom({ ability: a, zone: q })}
            options={[["all", "Anywhere"], ...M.zones.filter((q) => zones.some(([k, n]) => k === q && n >= 3)).map((q) => [q, fromZone(q)] as const)]}
          />
        </Row>
        <Fit>
          {(w, h) => (
            <Field
              w={w}
              h={h}
              box={frames.full}
              heat={{ points: cs, sigma: 1.7 }}
              labels={count(cs, (c) => M.names[M.floor.calloutAt(c.u, c.v)])
                .slice(0, 3)
                .map(([n]) => n)}
            >
              {cs.map((c, i) => (
                <circle
                  key={i}
                  cx={c.u * 1000}
                  cy={c.v * 1000}
                  r="5"
                  fill="#fff"
                  opacity=".75"
                  style={{ cursor: "pointer" }}
                  onClick={() => go("/round", { round: { id: c.r.id, t: Math.max(0, c.t - 2) } })}
                  data-tip={`${c.player}, ${clock(c.t)}|${M.roundTag(c.r)}${c.r.site ? `, planted ${c.r.site}` : ", no plant"}. Click to watch`}
                />
              ))}
            </Field>
          )}
        </Fit>
        <div className="when">
          <h3>When</h3>
          <div>
            {bins.map((b, i) => (
              <button
                key={i}
                style={{ height: 6 + (50 * b.length) / top }}
                className={b.length ? "" : "z"}
                disabled={!b.length}
                aria-label={`${clock(i * STEP)} to ${clock((i + 1) * STEP)}, ${plural(b.length, "cast")}`}
                data-tip={`${clock(i * STEP)} to ${clock((i + 1) * STEP)}|${plural(b.length, "cast")}`}
                onClick={() =>
                  open({
                    title: `${abilityName(a)} between ${clock(i * STEP)} and ${clock((i + 1) * STEP)}`,
                    sub: `Plants ${z}`,
                    rs: [...new Set(b.map((c) => c.r))],
                    hit: endsAt(z),
                    base: Q.share(pool, z),
                    t: i * STEP,
                  })
                }
              />
            ))}
          </div>
          <p className="mono">
            {["1:40", "1:20", "1:00", "0:40", "0:20"].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </p>
        </div>
      </div>
      <div className="ability-side">
        <h2>
          {j.n < 8
            ? "Too few early casts to read"
            : j.verdict === "held"
              ? `Early${where}, it points to ${z}`
              : apart && j.verdict === "lean"
                ? `Leans ${z}, not proven`
                : "It does not give the site away"}
        </h2>
        <div className="versus">
          <span>By {limit}</span>
          {rs.length ? (
            <Ends
              mix={mix}
              read={j.verdict === "held" ? z : ""}
              h={30}
              onPick={(q) => open({ title: `${abilityName(a)} by ${limit}`, sub: endsText(q), rs, hit: endsAt(q), base: Q.share(pool, q), t: EARLY })}
            />
          ) : (
            <span className="faint">never</span>
          )}
          <span>Not by {limit}</span>
          {without.length ? (
            <Ends
              mix={rest}
              h={18}
              fs={11.5}
              onPick={(q) =>
                open({ title: `${agentName(agent)} played, no ${abilityName(a)} by ${limit}`, sub: endsText(q), rs: without, hit: endsAt(q), t: EARLY })
              }
            />
          ) : (
            <span className="faint">never</span>
          )}
        </div>
        {j.n > 0 && (
          <div className="tests">
            <div className="check">
              <span>Plants {z}</span>
              <Range k={j.k} n={j.n} base={j.base} width={210} />
              <b>
                {j.k}/{j.n}
              </b>
            </div>
            {since && (
              <div className="check">
                <span>{since.label}</span>
                {j.now[1] ? <Range k={j.now[0]} n={j.now[1]} base={j.base} width={210} /> : <i className="faint">none</i>}
                <b>{j.now.join("/")}</b>
              </div>
            )}
          </div>
        )}
        <VerdictMark v={j.verdict} />
        <h3 style={{ marginTop: 10 }}>
          In the {study.span} s after the first cast, {plural(study.n, "round")}
        </h3>
        {study.n ? (
          <div className="afterwards">
            {facts.map(([label, q]) => (
              <Fragment key={label}>
                <span>{label}</span>
                <i role="img" aria-label={label} tabIndex={0} data-tip={`${label}|${q.n} of ${study.n} within ${study.span} s. In matched moments without it ${Math.round(q.without[study.span] * 100)}%`}>
                  <u style={{ width: `${pct(q.n, study.n)}%` }} />
                  <s style={{ left: `${q.without[study.span] * 100}%` }} />
                </i>
                <b>
                  {q.n}
                  <em>/{study.n}</em>
                </b>
              </Fragment>
            ))}
          </div>
        ) : (
          <p className="small">Never cast during these rounds.</p>
        )}
        <p className="alt">
          The white line is the same second of rounds where {agentName(agent)} was alive and had not used it.{" "}
          {facts.some(([, q]) => q.clear)
            ? "A gap means it is thrown when a fight is near. It does not show that it caused the fight."
            : "No clear gap. It does not mark a fight either way."}{" "}
          {T} won {mix.w} of {mix.n} rounds with it by {limit} and {rest.w} of {rest.n} without.
        </p>
        <button
          className="act"
          disabled={!rs.length}
          onClick={() => open({ title: `${abilityName(a)} by ${limit}${where}`, sub: `Plants ${z}`, rs, hit: endsAt(z), base: j.base, t: EARLY })}
        >
          Open {plural(rs.length, "round")}
        </button>
      </div>
    </div>
  );
}
