import { bin, max } from "d3";
import { useState } from "react";
import { collect, sideOf, sidesOf, where } from "@/lib/operator/tree/collect";
import type { Node } from "@/lib/operator/tree/nodes";
import { formation, moves, summarize } from "@/lib/operator/tree/summary";
import type { Strip } from "@/lib/operator/tree/types";
import type { How } from "@/lib/operator/types";
import { clock, count, day, lower, pct, plural } from "@/lib/playcall/math";
import { abilityName, inZone } from "@/lib/playcall/names";
import { Ability, Agent, Backed, Note, Pair, Proof, Section } from "./bits";
import { go, setFilters, useStore } from "./store";

const Where = ({ n, side }: { n: Node; side: Node }) =>
  n.kind === "team" || n.kind === "map" ? (
    <button
      className="where"
      onClick={(e) => {
        e.stopPropagation();
        go(side.id);
      }}
    >
      {n.kind === "map" ? side.name : where(side)}
    </button>
  ) : null;

export function Brief({ n }: { n: Node }) {
  const team = useStore((s) => s.team);
  const chosen = useStore((s) => s.filters.player);
  const S = summarize(n);
  const found = collect(n, (s) => s.findings, (f) => f.right, () => null, n.kind === "side" ? 4 : 3);
  return (
    <>
      {found.length > 0 ? (
        <Section title={n.kind === "team" ? "Strongest habits" : "What stands out"}>
          {found.map(({ side, x }, i) => (
            <Backed key={side.id + i} id={`find${side.id}${i}`} side={side} right={x.right} wrong={x.wrong}>
              <p>{x.brief}</p>
              <div className="meta">
                <b>
                  {x.k} of {x.n}
                </b>
                <Proof level={x.level} />
                <Where n={n} side={side} />
              </div>
            </Backed>
          ))}
        </Section>
      ) : (
        <Note>{n.kind === "pos" ? `${plural(n.n, "round")} on this spot. Nothing about them repeats often enough to call it a habit.` : "Nothing here repeats often enough to call it a habit. The rounds themselves are in the picture."}</Note>
      )}
      {S.players.length > 0 && (
        <Section title="Who carries it">
          <div className="people">
            {S.players.slice(0, 4).map(([p, k]) => {
              const l = n.rounds.filter((r) => r.player === p);
              return (
                <button key={p} aria-pressed={chosen === p} onClick={() => setFilters({ player: chosen === p ? "all" : p })} title={chosen === p ? "Show everybody again" : `Show only ${p}`}>
                  <span className="faces">
                    {count(l, (r) => r.agent)
                      .slice(0, 3)
                      .map(([a]) => (
                        <Agent key={a} a={a} />
                      ))}
                  </span>
                  <b>{p}</b>
                  <span className="bar">
                    <i style={{ width: `${pct(k, n.n)}%` }} />
                  </span>
                  <em>{k}</em>
                </button>
              );
            })}
          </div>
        </Section>
      )}
      {n.kind === "pos" && <PosFacts n={n} />}
      {n.kind === "side" && n.side!.normal !== null && <Note>{`The other teams have an Operator in ${Math.round(n.side!.normal * 100)}% of ${n.name.toLowerCase()} rounds on ${n.parent!.name}. ${team.name}: ${pct(n.side!.rounds.length, n.side!.per.reduce((q, p) => q + p.known, 0))}%.`}</Note>}
    </>
  );
}
function PosFacts({ n }: { n: Node }) {
  const S = summarize(n);
  const rows: [string, string][] = [];
  if (S.near.length) rows.push(["On its own", `${S.alone.length} of ${S.near.length}`]);
  if (S.mates[0]?.[1] > 1) rows.push(["Closest teammate", `${S.mates[0][0]}, ${S.mates[0][1]} of ${n.n}`]);
  rows.push(["Kills with it", `${S.kills} in ${n.n}`]);
  rows.push(["Carrier dies", `${S.died.length} of ${n.n}`]);
  return (
    <Section title="In these rounds">
      <dl className="facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

const SIGHT = { live: "You can see this in the round", sometimes: "You can sometimes see this", record: "You cannot see this yourself, only the data shows it" };
const EARLY = "before the round";
export function Tells({ n }: { n: Node }) {
  const list = collect(n, (s) => s.tells, (t) => t.right, (t) => t.zone, 5);
  const tried = sidesOf(n).reduce((q, s) => q + s.side!.tried, 0);
  const [back, setBack] = useState<string | null>(null);
  if (!list.length) return <Note>{`No sign gives it away here. ${tried ? `${tried.toLocaleString("en-US")} were tried, none held up.` : "There are too few rounds to look for one."}`}</Note>;
  return (
    <>
      {list.map(({ side, x }, i) => {
        const id = `tell${side.id}${i}${x.cue}`;
        const [bk, bn, bk0, bn0] = x.back;
        return (
          <Backed key={id} id={id} side={side} right={x.right} wrong={x.wrong}>
            <p>
              {x.ability && <Ability a={x.ability} />}
              <b>{x.cue}</b> <span className="arrow">means</span> {x.means}
            </p>
            {back === id ? <Pair a={[bk, bn]} b={[bk0, bn0]} la="When it is so" lb="When it is not" /> : <Pair a={[x.k, x.n]} b={[x.k0, x.n0]} la="With the sign" lb="Without it" />}
            <div className="meta">
              <Proof level={x.level} />
              <Where n={n} side={side} />
              <button
                className="link"
                onClick={(e) => {
                  e.stopPropagation();
                  setBack(back === id ? null : id);
                }}
              >
                {back === id ? "What the sign means" : "The other way around"}
              </button>
            </div>
            <p className="say">{x.response}</p>
            <p className="small">
              {x.when === EARLY && x.sight !== "record" ? "You know this before the round starts." : `${SIGHT[x.sight]}, ${x.when}.`}
            </p>
          </Backed>
        );
      })}
      <Note>{`${tried.toLocaleString("en-US")} signs were tried. With that many, a few look good by chance, so the weak ones are left out.`}</Note>
    </>
  );
}

export function Support({ n }: { n: Node }) {
  const deep = n.kind === "side" || n.kind === "pos";
  const side = deep ? sideOf(n) : null;
  const key = n.kind === "pos" ? n.pos!.zone : "op";
  const group = side?.side!.utility.find((g) => g.key === key) ?? null;
  const rows = group?.rows.filter((r) => r.level !== "thin").concat(group.rows.filter((r) => r.level === "thin")).slice(0, 4) ?? [];
  const four = n.kind === "pos" ? formation(side!.side!, n.rounds) : null;
  const setups = collect(n, (s) => s.setups, (x) => x.rounds, () => null, deep ? 3 : 4);
  const help = summarize(n).help.slice(0, 3);
  const top = four ? (max(four.rows, (r) => Math.max(r.here, r.else)) ?? 1) : 1;
  return (
    <>
      {setups.length > 0 && (
        <Section title="Setups around it">
          {setups.map(({ side: s, x }) => (
            <Backed key={s.id + x.name} id={`set${s.id}${x.name}`} side={s} right={x.rounds}>
              <p>
                <b>{x.name}</b>
              </p>
              <ul className="marks">
                {x.marks.slice(0, 3).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              <div className="meta">
                <b>
                  {x.k} of {x.of}
                </b>
                <span>won {x.won}</span>
                <Proof level={x.level} />
                <Where n={n} side={s} />
              </div>
              {x.weakness && <p className="say">{x.weakness}</p>}
            </Backed>
          ))}
        </Section>
      )}
      {deep && (
        <Section title="Utility with it" more={n.kind === "pos" ? `Operator ${inZone(key)}, against elsewhere` : "against rounds without one"}>
          {rows.length ? (
            rows.map((r) => (
              <Backed key={r.ability + r.zone} id={`util${r.ability}${r.zone}`} side={side!} right={r.right}>
                <p>
                  <Ability a={r.ability} />
                  <b>{abilityName(r.ability)}</b>
                  {r.zone ? ` ${inZone(r.zone)}` : ""}
                  {r.who && <span className="dim">, {r.who}</span>}
                </p>
                <Pair a={r.a} b={r.b} la={n.kind === "pos" ? "Here" : "With it"} lb={n.kind === "pos" ? "Elsewhere" : "Without"} />
                <div className="meta">
                  <Proof level={r.level} />
                  {r.t !== null && <span>usually {r.t < 1 ? "before the barrier drops" : `at ${clock(r.t)}`}</span>}
                </div>
              </Backed>
            ))
          ) : (
            <Note>Too few rounds of both kinds to compare their utility.</Note>
          )}
        </Section>
      )}
      {four && four.a > 1 && four.b > 1 && (
        <Section title="Where the other four stand" more="players at 1:25, on average">
          <div className="four">
            {four.rows.map((r) => (
              <div key={r.z}>
                <span>{r.z === "Mid" ? "Mid" : `Around ${r.z}`}</span>
                <div>
                  <i className="a" style={{ width: `${(100 * r.here) / top}%` }} />
                  <i className="b" style={{ width: `${(100 * r.else) / top}%` }} />
                </div>
                <b>
                  {r.here.toFixed(1)} <em>{r.else.toFixed(1)}</em>
                </b>
              </div>
            ))}
          </div>
          <p className="key">
            <i className="a" /> Operator here, {plural(four.a, "round")} <i className="b" /> elsewhere, {four.b}
          </p>
        </Section>
      )}
      {!deep && !setups.length && <Note>No setup comes back often enough here. Open a side to compare its utility.</Note>}
      {deep && !rows.length && help.length > 0 && (
        <Note>{`Seen near it: ${help.map(([k, c]) => `${abilityName(k.split("|")[0])} from ${k.split("|")[1]} (${c})`).join(", ")}.`}</Note>
      )}
    </>
  );
}

/** Every first fight on the round clock, one dot a round, and what the Operator does in the ten seconds after it. */
export function Moves({ n }: { n: Node }) {
  const M = moves(n.rounds);
  const met = n.rounds.filter((r) => r.contact);
  const deep = n.kind === "side" || n.kind === "pos";
  const side = deep ? sideOf(n) : null;
  const stacks = bin<(typeof met)[number], number>()
    .value((r) => Math.min(99, r.contact!.t))
    .domain([0, 100])
    .thresholds(24)(met);
  const high = max(stacks, (b) => b.length) ?? 1;
  const r = Math.min(4.6, 62 / high / 2);
  const lit = useStore((s) => s.hot);
  return (
    <>
      <Section title="First fight" more={`${met.length} of ${plural(n.n, "round")}`}>
        <svg className="swarm" viewBox="0 0 352 96" role="img" aria-label="First fights over the round clock">
          {[0, 20, 40, 60, 80, 100].map((t) => (
            <g key={t}>
              <line x1={6 + t * 3.4} x2={6 + t * 3.4} y1={6} y2={76} />
              <text x={6 + t * 3.4} y={91} textAnchor={t === 0 ? "start" : t === 100 ? "end" : "middle"}>
                {clock(t)}
              </text>
            </g>
          ))}
          {stacks.flatMap((b) =>
            b.map((o, i) => {
              const id = n.kind === "pos" ? `${n.id}/${o.i}` : null;
              const on = !lit || !id || lit.right.has(id) || lit.wrong.has(id);
              return <circle key={`${o.g}|${o.rn}|${o.i}|${i}`} cx={6 + ((b.x0! + b.x1!) / 2) * 3.4} cy={72 - i * r * 2.15 - r} r={r - 0.4} className={o.contact!.first ? "first" : "hit"} opacity={on ? 1 : 0.2} />;
            }),
          )}
        </svg>
        <p className="key">
          <i className="dot first" /> hits first <i className="dot hit" /> is hit first
        </p>
      </Section>
      <Section title="What it does next" more="10 seconds after the first fight">
        {M.of ? (
          M.rows.map((m) => (
            <Backed key={m.move} id={`move${m.move}`} side={side ?? n} right={side ? m.rounds.map((x) => x.i) : []}>
              <div className="row">
                <span>{m.label}</span>
                <div className="bar">
                  <i className="a" style={{ width: `${pct(m.rounds.length, M.of)}%` }} />
                </div>
                <b>
                  {m.rounds.length} of {M.of}
                </b>
              </div>
            </Backed>
          ))
        ) : (
          <Note>No round here has a clear record of the seconds after the first fight.</Note>
        )}
      </Section>
    </>
  );
}

const LAST = [
  ["any", "Any"],
  ["won", "Won"],
  ["won2", "Won 2 or more"],
  ["lost", "Lost"],
  ["lost2", "Lost 2 or more"],
] as const;
const SAVED = [
  ["any", "Not sure"],
  ["yes", "Lived"],
  ["no", "Lost or none"],
] as const;
const CREDITS = [
  ["any", "Not sure"],
  ["low", "Under 4,700"],
  ["enough", "4,700 to 6,000"],
  ["plenty", "Over 6,000"],
] as const;
const Pick = ({ label, opts, value, on }: { label: string; opts: readonly (readonly [string, string])[]; value: string; on: (v: string) => void }) => (
  <label className="pick">
    <span>{label}</span>
    <select value={value} onChange={(e) => on(e.target.value)}>
      {opts.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  </label>
);
export function Money({ n }: { n: Node }) {
  const team = useStore((s) => s.team);
  const [last, setLast] = useState("any");
  const [saved, setSaved] = useState("any");
  const [credits, setCredits] = useState("any");
  const [other, setOther] = useState<0 | 1>(1);
  const side = n.kind === "side" || n.kind === "pos" ? sideOf(n) : null;
  const s = side ? side.side!.s : other;
  const [k, of, rate, base, dropped] = team.odds[s][`${last}|${saved}|${credits}`];
  const main = team.main ?? "the carrier";
  const strips = team.strips.filter((x) => !n.part || x.map === n.part.map).sort((a, b) => (a.date < b.date ? 1 : -1));
  const show = strips.slice(0, 6);
  return (
    <>
      <Section title="Is there one next round?" more="all maps">
        {!side && (
          <div className="seg small">
            {([1, 0] as const).map((x) => (
              <button key={x} aria-pressed={other === x} onClick={() => setOther(x)}>
                {x ? "Defense" : "Attack"}
              </button>
            ))}
          </div>
        )}
        <div className="picks">
          <Pick label="Round before" opts={LAST} value={last} on={setLast} />
          <Pick label="Their Operator" opts={SAVED} value={saved} on={setSaved} />
          <Pick label={`Credits of ${main}`} opts={CREDITS} value={credits} on={setCredits} />
        </div>
        <div className="odds">
          <b>{Math.round(rate * 100)}%</b>
          <div>
            <div className="bar tall">
              <i className="a" style={{ width: `${rate * 100}%` }} />
              <u style={{ left: `${base * 100}%` }} />
            </div>
            <span>
              {k} of {plural(of, "round")} like this. Usual on {s ? "defense" : "attack"}: {Math.round(base * 100)}%.{dropped ? " Too few for all three, so the last one is left out." : ""}
            </span>
          </div>
        </div>
      </Section>
      {side && side.side!.money.length > 0 && (
        <Section title="When it comes" more={where(side)}>
          {side.side!.money.slice(0, 4).map((m) => (
            <div key={m.label} className="line">
              <p>{m.label}</p>
              <Pair a={m.a} b={m.b} la="Then" lb="Otherwise" />
              <div className="meta">
                <Proof level={m.level} />
              </div>
            </div>
          ))}
        </Section>
      )}
      <Section title="Match by match" more={`last ${show.length} of ${strips.length}`}>
        <div className="strips">
          {show.map((x) => (
            <StripRow key={x.g} x={x} />
          ))}
        </div>
        <p className="key">
          <i className="cell new" /> bought <i className="cell kept" /> carried over <i className="cell gone" /> lost by the end
        </p>
      </Section>
    </>
  );
}
const FRESH: How[] = ["bought", "given", "own", "team", "enemy", "unknown"];
function StripRow({ x }: { x: Strip }) {
  const team = useStore((s) => s.team);
  const byId = useStore((s) => s.byId);
  const part = team.maps.find((m) => m.map === x.map);
  const g = part?.games.findIndex((q) => q.id === x.g) ?? -1;
  return (
    <div>
      <span>
        {x.opp}, {x.map[0].toUpperCase() + x.map.slice(1)} <em>{day(x.date)}</em>
      </span>
      <div>
        {x.cells.map(([rn, s, w, how, gone]) => {
          const r = how ? part?.sides[s].rounds.find((q) => q.g === g && q.rn === rn) : null;
          const id = r ? `t/${x.map}/${s}/${r.pos}/${r.i}` : null;
          const t = `Round ${rn}, ${s ? "defense" : "attack"}, ${w ? "won" : "lost"}${how ? (FRESH.includes(how) ? ", Operator new this round" : ", Operator carried over") : ""}${how && gone ? ", lost by the end" : ""}`;
          return <button key={rn} disabled={!id || !byId.has(id)} onClick={() => id && go(id)} title={t} aria-label={t} className={`${how ? (FRESH.includes(how) ? "new" : "kept") : ""} ${how && gone ? "gone" : ""} ${rn === 13 || rn === 25 ? "half" : ""}`} />;
        })}
      </div>
    </div>
  );
}

const BASIS = { seen: "Worked before", habit: "From their habit", general: "General advice" };
export function Counter({ n }: { n: Node }) {
  const list = collect(n, (s) => s.counters, (c) => [...c.beat, ...c.held], () => null, 3);
  if (!list.length) return <Note>There is no plan here that their rounds support. Below side level, open a position with more rounds.</Note>;
  return (
    <>
      {list.map(({ side, x }) => (
        <Backed key={side.id + x.aim + x.threat} id={`cnt${side.id}${x.aim}`} side={side} right={x.beat} wrong={x.held}>
          <p className="aim">{x.aim}</p>
          <p className="dim">
            Against: {x.threat}. {x.why}
          </p>
          <ul className="answers">
            {x.answers.map((a) => (
              <li key={a.text}>
                {a.text}
                <span className={a.basis}>
                  {BASIS[a.basis]}
                  {a.proof ? `: ${a.proof[0]} of ${a.proof[1]}, against ${a.proof[2]} of ${a.proof[3]}` : ""}
                </span>
              </li>
            ))}
          </ul>
          {x.next && (
            <p className="small">
              Then: {lower(x.next.text)}, {x.next.k} of {x.next.n}.
            </p>
          )}
          <div className="meta">
            <Proof level={x.level} />
            <Where n={n} side={side} />
          </div>
        </Backed>
      ))}
      <Note>Lit rounds are the ones they lost. Hollow marks in the list are rounds in which it held.</Note>
    </>
  );
}
