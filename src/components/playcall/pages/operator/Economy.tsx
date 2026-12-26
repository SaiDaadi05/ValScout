"use client";

import { useMemo, useState } from "react";
import { ANY, priceOn, type Cell, type Credits, type EcoPattern, type Situation, type Streak } from "@/lib/operator/economy";
import type { Entry } from "@/lib/operator/ledger";
import { HOW_NAME, type OpRound } from "@/lib/operator/ownership";
import { day, pct, plural } from "@/lib/playcall/math";
import { title } from "@/lib/format";
import { cx, Pick, Seg } from "../../kit";
import { useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Count, LevelMark, Quiet, Share, useProof } from "./parts";

const credits = (n: number | null) => (n === null ? "?" : n.toLocaleString("en-US"));

/** When they have one: every round of every match, the conditions that go with it, and what to expect next round. */
export function EconomyView() {
  const { M, side } = usePlaycall();
  const { O, B, other, filter } = useOperator();
  const [wide, setWide] = useState(false);
  const [both, setBoth] = useState(true);
  const map = M.map.map;
  const every = useMemo(() => {
    const here = new Set([...B.all, ...other.all].map((o) => o.game?.gid));
    const fits = (g: { patch: string | null; event: string; date: string; gid: string; map: string }) =>
      g.map === map
        ? here.has(g.gid)
        : wide && (filter.patch === "all" || g.patch === filter.patch) && (filter.event === "all" || g.event === filter.event) && (filter.from === "all" || g.date.slice(0, 7) >= filter.from);
    return O.E.entries({ map: wide ? null : map, era: fits });
  }, [O, B, other, filter, map, wide]);
  const s = side === "def" ? 1 : 0;
  const list = useMemo(() => (both ? every : every.filter((e) => e.row.s === s)), [every, both, s]);
  if (!every.length) return <Quiet title="No inventories for these matches">Clear a filter at the bottom to look at more of them.</Quiet>;
  return (
    <div className="op-economy">
      <div className="op-ledger">
        <div className="op-top">
          <Seg
            label="Maps"
            value={wide}
            on={setWide}
            options={[
              [false, title(map)],
              [true, "All maps"],
            ]}
          />
          <Seg
            label="Sides"
            value={both}
            on={setBoth}
            options={[
              [true, "Both sides"],
              [false, side === "def" ? "Defense only" : "Attack only"],
            ]}
          />
          <Legend />
        </div>
        <Matches list={every} dim={both ? null : s} wide={wide} />
        <Sources list={list} />
      </div>
      <div className="op-inspect">
        <Expect list={every} />
        <Patterns list={list} />
      </div>
    </div>
  );
}

const Legend = () => (
  <span className="op-ledger-legend">
    <span>
      <i className="new" /> new
    </span>
    <span>
      <i className="kept" /> kept
    </span>
    <span>
      <i className="later" /> got it in the round
    </span>
    <span>
      <i className="new gone" /> lost it
    </span>
    <span>
      <i className="line" /> they won
    </span>
  </span>
);

