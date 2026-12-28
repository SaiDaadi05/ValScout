"use client";

import { useMemo, useState } from "react";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { OPP, OUR, STEEL } from "@/components/playcall/colors";
import { clock, day, pct, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { FEW, leaders, say, useCompared, useOverview, useSigns, type Compared, type Finding, type Group, type OverviewFacts, type PlayerFacts } from "../facts";
import { Agent, Field, Lit, Of, RoundRows, ShareBar, cx, useFocus, useLab, usePlay } from "../kit";
import { Next, Plants, SiteMarks, Spots, Team, useAreas, type SiteText } from "./map";
import { Back, Clock, FewRounds, Layout, Line, RoundsPanel, Watch, inSteps, only, roundTime, useEscape } from "./shell";

const END = 35;
type View =
  { k: "home" } | { k: "site"; z: string } | { k: "player"; name: string } | { k: "results"; i: number } | { k: "compare" } | { k: "buys"; b: number };

export function Overview() {
  const f = useOverview();
  const { frames, M } = usePlaycall();
  const [z0, start0, player0] = [useFocus("finish"), useFocus("start"), useFocus("player")];
  const usual = f.att ? 20 : 10;
  const [view, setView] = useState<View>(() => (z0 ? { k: "site", z: z0 } : player0 ? { k: "player", name: player0 } : { k: "home" }));
  const [open, setOpen] = useState<string | null>(start0 ? "start" : null);
  const [group, setGroup] = useState<Group | null>(null);
  const [round, setRound] = useState<{ g: Group; r: Round } | null>(null);
  const p = usePlay(END, usual, 4);

  const finding = view.k === "home" ? (f.findings.find((x) => x.id === open) ?? null) : null;
  const player = view.k === "player" ? (f.players.find((x) => x.name === view.name) ?? null) : null;
  const buy = view.k === "buys" ? (f.buys.find((b) => b.key === view.b) ?? null) : null;
  const match = view.k === "results" ? (f.matches.find((g) => g.i === view.i) ?? null) : null;
  const matchRounds = useMemo(() => match?.rs.filter((r) => (r.s === 0) === f.att) ?? null, [match, f.att]);
  const site = view.k === "site" ? (f.finishes.find((x) => x.z === view.z) ?? null) : null;

  const back = round
    ? () => setRound(null)
    : group
      ? () => setGroup(null)
      : view.k !== "home"
        ? () => setView({ k: "home" })
        : open
          ? () => setOpen(null)
          : null;
  useEscape(round ? null : back);
  const go = (v: View) => {
    setGroup(null);
    setView(v);
  };

  // back from a round leads to the place where it was picked
  const watch = (g: Group, r: Round) => setRound({ g, r });

  // ---- what the map shows for the thing picked
  const t = inSteps(p.t, 0.5);
  const whole = inSteps(p.t, 1);
  const at = useMemo(() => () => whole, [whole]);
  const { start, fresh, shown } = useMemo(() => {
    const hits = finding ? finding.rs.filter(finding.hit) : null;
    const start = finding?.id === "start" ? hits : null;
    const fresh = finding?.id === "new" ? hits : null;
    // a handful of rounds is shown as single plants, not as a heat map
    return { start, fresh, shown: start ?? (fresh && fresh.length >= FEW ? fresh : null) ?? site?.rs ?? buy?.rs ?? null };
  }, [finding, site, buy]);
  const handful = (shown ?? f.pool).length < FEW;
  const lonely = finding?.id === "alone" ? f.players.find((x) => finding.title.startsWith(x.name)) : null;
  const person = player ?? lonely ?? null;
  const personRounds = useMemo(() => (person ? f.pool.filter((r) => r.pn.slice(0, 5).includes(person.name)) : null), [person, f.pool]);
  const names = useMemo(() => (person ? [person.name] : undefined), [person]);
  const areas = useAreas(personRounds ?? NONE, at, names);

  if (round) return <Watch g={round.g} r={round.r} on={(r) => watch(round.g, r)} back={() => setRound(null)} />;

  const sites: Record<string, SiteText> = {};
  for (const x of f.finishes) {
    if (x.z === "no") continue;
    if (finding?.id === "won") sites[x.z] = { sub: x.rs.length ? `${f.T} win ${say(x.won)}` : undefined };
    else if (start && finding) sites[x.z] = { sub: `${start.filter((r) => r.site === x.z).length} of ${start.length}` };
    else if (matchRounds || buy) {
      const rs = matchRounds ?? buy!.rs;
      sites[x.z] = { sub: `${rs.filter((r) => r.site === x.z).length} of ${rs.length}` };
    } else if (person || fresh || site) sites[x.z] = {};
    else sites[x.z] = { sub: say([x.rs.length, f.pool.length]) };
  }
  const lit =
    site?.z ??
    (fresh
      ? fresh[0]?.site
      : start
        ? only(leaders(count(start)))
        : person || matchRounds || finding?.id === "won"
          ? null
          : buy
            ? only(leaders(count(buy.rs)))
            : f.pool.length >= FEW
              ? only(leaders(f.mix.by))
              : null);

  const arrows = !!shown && !handful && (f.att || !!site);
  const plants = matchRounds ?? fresh ?? (handful && site ? site.rs : null);
  return (
    <Layout
      stage={view.k === "compare" && <League />}
      marks={
        group || view.k === "compare"
          ? null
          : matchRounds
            ? `Where the spike went down in ${plural(matchRounds.length, `${f.att ? "attack" : "defense"} round`)}`
            : plants
              ? "Each mark is one plant"
              : handful
                ? "Every player in every one of these rounds"
                : person
                  ? `The brighter, the more often ${person.name} is there`
                  : `Where each player is most often${arrows ? ". Arrows: where most go next" : ". Faded: no usual spot"}`
      }
      map={(w, h) => (
        <Field w={w} h={h} box={frames.full} siteSize={0}>
          <Lit areas={areas} />
          {/* a set-up is where they stand, so it needs no arrows */}
          {arrows && <Next rs={shown!} at={at} />}
          {plants && <Plants rs={plants} />}
          <SiteMarks text={sites} lit={lit} onPick={(z) => go({ k: "site", z })} />
          {matchRounds ? null : handful ? (
            <Spots rs={shown ?? f.pool} at={at} />
          ) : (
            <Team rs={shown ?? f.pool} at={t} selected={person?.name} onPick={(name) => go({ k: "player", name })} />
          )}
        </Field>
      )}
      clock={<Clock p={p} max={END} text={roundTime} steps={[0, 10, 20, 30]} />}
    >
      {group ? (
        <RoundsPanel g={group} back={() => setGroup(null)} watch={(r) => watch(group, r)} />
      ) : site ? (
        <Site f={f} z={site.z} back={() => go({ k: "home" })} rounds={setGroup} watch={watch} />
      ) : player ? (
        <Player f={f} x={player} back={() => go({ k: "home" })} rounds={setGroup} />
      ) : view.k === "results" ? (
        <Results f={f} on={view.i} pick={(i) => setView({ k: "results", i })} back={() => go({ k: "home" })} rounds={setGroup} />
      ) : view.k === "compare" ? (
        <Compare f={f} back={() => go({ k: "home" })} />
      ) : view.k === "buys" ? (
        <Buys f={f} on={view.b} pick={(b) => setView({ k: "buys", b })} back={() => go({ k: "home" })} rounds={setGroup} />
      ) : (
        <Home f={f} open={open} setOpen={(id) => (setOpen(id), p.stop(), p.set(usual))} go={go} rounds={setGroup} watch={watch} us={M.us.name} />
      )}
    </Layout>
  );
}
const NONE: Round[] = [];
const count = (rs: Round[]) => rs.reduce<Record<string, number>>((n, r) => (r.site ? { ...n, [r.site]: (n[r.site] ?? 0) + 1 } : n), {});
const isPlayer = (f: OverviewFacts, x: Finding) => x.id === "alone" && f.players.find((q) => x.title.startsWith(q.name));

function Home({
  f,
  open,
  setOpen,
  go,
  rounds,
  watch,
  us,
}: {
  f: OverviewFacts;
  open: string | null;
  setOpen: (id: string | null) => void;
  go: (v: View) => void;
  rounds: (g: Group) => void;
  watch: (g: Group, r: Round) => void;
  us: string;
}) {
  const [first, ...rest] = f.findings;
  const none = f.finishes.find((x) => x.z === "no")!.rs.length;
  const few = f.pool.length < FEW;
  const title = few ? `Only ${plural(f.pool.length, "round")} here` : first.title;
  return (
    <>
      <div>
        <h1>{title}</h1>
        <p className="a-under">
          {few
            ? "Too few to plan around. Pick one to watch it."
            : `${first.flip ? `${first.flip}. ` : ""}No plant in ${none} of ${f.pool.length}. Pick a player or a site on the map.`}
        </p>
      </div>
      {few ? (
        <RoundRows g={first} onPick={(r) => watch(first, r)} first={FEW} />
      ) : (
        <div className="a-lines">
          {rest.map((x) => {
            const on = open === x.id;
            const who = isPlayer(f, x);
            return (
              <div key={x.id} className={cx("a-finding", on && "on")}>
                <Line
                  on={() => setOpen(on ? null : x.id)}
                  open={on}
                  note={x.id === "won" ? null : who ? <span className="of">{pct(x.k, x.n)}% of the time</span> : <Of k={x.k} n={x.n} />}
                >
                  {x.title}
                </Line>
                {on && (
                  <div className="a-more">
                    <p>
                      {x.detail}.{x.flip && ` ${x.flip}.`}
                    </p>
                    {x.id === "new" && x.k < FEW ? (
                      <RoundRows g={{ ...x, rs: x.rs.filter(x.hit) }} onPick={(r) => watch({ ...x, rs: x.rs.filter(x.hit) }, r)} first={3} />
                    ) : who ? (
                      <button className="more" onClick={() => go({ k: "player", name: who.name })}>
                        More about {who.name}
                      </button>
                    ) : (
                      <button
                        className="more"
                        onClick={() => rounds(x.id === "won" ? x : { ...x, rs: x.rs.filter(x.hit), means: `${f.T} win the round`, hit: (r) => !!r.w })}
                      >
                        See the {plural(x.id === "won" ? x.n : x.k, "round")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="a-links">
        <Line
          on={() => go({ k: "results", i: (f.us ?? f.matches[f.matches.length - 1]).i })}
          note={f.us && <span className="a-note">{`${us} ${f.us.l > f.us.w ? "won" : "lost"} ${f.us.l} to ${f.us.w}`}</span>}
        >
          Results on this map
        </Line>
        <Line on={() => go({ k: "compare" })}>Compared with {us} and the league</Line>
        <Line on={() => go({ k: "buys", b: [...f.buys].sort((a, b) => b.rs.length - a.rs.length)[0].key })}>What they buy</Line>
      </div>
    </>
  );
}

function Site({
  f,
  z,
  back,
  rounds,
  watch,
}: {
  f: OverviewFacts;
  z: string;
  back: () => void;
  rounds: (g: Group) => void;
  watch: (g: Group, r: Round) => void;
}) {
  const { go } = useLab();
  const signs = useSigns();
  const x = f.finishes.find((q) => q.z === z)!;
  const hit = (r: Round) => r.site === z;
  const starts = f.starts
    .map((s) => ({ s, k: s.rs.filter(hit).length }))
    .filter((q) => q.k && q.s.rs.length >= 3)
    .sort((a, b) => b.k / b.s.rs.length - a.k / a.s.rs.length);
  const sign = signs.works.find((s) => s.z === z && f.att);
  const g: Group = {
    title: f.att ? `When they finish at ${z}` : `When teams finish at ${z}`,
    means: `${f.T} win the round`,
    rs: x.rs,
    hit: (r) => !!r.w,
    at: (r) => (r.pt ?? 30) - 12,
  };
  return (
    <>
      <Back on={back} />
      <div>
        <h1>{g.title}</h1>
        {x.rs.length ? (
          <p className="a-under">
            {plural(x.rs.length, "round")}, spike down around {clock(x.t ?? 0)}. {f.T} win {x.won[0]} of them.
          </p>
        ) : (
          <p className="a-under">No round with these filters ends at {z}.</p>
        )}
      </div>
      {x.rs.length > 0 && x.rs.length < FEW && (
        <section>
          <FewRounds n={x.rs.length} />
          <RoundRows g={g} onPick={(r) => watch(g, r)} first={FEW} />
        </section>
      )}
      {x.rs.length >= FEW && starts.length > 0 && (
        <section>
          <h2>{f.att ? "Which starts lead here?" : "Which set-ups does it happen against?"}</h2>
          {starts.slice(0, 5).map(({ s, k }, i) => (
            <div key={s.key} className={cx("a-bar", !f.att && "wide")} data-tip={`${s.name}|${s.about}`}>
              <span>{s.name}</span>
              <ShareBar k={k} n={s.rs.length} label={s.name} color={i ? STEEL : OPP} />
              <Of k={k} n={s.rs.length} />
            </div>
          ))}
        </section>
      )}
      {f.since && f.now.length > 0 && f.old.length > 0 && (
        <p className="soft">
          {say(x.now)} rounds {f.since.text}, {say(x.old)} before.
        </p>
      )}
      <div className="a-links">
        {x.rs.length >= FEW && <Line on={() => rounds(g)}>See the {plural(x.rs.length, "round")}</Line>}
        {sign && <Line on={() => go("signs", `sign:${sign.id}`)}>What gives {z} away early?</Line>}
        <Line on={() => go("midround", "turn:plant")}>What happens after the plant?</Line>
      </div>
    </>
  );
}

function Player({ f, x, back, rounds }: { f: OverviewFacts; x: PlayerFacts; back: () => void; rounds: (g: Group) => void }) {
  const known = x.areas.reduce((s, [, n]) => s + n, 0);
  const spot = x.spot;
  return (
    <>
      <Back on={back} />
      <div className="a-who">
        <Agent a={x.agent} size={56} />
        <div>
          <h1>{x.name}</h1>
          <p className="soft">
            {x.agents}. {plural(x.rounds, "round")}
          </p>
        </div>
      </div>
      <div>
        <h2>{x.habit}</h2>
        <p className="a-under">
          {x.habit.startsWith("Takes") ? "Wins" : `Takes ${x.fights[0]} first fights, and wins`} {x.fightsWon[0]} of them.
        </p>
      </div>
      {known >= FEW ? (
        <section>
          <h3>Where at {clock(f.att ? 20 : 10)}?</h3>
          {x.areas.slice(0, 4).map(([z, n], i) => (
            <div key={z} className="a-bar">
              <span>{z === "Mid" ? "In Mid" : `Around ${z}`}</span>
              <ShareBar k={n} n={known} color={i ? STEEL : OPP} label={z} />
              <Of k={n} n={known} />
            </div>
          ))}
        </section>
      ) : null}
      {x.deaths && (
        <section>
          <h3>Where do they die?</h3>
          <p>
            Most at {x.deaths.where}, {x.deaths.k} of {x.deaths.n} deaths. A teammate gets the trade for {x.deaths.traded}.
          </p>
        </section>
      )}
      {spot && (
        <div className="a-links">
          <Line
            on={() =>
              rounds({
                title: `${x.name} at ${spot.callout} at ${clock(spot.t)}`,
                means: `${f.T} win the round`,
                rs: spot.rs,
                hit: (r) => !!r.w,
                at: () => spot.t,
              })
            }
          >
            At {spot.callout} at {clock(spot.t)}: see the {plural(spot.k, "round")}
          </Line>
          {x.deaths && (
            <Line
              on={() =>
                rounds({
                  title: `${x.name} dies at ${x.deaths!.where}`,
                  means: `${f.T} win the round`,
                  rs: x.deaths!.rs,
                  hit: (r) => !!r.w,
                  at: (r) => (r.K.find((k) => r.pn[k[2]] === x.name)?.[0] ?? 20) - 6,
                })
              }
            >
              Dies at {x.deaths.where}: see the {plural(x.deaths.rs.length, "round")}
            </Line>
          )}
        </div>
      )}
    </>
  );
}

/** One match at a time: the map shows where the spike went down in it. */
function Results({ f, on, pick, back, rounds }: { f: OverviewFacts; on: number; pick: (i: number) => void; back: () => void; rounds: (g: Group) => void }) {
  const { M } = usePlaycall();
  const now = f.matches.find((g) => g.i === on);
  return (
    <>
      <Back on={back} />
      <div>
        <h1>
          {f.T} won {say(f.mapsWon)} here
        </h1>
        <p className="a-under">
          Attack rounds {say(f.attackWon)}, defense rounds {say(f.defenseWon)}.
          {f.us &&
            ` ${M.us.name} ${f.us.l > f.us.w ? "beat them" : "lost"} ${f.us.l} to ${f.us.w} on ${day(f.us.date)}${f.us.recent ? "" : `, before the new lineup`}.`}
        </p>
      </div>
      <div className="a-results" role="group" aria-label="Matches">
        {[...f.matches].reverse().map((g, i, all) => (
          <div key={g.i}>
            {f.since && i > 0 && all[i - 1].recent && !g.recent && <p className="a-split">{f.since.before}</p>}
            <button aria-pressed={g.i === on} onClick={() => pick(g.i)} data-tip={g.event}>
              <b className={cx(g.us && "us")}>{g.opp}</b>
              <span>{day(g.date)}</span>
              <em className={cx(g.w > g.l && "won")}>
                {g.w} to {g.l}
              </em>
            </button>
          </div>
        ))}
      </div>
      {now && (
        <div className="a-links">
          <Line on={() => rounds({ title: `${now.opp}, ${day(now.date)}`, means: `${f.T} win the round`, rs: now.rs, hit: (r) => !!r.w, at: () => 15 })}>
            Watch the rounds against {now.opp}
          </Line>
        </div>
      )}
    </>
  );
}

function Compare({ f, back }: { f: OverviewFacts; back: () => void }) {
  const { M } = usePlaycall();
  const list = useCompared();
  const first = list[0];
  return (
    <>
      <Back on={back}>Back to the map</Back>
      <div>
        <h1>What stands out about {f.T}?</h1>
        <p className="a-under">
          {first ? `${first.label}: ${first.text(first.own)}, ${first.rankText}. Below it, the next biggest differences.` : "No other teams to compare with."}
        </p>
      </div>
      <p className="soft">
        Whole season, every map. <b style={{ color: OPP }}>{f.T}</b>, <b style={{ color: OUR }}>{M.us.name}</b>, and every other team as a gray dot.
      </p>
    </>
  );
}
/** Every team on one line per number, the biggest differences first. It is about all maps, so it takes the place of the map. */
function League() {
  const { M } = usePlaycall();
  return (
    <div className="a-league">
      {useCompared()
        .slice(0, 7)
        .map((x) => (
          <Strip key={x.key} x={x} us={M.us.id} />
        ))}
    </div>
  );
}
function Strip({ x, us }: { x: Compared; us: string }) {
  const at = (v: number) => `${2 + (96 * (v - x.lo)) / (x.hi - x.lo || 1)}%`;
  return (
    <div className="a-strip" data-tip={x.about || undefined}>
      <h3>{x.label}</h3>
      <svg role="img" aria-label={`${x.label}: ${x.text(x.own)}, average ${x.text(x.average)}`}>
        <line x1="0" x2="100%" y1="50%" y2="50%" stroke="#23324C" strokeWidth="2" />
        {x.values
          .filter((v) => v.id !== us)
          .map((v) => (
            <circle key={v.id} cx={at(v.v)} cy="50%" r=".3125rem" fill={STEEL} />
          ))}
        {x.ours !== null && <circle cx={at(x.ours)} cy="50%" r=".5625rem" fill={OUR} />}
        <circle cx={at(x.own)} cy="50%" r=".5625rem" fill={OPP} />
      </svg>
      <p>
        <b>{x.text(x.own)}</b> {x.rankText}
      </p>
    </div>
  );
}

/** One buy at a time: the map shows what they do with it. */
function Buys({ f, on, pick, back, rounds }: { f: OverviewFacts; on: number; pick: (b: number) => void; back: () => void; rounds: (g: Group) => void }) {
  const now = f.buys.find((b) => b.key === on);
  return (
    <>
      <Back on={back} />
      <div>
        <h1>{now ? `${now.name}s win ${say(now.won)}` : "What they buy"}</h1>
        <p className="a-under">Pick a buy to see where they {f.att ? "go" : "stand"} with it.</p>
      </div>
      <div role="group" aria-label="Buys">
        {f.buys
          .slice()
          .reverse()
          .map((b) => (
            <button key={b.key} className={cx("a-bar tap", b.key !== on && "off")} aria-pressed={b.key === on} onClick={() => pick(b.key)}>
              <span>{b.name}</span>
              <ShareBar k={b.won[0]} n={b.won[1]} label={b.name} color={b.key === on ? OPP : STEEL} />
              <Of k={b.won[0]} n={b.won[1]} />
            </button>
          ))}
      </div>
      {now && (
        <div className="a-links">
          <Line on={() => rounds({ title: `${now.name} rounds`, means: `${f.T} win the round`, rs: now.rs, hit: (r) => !!r.w, at: () => 15 })}>
            See the {plural(now.rs.length, "round")}
          </Line>
        </div>
      )}
    </>
  );
}
