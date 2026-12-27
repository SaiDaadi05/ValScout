import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { collect, sideOf } from "@/lib/operator/tree/collect";
import { eligible, filtered, NO_FILTERS, type Node } from "@/lib/operator/tree/nodes";
import { headline, HOW } from "@/lib/operator/tree/say";
import { summarize } from "@/lib/operator/tree/summary";
import { clock, day, plural } from "@/lib/playcall/math";
import { abilityName, inZone } from "@/lib/playcall/names";
import { Agent, Section } from "./bits";
import { clockState, onClock, pause, seek } from "./clock";
import { useNote } from "./notes";
import { go, set, setFilters, useStore } from "./store";
import { Brief, Counter, Money, Moves, Support, Tells } from "./tabs";

const TABS = { Brief, Tells, Setup: Support, Moves, Money, Counter };
type Tab = keyof typeof TABS;

export function Panel() {
  const focus = useStore((s) => s.byId.get(s.focus)!);
  const player = useStore((s) => s.player);
  const team = useStore((s) => s.team);
  const filters = useStore((s) => s.filters);
  const [tab, setTab] = useState<Tab>("Brief");
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => void top.current?.scrollTo(0, 0), [focus.id, tab]);
  const Body = TABS[tab];
  return (
    <aside className="panel" aria-label="What the rounds say">
      <Head n={focus} />
      <div className="scroll" ref={top}>
          <motion.div key={`${team.id}|${focus.id}|${player}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: "easeOut" }}>
            <p className="lead">{headline(focus, team, filters)}</p>
            {focus.kind === "round" ? (
              <Round n={focus} />
            ) : (
              <>
                <Figures n={focus} />
                {filtered(filters) && (
                  <div className="flag">
                    Counts follow your filters. Habits, signs and plans are worked out over all rounds. <button onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
                  </div>
                )}
                {player ? (
                  <PlayerView n={focus} />
                ) : (
                  <>
                    <div className="tabs" role="tablist">
                      {(Object.keys(TABS) as Tab[]).map((t) => (
                        <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
                          {t}
                          {tab === t && <motion.i layoutId="tab" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                        </button>
                      ))}
                    </div>
                    <div className="body" key={tab}>
                      <Body n={focus} />
                    </div>
                  </>
                )}
              </>
            )}
            {focus.kind !== "team" && <Notes n={focus} />}
          </motion.div>
      </div>
    </aside>
  );
}

function Head({ n }: { n: Node }) {
  const team = useStore((s) => s.team);
  const [{ mark }, save] = useNote(n);
  const game = n.round ? n.part!.games[n.round.g] : null;
  const over = n.kind === "team" ? "Operator" : n.kind === "map" ? team.name : n.kind === "side" ? `${team.name}, ${n.parent!.name}` : n.kind === "pos" ? where(n) : `${where(n)}, ${n.parent!.name}`;
  const name = n.kind === "team" ? team.name : n.kind === "round" ? `Round ${n.round!.rn} against ${game!.opp}` : n.name;
  return (
    <header>
      <div>
        <span>{over}</span>
        <h2>{name}</h2>
      </div>
      {n.kind !== "team" && (
        <button className={`mark ${mark ? "on" : ""}`} aria-pressed={mark} onClick={() => save({ mark: !mark })} title={mark ? "Remove the bookmark" : "Bookmark this"}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
            <path d="M4 2.5h8v11l-4-3-4 3z" />
          </svg>
        </button>
      )}
    </header>
  );
}
const where = (n: Node) => `${n.part!.name}, ${sideOf(n).name.toLowerCase()}`;

function Figures({ n }: { n: Node }) {
  const team = useStore((s) => s.team);
  const f = useStore((s) => s.filters);
  const S = summarize(n);
  const of = eligible(n, team, f);
  return (
    <div className="figures">
      <div>
        <b>
          {n.n}
          <em> of {n.kind === "pos" ? n.parent!.n : of}</em>
        </b>
        <span>{n.kind === "pos" ? "Operator rounds" : "rounds with one"}</span>
      </div>
      <div>
        <b>
          {n.won}
          <em> of {n.n}</em>
        </b>
        <span>rounds won</span>
      </div>
      <div>
        <b>
          {S.first.length}
          <em> of {S.met.length}</em>
        </b>
        <span>first fights won</span>
      </div>
    </div>
  );
}

/** The same findings for a player: where to expect it, what gives it away, what to do. Nothing else. */
function PlayerView({ n }: { n: Node }) {
  const side = n.kind === "side" || n.kind === "pos" ? sideOf(n) : null;
  if (!side)
    return (
      <div className="plain">
        <h3>Pick a side of a map</h3>
        <p>Open a map in the picture, then attack or defense. You get three things: where to expect the Operator, what gives it away, and what to do.</p>
      </div>
    );
  const places = side.children.filter((c) => c.pos!.key !== "other").sort((a, b) => b.n - a.n).slice(0, 3);
  const tell = collect(n, (s) => s.tells, (t) => t.right, (t) => t.zone, 1)[0]?.x ?? (n.kind === "pos" ? undefined : side.side!.tells[0]);
  const plan = collect(n, (s) => s.counters, (c) => [...c.beat, ...c.held], () => null, 1)[0]?.x ?? side.side!.counters[0];
  const util = n.kind === "pos" ? side.side!.utility.find((u) => u.key === n.pos!.zone)?.rows.find((r) => r.level !== "thin") : null;
  return (
    <div className="plain">
      <h3>Expect it</h3>
      {n.kind === "pos" ? (
        <p>
          <b>{n.name}</b>, {n.n} of {side.n} rounds{summarize(n).when !== null ? `, first fight around ${clock(summarize(n).when!)}` : ""}.
        </p>
      ) : (
        <ol>
          {places.map((p) => (
            <li key={p.id}>
              <button onClick={() => go(p.id)}>{p.name}</button>
              <span>
                {p.n} of {side.n}
              </span>
            </li>
          ))}
        </ol>
      )}
      <h3>Watch for</h3>
      {util ? (
        <p>
          <b>{abilityName(util.ability)}</b> {util.zone ? inZone(util.zone) : ""} came with it in {util.a[0]} of {util.a[1]} rounds, and in {util.b[0]} of {util.b[1]} when it was elsewhere.
        </p>
      ) : tell ? (
        <p>
          <b>{tell.cue}</b>: {tell.means} in {tell.k} of {tell.n}.
        </p>
      ) : (
        <p>Nothing gives it away reliably. Play every round as if it could be there.</p>
      )}
      <h3>Do</h3>
      {plan ? (
        <ul>
          {plan.answers.slice(0, 2).map((a) => (
            <li key={a.text}>{a.text}</li>
          ))}
        </ul>
      ) : (
        <p>No plan is supported by their rounds here. Clear the angle with utility before you peek.</p>
      )}
    </div>
  );
}

/** One round: a timeline that runs with the replay, and what is known about the Operator in it. */
function Round({ n }: { n: Node }) {
  const r = n.round!;
  const game = n.part!.games[r.g];
  const list = useRef<HTMLOListElement>(null);
  const pinned = useStore((s) => (s.pinned ? s.byId.get(s.pinned)! : null));
  const byId = useStore((s) => s.byId);
  const rest = sideOf(n).children.flatMap((p) => p.children).filter((c) => c !== n);
  useEffect(() => {
    const paint = (t: number) => {
      let at = -1;
      r.beats.forEach((b, i) => b.t <= t + 0.05 && (at = i));
      list.current?.querySelectorAll("li").forEach((li, i) => {
        li.classList.toggle("past", i <= at);
        li.classList.toggle("now", i === at);
      });
    };
    paint(clockState.t);
    return onClock(paint);
  }, [r]);
  const next = r.next ? byId.get(`t/${n.part!.map}/${sideOf(n).side!.s}/${sideOf(n).side!.rounds[r.next.i].pos}/${r.next.i}`) : null;
  return (
    <>
      <div className="line-up">
        {r.names.slice(0, 5).map((p, j) => (
          <span key={p} className={j === r.j ? "on" : ""}>
            <Agent a={r.agents[j]} size={26} />
            {p}
          </span>
        ))}
      </div>
      <Section title="The round" more={`${day(game.date)}, ${r.score[0]}:${r.score[1]} before it`}>
        <ol className="beats" ref={list}>
          {r.beats.map((b, i) => (
            <li key={i} className={b.kind}>
              <button
                onClick={() => {
                  pause();
                  seek(Math.max(0, b.t - 0.3));
                }}
              >
                <time className="mono">{clock(b.t, r.plant)}</time>
                <i />
                <span>
                  <b>{b.label}</b> {b.text}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="The Operator">
        <dl className="facts wide">
          <div>
            <dt>{r.player}</dt>
            <dd>{HOW[r.how]}</dd>
          </div>
          <div>
            <dt>Closest teammate</dt>
            <dd>{r.nearest === null ? "not in the record" : r.mates[0] ? `${r.mates[0]}, ${r.nearest} m` : `nobody within 20 m`}</dd>
          </div>
          {r.help.length > 0 && (
            <div>
              <dt>Utility near it</dt>
              <dd>{r.help.slice(0, 3).map(([a, p]) => `${abilityName(a)} (${p})`).join(", ")}</dd>
            </div>
          )}
          {next && (
            <div>
              <dt>Next Operator round</dt>
              <dd>
                <button className="link" onClick={() => go(next.id)}>
                  R{next.round!.rn}, {next.parent!.name}
                </button>
              </dd>
            </div>
          )}
        </dl>
      </Section>
      <Section title="Compare" more="plays along in blue, on the same clock">
        <select value={pinned?.id ?? ""} onChange={(e) => set({ pinned: e.target.value || null })} aria-label="Round to compare with">
          <option value="">No second round</option>
          {rest.map((c) => (
            <option key={c.id} value={c.id}>
              R{c.round!.rn} {n.part!.games[c.round!.g].opp}, {c.parent!.name}, {c.round!.won ? "won" : "lost"}
            </option>
          ))}
        </select>
        {pinned && (
          <div className="versus">
            {[n, pinned].map((x, i) => (
              <p key={x.id}>
                <i className={i ? "b" : "a"} />
                <b>R{x.round!.rn}</b> {x.round!.contact ? `first fight ${clock(x.round!.contact.t, x.round!.plant)}, ${x.round!.contact.first ? "won" : "lost"}` : "no fight"}, {plural(x.round!.kills, "kill")}, round {x.round!.won ? "won" : "lost"}
              </p>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

function Notes({ n }: { n: Node }) {
  const [{ text }, save] = useNote(n);
  return (
    <Section title="Your note">
      <textarea key={`${n.id}|${text}`} defaultValue={text} rows={2} placeholder="Write something for the review. It stays in this browser." onBlur={(e) => e.target.value !== text && save({ text: e.target.value })} />
    </Section>
  );
}
