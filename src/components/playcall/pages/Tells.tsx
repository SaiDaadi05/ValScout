"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { clock, lower, plural } from "@/lib/playcall/math";
import { VERDICT_ORDER, type CuePart } from "@/lib/playcall/cues";
import type { Round } from "@/lib/playcall/model";
import { abilityName, BUYS } from "@/lib/playcall/names";
import { noRead, type Read, type ReadData } from "@/lib/playcall/reads";
import type { MapLeague } from "@/lib/playcall/types";
import { INK3, OPP, OUR } from "../colors";
import { Field, Formation, Moves } from "../field";
import { Ability, Agent, CueIcons, cx, Ends, endsAt, endsText, evidenceOf, Fit, Known, Pick, PlanButton, readSite, Row, useSince, VerdictMark } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { Checks, five, quote, ReadMap, useReadData } from "../ReadMap";
import { useMapLeague } from "../useMapLeague";
import { OperatorTells } from "./operator/Elsewhere";
import { Empty } from "./shared";

/** Every sign we count on this map: what you notice, what follows, and how well it holds. */
export function Tells() {
  const { side, reads, focus, setFocus, R } = usePlaycall();
  const dataOf = useReadData();
  const [building, setBuilding] = useState<CuePart[] | null>(null);
  const att = side === "att";
  const list = reads
    .filter((x) => x.side === side)
    .map((x) => ({ x, d: dataOf(x) }))
    .sort((a, b) => VERDICT_ORDER[a.d.judge.verdict] - VERDICT_ORDER[b.d.judge.verdict] || b.d.judge.rate - a.d.judge.rate);
  const cur = list.find((q) => q.x.id === focus.read) ?? list.find((q) => q.x.id === R.top[side][0]) ?? list[0];
  if (!cur) return <Empty>Too few rounds on this side for any sign to count.</Empty>;
  const groups: [string, typeof list][] = att
    ? [
        ["Callable in the round", list.filter((q) => !q.x.prep)],
        ["Staff notes, recording only", list.filter((q) => q.x.prep)],
      ]
    : [["What we do, and what follows", list]];
  return (
    <div className="tells">
      <div className="tells-list">
        <Row justify="space-between">
          <h1>Tells</h1>
          <Row gap={16}>
            <OperatorTells />
            {att && (
              <button className={cx("link", building && "waiting")} onClick={() => setBuilding(building ? null : cur.x.cue)}>
                {building ? "Close builder" : "Build your own"}
              </button>
            )}
          </Row>
        </Row>
        <div className="tells-rows">
          {groups.map(
            ([label, rows]) =>
              rows.length > 0 && (
                <Fragment key={label}>
                  <h3>{label}</h3>
                  {rows.map(({ x, d }) => (
                    <button
                      key={x.id}
                      className={cx(!building && x === cur.x && "on", ["gone", "old", "none"].includes(d.judge.verdict) && "off")}
                      onClick={() => {
                        setFocus({ read: x.id });
                        setBuilding(null);
                      }}
                    >
                      <span>
                        <b>{x.name}</b>
                        <em>{noRead(d) ? (att ? "No side stands out" : "No different from the rest") : att ? `plant ${x.z}` : lower(x.want)}</em>
                      </span>
                      <span className="tells-count">
                        {d.judge.k}
                        <i>/{d.judge.n}</i>
                      </span>
                      <VerdictMark v={d.judge.verdict} word={false} size={13} />
                    </button>
                  ))}
                </Fragment>
              ),
          )}
        </div>
        <Link className="link" href="/tells/patterns" style={{ alignSelf: "flex-start", fontSize: 13.5 }}>
          The earlier pattern list
        </Link>
      </div>
      {building ? (
        <Builder key="build" cue={building} setCue={setBuilding} />
      ) : att ? (
        <OneTell key={cur.x.id} x={cur.x} d={cur.d} />
      ) : (
        <OneAnswer key={cur.x.id} x={cur.x} d={cur.d} />
      )}
    </div>
  );
}