function Matches({ list, dim, wide }: { list: Entry[]; dim: 0 | 1 | null; wide: boolean }) {
  const { O } = useOperator();
  const proof = useProof();
  const matches = useMemo(() => O.E.matches(list), [O, list]);
  const rounds = useMemo(() => new Map(O.H.all.map((o) => [`${o.game?.gid}|${o.r.rn}`, o])), [O]);
  const extra = Math.max(0, ...matches.map((m) => m.cells.length - 24));
  const most = Math.min(8, extra);
  return (
    <div className="op-matches">
      <div className="op-match head">
        <span />
        {Array.from({ length: 24 + most }, (_, i) => (
          <em key={i} className={cx(i === 12 && "half", i === 24 && "half")}>
            {i + 1}
          </em>
        ))}
      </div>
      <div className="op-match-rows">
        {matches.map(({ game, cells }) => (
          <div key={game.gid} className="op-match">
            <span>
              {wide ? `${title(game.map)}, ${game.opp}` : game.opp}
              <em>{day(game.date)}</em>
            </span>
            {Array.from({ length: 24 + most }, (_, i) => {
              const c = cells.find((x) => x.e.row.rn === i + 1);
              if (!c) return <i key={i} className={cx("none", (i === 12 || i === 24) && "half")} />;
              const o = rounds.get(`${game.gid}|${c.e.row.rn}`) ?? null;
              return (
                <button
                  key={i}
                  className={cx("cell", state(c), c.lost && "gone", c.e.row.w === 1 && "won", (i === 12 || i === 24) && "half", dim !== null && c.e.row.s !== dim && "dim")}
                  data-tip={about(c, o, O)}
                  aria-label={about(c, o, O).replace("|", ". ")}
                  disabled={!o}
                  onClick={() => o && proof(`Round ${c.e.row.rn} against ${game.opp}`, [o])}
                >
                  {c.two ? "2" : ""}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
const state = (c: Cell) => (c.how ? (c.how === "bought" || c.how === "given" ? "new" : "kept") : c.later ? "later" : !c.e.row.start && !c.e.row.carries.length ? "unknown" : "");

function about(c: Cell, o: OpRound | null, O: ReturnType<typeof useOperator>["O"]) {
  const { e } = c;
  const name = (j: number | null) => (j === null || j < 0 ? "somebody" : e.game.players[j]);
  const own = e.op.map((x) => `${name(x.j)}: ${HOW_NAME[x.how].toLowerCase()}${x.by !== null && x.how !== "bought" ? ` (${name(x.by)})` : ""}`);
  const at = o?.lead ? O.P.openingCallout(o, o.lead) : -1;
  return [
    `Round ${e.row.rn}, ${e.row.s ? "defense" : "attack"}, ${e.row.w ? "won" : "lost"}`,
    [
      own.length ? own.join(", ") : c.later ? `${name(c.later.j)}: ${HOW_NAME[c.later.how].toLowerCase()} during the round` : e.row.start ? "No Operator" : "No inventories in the feed",
      at >= 0 ? `opens ${O.H.place(at)}` : "",
      O.main && e.before.main !== null ? `${O.main} started with ${credits(e.before.main)}, the five with ${credits(e.before.team)}` : "",
      e.before.timeout ? "timeout before it" : "",
    ]
      .filter(Boolean)
      .join(". "),
  ].join("|");
}

/** How they come to have one, and when the first one of a half shows up. */
function Sources({ list }: { list: Entry[] }) {
  const { O } = useOperator();
  const s = useMemo(() => O.E.sources(list), [O, list]);
  const first = useMemo(() => O.E.firstOf(list), [O, list]);
  const pay = useMemo(() => O.E.canPay(list), [O, list]);
  const top = Math.max(1, ...first.by);
  const price = priceOn(list[list.length - 1]?.game.patch ?? null);
  if (!s.n) return <p className="small">No Operator at the start of any of these rounds.</p>;
  return (
    <div className="op-sources">
      <div>
        <h3>How they had it, {plural(s.n, "time")}</h3>
        {s.by.slice(0, 5).map(([how, n]) => (
          <p key={how}>
            <span>{HOW_NAME[how]}</span>
            <Share k={n} n={s.n} width="100%" />
            <b>{n}</b>
          </p>
        ))}
      </div>
      <div>
        <h3>First Operator of a half, {plural(first.halves, "half").replace("halfs", "halves")}</h3>
        <div className="op-firsts">
          {first.by.map((n, i) => (
            <span key={i} data-tip={`Round ${i + 1} of the half|The first one in ${n} of ${first.halves} halves`}>
              <i style={{ height: `${(n / top) * 58}px` }} />
              <em>{i + 1}</em>
            </span>
          ))}
        </div>
        <p className="small">{first.halves - first.firsts.length > 0 ? `None at all in ${first.halves - first.firsts.length}.` : "In every half."}</p>
      </div>
      <div className="op-money">
        <h3>Money</h3>
        {O.main && pay.yes.n >= 3 && (
          <p>
            <b>
              {pay.yes.k} of {pay.yes.n}
            </b>
            {`bought one when ${O.main} could pay ${credits(price)}`}
          </p>
        )}
        {pay.short.k > 0 && (
          <p>
            <b>
              {pay.short.k} of {pay.short.n}
            </b>
            bought one when {O.main} could not pay
          </p>
        )}
        {s.given > 0 && (
          <p>
            <b>
              {s.given} of {s.news}
            </b>
            paid by a teammate{s.payers[0] && `, mostly ${s.payers[0][0]}`}
          </p>
        )}
        {s.news > 0 && (
          <p>
            <b>
              {s.forced.length} of {s.news}
            </b>
            while two or more teammates had no rifle and armor
          </p>
        )}
        {s.lasts !== null && (
          <p>
            <b>{plural(s.lasts, "round")}</b>
            is how long one usually lasts
          </p>
        )}
      </div>
    </div>
  );
}

function Patterns({ list }: { list: Entry[] }) {
  const { M } = usePlaycall();
  const { O } = useOperator();
  const [what, setWhat] = useState<"has" | "buys">("has");
  const all = useMemo(() => O.E.patterns(list, what), [O, list, what]);
  const good = all.filter((p) => p.c.level !== "thin");
  return (
    <div className="op-patterns">
      <div className="op-top">
        <h3>What goes with it</h3>
        <Seg
          label="Question"
          value={what}
          on={setWhat}
          options={[
            ["has", "They have one"],
            ["buys", "They buy one"],
          ]}
        />
      </div>
      <div className="op-shapes">
        {good.slice(0, 5).map((p) => (
          <Pattern key={p.key} p={p} />
        ))}
      </div>
      {!good.length && (
        <p className="small">
          None of {all.length} conditions changes it enough. {M.them.name} {what === "has" ? "have" : "buy"} one in {all[0] ? Math.round(all[0].base * 100) : 0}% of these rounds either way.
        </p>
      )}
    </div>
  );
}
function Pattern({ p }: { p: EcoPattern }) {
  const { O } = useOperator();
  const proof = useProof();
  const yes = (e: Entry) => (p.what === "has" ? e.op.length > 0 : O.E.buys(e));
  // rounds on the other maps have no positions loaded, so they stay a number
  const rounds = O.roundsOf(p.entries);
  return (
    <button className="op-pattern" disabled={rounds.length < p.entries.length} onClick={() => proof(`${p.label}, ${p.what === "has" ? "they have one" : "they buy one"}`, O.roundsOf(p.entries.filter(yes)), rounds, { base: p.base })} data-tip={`${pct(p.c.a.k, p.c.a.n)}% against ${pct(p.c.b.k, p.c.b.n)}%|Between ${Math.round(p.c.lo * 100)} and ${Math.round(p.c.hi * 100)} points apart, 9 times in 10`}>
      <Count k={p.c.a.k} n={p.c.a.n} />
      <span>
        <b>{p.label}</b>
        <em>
          otherwise {p.c.b.k} of {p.c.b.n}
        </em>
      </span>
      <LevelMark level={p.c.level} word={false} size={13} />
    </button>
  );
}

const LAST: [Streak, string][] = [
  ["any", "Anything"],
  ["won", "Won"],
  ["won2", "Won two or more"],
  ["lost", "Lost"],
  ["lost2", "Lost two or more"],
];
const NAME: Record<keyof Situation, string> = { side: "the side", last: "the last result", saved: "what happened to their last one", credits: "the credits" };

/** A round the coach describes, and how often they had an Operator in rounds like it. */
function Expect({ list }: { list: Entry[] }) {
  const { O } = useOperator();
  const [own, setOwn] = useState<Situation>({ ...ANY, side: "any" });
  const price = priceOn(list[list.length - 1]?.game.patch ?? null);
  const e = useMemo(() => O.E.estimate(list, own), [O, list, own]);
  const change = (patch: Partial<Situation>) => setOwn({ ...own, ...patch });
  const some = Object.values(own).some((v) => v !== "any");
  const money: [Credits, string][] = [
    ["any", "Anything"],
    ["low", `Under ${credits(price)}`],
    ["enough", `${credits(price)} to ${credits(price + 1599)}`],
    ["plenty", `${credits(price + 1600)} or more`],
  ];
  return (
    <div className="op-expect">
      <div className="op-top">
        <h2>Next round</h2>
        {some && (
          <button className="link" onClick={() => setOwn(ANY)}>
            Clear
          </button>
        )}
      </div>
      <dl>
        <dt>They</dt>
        <dd>
          <Pick
            value={own.side}
            on={(v) => change({ side: v })}
            options={[
              ["any", "Either side"],
              ["def", "Defend"],
              ["att", "Attack"],
            ]}
          />
        </dd>
        <dt>Last round they</dt>
        <dd>
          <Pick value={own.last} on={(v) => change({ last: v })} options={LAST} />
        </dd>
        <dt>Their last Operator</dt>
        <dd>
          <Pick
            value={own.saved}
            on={(v) => change({ saved: v })}
            options={[
              ["any", "Not known"],
              ["yes", "Is still alive"],
              ["no", "None, or it is gone"],
            ]}
          />
        </dd>
        {O.main && (
          <>
            <dt>{O.main} has</dt>
            <dd>
              <Pick value={own.credits} on={(v) => change({ credits: v })} options={money} />
            </dd>
          </>
        )}
      </dl>
      <div className="op-expected">
        <span className="hero">
          {Math.round(e.rate * 100)}
          <i>%</i>
        </span>
        <span>
          {some ? (
            <>
              have one. {e.k} of {plural(e.n, "round")} like this
              <em>
                likely {Math.round(e.lo * 100)} to {Math.round(e.hi * 100)}%, their normal is {Math.round(e.base * 100)}%
              </em>
            </>
          ) : (
            <>
              have one, over {plural(e.n, "round")} after the pistols
              <em>say above what you know about the next one</em>
            </>
          )}
        </span>
      </div>
      {e.dropped.length > 0 && (
        <p className="small">
          Only {e.exact[0]} of {e.exact[1]} fit all of it, so {e.dropped.map((k) => NAME[k]).join(" and ")} {e.dropped.length > 1 ? "are" : "is"} left out.
        </p>
      )}
      {e.n < 10 && <p className="small">Few rounds, so the number leans on their normal.</p>}
    </div>
  );
}