/** The cue as a chain of what you notice, in order. */
function Chain({ x }: { x: Read }) {
  const { Q } = usePlaycall();
  return (
    <div className="chain">
      {x.cue.map((p, i) => {
        const label = Q.label(p);
        return (
          <Fragment key={i}>
            {i > 0 && <span className="plus">and</span>}
            <div>
              <CueIcons x={{ side: "att", cue: [p] }} size={44} />
              <p>{label.replace(/ (at|by) \d:\d\d$/, "")}</p>
              <span className="mono">{"t" in p ? `${/ by /.test(label) ? "by" : "at"} ${clock(p.t)}` : "any time"}</span>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

function OneTell({ x, d }: { x: Read; d: ReadData }) {
  const { M, Q, V, open, go, calls, frames } = usePlaycall();
  const { pool } = useRounds();
  const { line } = useSince();
  const league = useMapLeague();
  const j = d.judge;
  const none = noRead(d);
  const man = x.cue.find((p): p is Extract<CuePart, { k: "man" }> => p.k === "man");
  const company = useMemo(() => (man ? V.company(d.rs, d.t, man.p) : null), [V, man, d]);
  const thrown = useMemo(
    () =>
      V.thrown(
        d.rs,
        (r) => Math.max(0, d.at(r) - 12),
        (r) => d.at(r) + 8,
      ).slice(0, 4),
    [V, d],
  );
  const usual = useMemo(() => new Map(V.thrown(pool, Math.max(0, d.t - 12), d.t + 8).map((q) => [q.a, q.n / Math.max(1, pool.length)])), [V, pool, d]);
  if (!j.n) return <Empty inline>This cue never came up under these filters.</Empty>;
  const onSite = endsAt(x.z);
  const shifted = (by: number) => {
    const cue = x.cue.map((p) => ("t" in p ? { ...p, t: Math.max(5, p.t + by) } : p));
    const rs = pool.filter((r) => Q.holds(r, cue));
    return rs.length ? `${rs.filter(onSite).length} of ${rs.length}` : "never";
  };
  const wrongWon = d.miss.filter((r) => r.w).length;
  const names = man ? [man.p, company?.near[0]?.[0] ?? ""].filter(Boolean) : [];
  return (
    <>
      <div className="tell-main">
        <Row justify="space-between" align="flex-start">
          <h2 className="tell-name">{x.name}</h2>
          <Row gap={14}>
            <Known k={d.know} />
            {!x.prep && <PlanButton id={x.id} />}
          </Row>
        </Row>
        <Chain x={x} />
        <Fit>
          {(w, h) => (
            <ReadMap x={x} d={d} w={w} h={h} box={frames.full}>
              {names.length > 0 && <Formation rs={d.rs} t={d.at} names={names} r={26} second={false} />}
            </ReadMap>
          )}
        </Fit>
        {thrown.length > 0 && (
          <div className="thrown">
            <span>
              Thrown
              <br />
              around it
            </span>
            {thrown.map((q) => (
              <button
                key={q.a}
                onClick={() => go("/ability", { ability: q.a })}
                data-tip={`${abilityName(q.a)}, mostly ${q.who}|Used within these seconds in ${q.n} of ${j.n} rounds. Normally ${Math.round((usual.get(q.a) ?? 0) * 100)}%`}
              >
                <Ability a={q.a} size={36} />
                <b>{abilityName(q.a)}</b>
                <em>
                  {q.n} of {j.n}, {q.who}
                </em>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="tell-side">
        <div className="then">
          <span className="hero">
            {none ? (
              "No read"
            ) : (
              <>
                {j.k}
                <i> of {j.n}</i>
              </>
            )}
          </span>
          <span className="reading">{none ? `${plural(j.n, "round")}, no side stands out` : `plant ${x.z}, normally ${Math.round(j.base * 100)}%`}</span>
          <Row gap={16}>
            {!none && line(j) && <span className="small">{line(j)}</span>}
            <span className="small">
              {M.them.name} won {d.mix.w} of {j.n}
            </span>
            <VerdictMark v={j.verdict} />
          </Row>
        </div>
        <div className="versus">
          <span>With it</span>
          <Ends mix={d.mix} read={readSite(x, d)} h={30} onPick={(z) => open({ ...evidenceOf(x, d), hit: endsAt(z), sub: endsText(z) })} />
          <span>Always</span>
          <Ends
            mix={M.mix(pool)}
            h={16}
            fs={11.5}
            onPick={(z) => open({ title: "All attack rounds", sub: endsText(z), rs: pool, hit: endsAt(z), base: Q.share(pool, z) })}
          />
        </div>
        {man && company && (
          <div className="company">
            <h3>
              Closest to {man.p} {Q.cueClock(x.cue)}
            </h3>
            {company.near.slice(0, 4).map(([n, rs]) => (
              <button key={n} onClick={() => open({ title: `${x.name}, with ${n}`, sub: x.want, rs, hit: onSite, base: j.base, t: d.at })}>
                <Agent a={M.agentMost(M.them, n)} size={30} color={OPP} />
                <b>{n}</b>
                <span>
                  {rs.length} of {j.n}
                </span>
                <em>
                  {rs.filter(onSite).length} plant {x.z}
                </em>
              </button>
            ))}
            {company.none.length > 0 && (
              <button onClick={() => open({ title: `${x.name}, nobody within 20 m`, sub: x.want, rs: company.none, hit: onSite, base: j.base, t: d.t })}>
                <span className="no-agent" />
                <b>Alone</b>
                <span>
                  {company.none.length} of {j.n}
                </span>
                <em>
                  {company.none.filter(onSite).length} plant {x.z}
                </em>
              </button>
            )}
          </div>
        )}
        <div className="tests">
          <h3>Put to the test. The line is the normal rate</h3>
          <Checks x={x} d={d} league={league} width={210} matchHeight={34} />
          {d.lag[1] !== null && (
            <div className="check">
              <span>Cue to plant</span>
              <Lead x={x} d={d} />
              <b>{Math.round(d.lag[1])} s</b>
            </div>
          )}
        </div>
        <div className="facts">
          {x.cue.some((p) => "t" in p) && (
            <>
              <span>5 s earlier</span>
              <b>{shifted(-5)}</b>
              <span>5 s later</span>
              <b>{shifted(5)}</b>
            </>
          )}
          <span>When wrong</span>
          <button
            className="link"
            onClick={() =>
              open({ ...evidenceOf(x, d), rs: d.miss, hit: (r: Round) => !!r.w, sub: `The read was wrong. ${M.them.name} win the round`, base: 0.5 })
            }
          >
            {plural(d.miss.length, "round")}, {M.them.name} won {wrongWon}
          </button>
        </div>
        {x.alt && <p className="alt">{x.alt}</p>}
        <Row gap={16}>
          <button className="act" onClick={() => open(evidenceOf(x, d))}>
            Open {plural(j.n, "round")}
          </button>
          <button className="link" onClick={() => go("/call-sheet", { read: x.id })}>
            {x.prep ? "Note" : "Call"}: {calls(x.id).say.replace(/\.$/, "")}
          </button>
        </Row>
      </div>
    </>
  );
}

/** Seconds from the cue to the plant, one mark a round: how long we have. */
function Lead({ x, d, width = 210, height = 26 }: { x: Read; d: ReadData; width?: number; height?: number }) {
  const { M } = usePlaycall();
  const X = (s: number) => 5 + ((width - 10) * Math.min(75, s)) / 75;
  const none = noRead(d);
  return (
    <svg width={width} height={height}>
      <line x1="5" x2={width - 5} y1={height - 4} y2={height - 4} stroke="#2A3B57" />
      {[0, 25, 50, 75].map((s) => (
        <line key={s} x1={X(s)} x2={X(s)} y1={height - 4} y2={height} stroke="#6B7F9A" />
      ))}
      {d.rs.flatMap((r) => {
        if (r.pt === null) return [];
        const s = Math.max(0, r.pt - d.at(r));
        const right = r.site === x.z && !none;
        return [
          <line
            key={r.id}
            x1={X(s)}
            x2={X(s)}
            y1={right || none ? 3 : 10}
            y2={height - 5}
            stroke={right ? OPP : INK3}
            strokeWidth="2"
            opacity=".85"
            data-tip={`${M.roundTag(r)}, planted ${r.site}|${Math.round(s)} s after the cue`}
          />,
        ];
      })}
    </svg>
  );
}

/** When we attack: what we do, how their five stand, and how they answer. */
function OneAnswer({ x, d }: { x: Read; d: ReadData }) {
  const { M, H, open, go, calls, frames } = usePlaycall();
  const { line } = useSince();
  const j = d.judge;
  const none = noRead(d);
  const T = M.them.name;
  const [before, after] = useMemo(() => {
    const at = (r: Round) => d.at(r);
    return [H.points(d.rs, at), H.points(d.rs, (r) => at(r) + 15)].map((points) => ({ points, sigma: 2.3 }));
  }, [H, d]);
  const won = d.rs.filter((r) => !r.w).length;
  if (!j.n) return <Empty inline>This never came up under these filters.</Empty>;
  return (
    <>
      <div className="tell-main">
        <Row justify="space-between" align="flex-start">
          <h2 className="tell-name">{x.name}</h2>
          <PlanButton id={x.id} />
        </Row>
        <div className="two">
          <div>
            <h3>{d.fixed ? `${T} at ${clock(d.t)}` : `${T} at that moment`}</h3>
            <Fit>
              {(w, h) => (
                <Field w={w} h={h} box={frames.full} heat={before}>
                  <Moves rs={d.rs} from={d.at} to={(r) => Math.min(d.at(r) + 15, r.dur)} who={five} cap={3} />
                </Field>
              )}
            </Fit>
          </div>
          <div>
            <h3>15 s later</h3>
            <Fit>{(w, h) => <Field w={w} h={h} box={frames.full} heat={after} />}</Fit>
          </div>
        </div>
        <p className="small">Pink is where {T}&apos;s five stand. White arrows show how they shift.</p>
      </div>
      <div className="tell-side">
        <div className="then">
          <span className="hero">
            {none ? (
              "No read"
            ) : (
              <>
                {j.k}
                <i> of {j.n}</i>
              </>
            )}
          </span>
          <span className="reading">{none ? `${plural(j.n, "round")}, no different from the rest` : `${x.want}, otherwise ${Math.round(j.base * 100)}%`}</span>
          <Row gap={16}>
            {line(j) && <span className="small">{line(j)}</span>}
            {!x.wantIsWin && (
              <span className="small">
                Attackers won {won} of {j.n}
              </span>
            )}
            <VerdictMark v={j.verdict} />
          </Row>
        </div>
        <div className="tests">
          <h3>Put to the test. The line is the normal rate</h3>
          <Checks x={x} d={d} width={210} matchHeight={34} />
        </div>
        <div className="versus">
          <span>They plant</span>
          <Ends mix={d.mix} h={28} />
        </div>
        <p className="alt">
          {x.alt && `${x.alt} `}
          {!/Attackers in these rounds/.test(x.alt) && `Attackers in these rounds were the teams ${T} played, not ${M.us.name}.`}
        </p>
        <Row gap={16}>
          <button className="act" onClick={() => open(evidenceOf(x, d))}>
            Open {plural(j.n, "round")}
          </button>
          <button className="link" onClick={() => go("/call-sheet", { read: x.id })}>
            Call: {calls(x.id).say.replace(/\.$/, "")}
          </button>
        </Row>
      </div>
    </>
  );
}

// ---- the builder
type Kind = CuePart["k"];
const KINDS: [Kind, string][] = [
  ["seen", "We see"],
  ["near", "Standing there"],
  ["spot", "Spot taken"],
  ["empty", "Spot empty"],
  ["cast", "Ability"],
  ["fight", "First fight"],
  ["man", "Player"],
  ["buy", "Buy"],
];
const TIMES = [10, 15, 20, 25, 30].map((t) => [t, clock(t)] as const);

/** Put a cue together part by part. Every step shows what it costs in rounds. */
function Builder({ cue, setCue }: { cue: CuePart[]; setCue: (c: CuePart[] | null) => void }) {
  const { M, Q, open, addOwn, reads, frames, R } = usePlaycall();
  const { pool } = useRounds();
  const [name, setName] = useState("");
  const [say, setSay] = useState("");
  const [to, setTo] = useState(R.flex ?? M.us.lineup[0]);
  const d = useMemo((): ReadData => ({ ...Q.tell(cue, pool), rest: null }), [Q, cue, pool]);
  const j = d.judge;
  const own = useMemo(() => ({ side: "att" as const, id: "extra", z: d.z }), [d.z]);
  const league = useMapLeague(cue);
  const abilities = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of M.casts(pool, (q) => q.own && q.t >= 0)) n.set(c.a, (n.get(c.a) ?? 0) + 1);
    return [...n].filter(([, k]) => k >= 5).sort((a, b) => b[1] - a[1]);
  }, [M, pool]);
  const z0 = M.zones[0];
  const site0 = M.names.find((n) => n.startsWith(`${z0} `) && !n.endsWith("Site")) ?? M.names[0];
  const fresh = (k: Kind): CuePart => {
    switch (k) {
      case "near":
        return { k, z: z0, n: 2, t: 20 };
      case "spot":
        return { k, c: [site0], t: 15 };
      case "empty":
        return { k, c: [site0], t: 15 };
      case "cast":
        return { k, a: abilities[0]?.[0] ?? "", z: z0, t: 25 };
      case "fight":
        return { k, z: z0, won: 1 };
      case "man":
        return { k, p: M.them.lineup[0], z: z0, t: 20 };
      case "buy":
        return { k, b: 3 };
      default:
        return { k: "seen", z: z0, n: 1, t: 20 };
    }
  };
  const change = (i: number, patch: Partial<Record<string, unknown>>) => setCue(cue.map((p, k) => (k === i ? ({ ...p, ...patch } as CuePart) : p)));
  const left = cue.map((_, i) => pool.filter((r) => Q.holds(r, cue.slice(0, i + 1))).length);
  const title = cue.map(Q.short).join(", ");
  const zones = M.zones.map((z) => [z, z] as const);
  const callouts = M.names.map((n) => [n, n] as const);
  return (
    <>
      <div className="tell-main">
        <h2 className="tell-name">Build a tell</h2>
        <div className="builder">
          {cue.map((p, i) => (
            <div key={i} className="builder-part">
              <Pick<string>
                value={p.k}
                on={(k) => setCue(cue.map((q, n) => (n === i ? fresh(k as Kind) : q)))}
                options={KINDS.some(([k]) => k === p.k) ? KINDS : [...KINDS, [p.k, Q.label(p)]]}
              />
              {p.k === "cast" && <Pick value={p.a} on={(a) => change(i, { a })} options={abilities.map(([a, n]) => [a, abilityName(a), n] as const)} />}
              {p.k === "man" && <Pick value={p.p} on={(q) => change(i, { p: q })} options={M.them.roster.map((n) => [n, n] as const)} />}
              {"z" in p && p.z && !("c" in p && p.c) && <Pick label="around" value={p.z} on={(z) => change(i, { z })} options={zones} />}
              {"c" in p && p.c && <Pick value={p.c[0]} on={(c) => change(i, { c: [c] })} options={callouts} />}
              {p.k === "fight" && (
                <Pick
                  value={p.won ?? 1}
                  on={(won) => change(i, { won })}
                  options={[
                    [1, "they win"],
                    [0, "they lose"],
                  ]}
                />
              )}
              {(p.k === "seen" || p.k === "near") && (
                <Pick
                  value={p.n}
                  on={(n) => change(i, { n })}
                  options={[
                    [1, "1 or more"],
                    [2, "2 or more"],
                    [3, "3 or more"],
                  ]}
                />
              )}
              {p.k === "buy" && <Pick value={p.b} on={(b) => change(i, { b })} options={BUYS.map((n, k) => [k, n] as const)} />}
              {"t" in p && (
                <Pick label="by" value={p.t} on={(t) => change(i, { t })} options={TIMES.some(([t]) => t === p.t) ? TIMES : [[p.t, clock(p.t)], ...TIMES]} />
              )}
              <span className="builder-left">{plural(left[i], "round")} left</span>
              {cue.length > 1 && (
                <button className="x" onClick={() => setCue(cue.filter((_, k) => k !== i))} aria-label="Remove">
                  ×
                </button>
              )}
            </div>
          ))}
          {cue.length < 4 && (
            <button className="link" style={{ justifySelf: "start" }} onClick={() => setCue([...cue, fresh("cast")])}>
              Add another part
            </button>
          )}
        </div>
        <Fit>{(w, h) => (j.n ? <ReadMap x={own} d={d} w={w} h={h} box={frames.full} /> : <Field w={w} h={h} box={frames.full} />)}</Fit>
      </div>
      <div className="tell-side">
        <div className="then">
          <span className="hero">
            {j.k}
            <i> of {j.n}</i>
          </span>
          <span className="reading">
            plant {d.z}, normally {Math.round(j.base * 100)}%
          </span>
          <VerdictMark v={j.verdict} />
        </div>
        <div className="versus">
          <span>With it</span>
          <Ends mix={d.mix} read={noRead(d) ? "" : d.z} h={30} />
        </div>
        <BuilderChecks z={d.z} d={d} league={league} />
        <Known k={d.know} />
        <p className="alt">
          Every part you add makes luck more likely. In our test on G2&apos;s 2025 Haven rounds, cues that looked good early in the season fell from 71% right
          to 50% later on.
        </p>
        <Row gap={16}>
          <button className="act" disabled={!j.n} onClick={() => open({ title, sub: `Plants ${d.z}`, rs: d.rs, hit: endsAt(d.z), base: j.base, t: d.at })}>
            Open {plural(j.n, "round")}
          </button>
        </Row>
        <div className="make-call">
          <h3>Turn it into a call</h3>
          <input aria-label="Name" placeholder={title} value={name} onChange={(e) => setName(e.target.value)} />
          <input
            aria-label="What we say"
            placeholder={d.know ? `Lean ${d.z}.` : "A staff note, nobody can see this live"}
            value={say}
            onChange={(e) => setSay(e.target.value)}
          />
          <Row gap={14}>
            <Pick label="Caller" value={to} on={setTo} options={M.us.lineup.map((n) => [n, n] as const)} />
            <button
              className="act"
              disabled={!j.n}
              onClick={() => {
                const n = reads.filter((r) => r.own).length + 1;
                addOwn({ id: `own${n}-${j.n}`, name: name || title, cue, z: d.z, say: say || `Lean ${d.z}.`, act: "Our own read, added by staff", to });
                setCue(null);
              }}
            >
              Add to call sheet and plan
            </button>
          </Row>
          {say && (
            <span className="small" style={{ color: OUR }}>
              {quote(say)}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

function BuilderChecks({ z, d, league }: { z: string; d: ReadData; league: MapLeague | null }) {
  const x = useMemo(() => ({ side: "att", id: "extra", z, name: "This cue", want: `They plant ${z}`, isHit: endsAt(z) }) as Read, [z]);
  return (
    <div className="tests">
      <h3>Put to the test</h3>
      <Checks x={x} d={d} league={league} width={210} matchHeight={28} />
    </div>
  );
}
