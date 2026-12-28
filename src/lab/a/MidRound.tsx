"use client";

import { useCallback, useState } from "react";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { DEEP, INK, OPP } from "@/components/playcall/colors";
import { useScale } from "@/components/playcall/field";
import { plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { FEW, leaders, say, useAfterPlant, useFights, useTurn, useTurnKeys, type FightZone, type Group, type Half } from "../facts";
import { Agent, Field, FinishBar, InlinePick, Lit, Of, RoundRows, ShareBar, cx, press, useFocus, useLab, usePlay, useRem } from "../kit";
import { Next, Plants, SiteMarks, Spots, useAreas, useWays } from "./map";
import { Clock, FewRounds, Layout, Line, RoundsPanel, Watch, inSteps, only, secondsAfter, useEscape } from "./shell";

const SPAN = 15;
/** The rest of the question "What happens after ...?" */
const after = (key: string) =>
  ({
    won: "the first fight",
    up: "a player goes down",
    hitok: "their first push onto a site",
    gainMid: "taking Mid",
    spend: "using their utility early",
    quiet: "facing early utility",
    opdead: "losing their Operator",
    noanchor: "losing their first player",
    plant: "the plant",
  })[key] ?? (key.startsWith("gain") ? `reaching ${key.slice(4)} Site early` : key);
type Part = "all" | "stayed" | "switched" | "noPlant";

export function MidRound() {
  const keys = useTurnKeys();
  const { side } = usePlaycall();
  const asked = useFocus("turn");
  const [key, setKey] = useState(asked && (asked === "plant" || keys.includes(asked)) ? asked : (keys[0] ?? "won"));
  const [zone, setZone] = useState("all");
  const question = (
    <h1>
      What happens after{" "}
      <InlinePick
        label="Which moment"
        value={key}
        options={[...keys, "plant"].map((k) => [k, after(k)] as const)}
        on={(k) => {
          setKey(k);
          setZone("all");
        }}
      />
      {key === "won" && <Where zone={zone} on={setZone} />}?
    </h1>
  );
  return key === "plant" ? (
    <AfterPlant key={side} question={question} />
  ) : (
    <Decision key={key + side} turn={key} zone={zone} setZone={setZone} question={question} />
  );
}
const placeName = (z: string) => (z === "Mid" ? "in Mid" : `at ${z}`);
function Where({ zone, on }: { zone: string; on: (z: string) => void }) {
  const { zones } = useFights();
  return (
    <>
      {" "}
      <InlinePick label="Where the fight is" value={zone} options={[["all", "anywhere"], ...zones.map((z) => [z.z, placeName(z.z)] as const)]} on={on} />
    </>
  );
}

/** Watching rounds works the same after every moment: pick a group, watch one, come back to where you were. */
function useRoundsBehind() {
  const [group, setGroup] = useState<Group | null>(null);
  const [round, setRound] = useState<{ g: Group; r: Round } | null>(null);
  useEscape(round ? null : group ? () => setGroup(null) : null);
  return { group, setGroup, round, setRound };
}

function Decision({ turn: key, zone, setZone, question }: { turn: string; zone: string; setZone: (z: string) => void; question: React.ReactNode }) {
  const { frames, side } = usePlaycall();
  const turn = useTurn(key, zone);
  const fights = useFights();
  const [half, setHalf] = useState<"yes" | "no">("yes");
  const [part, setPart] = useState<Part>("all");
  const [who, setWho] = useState(false);
  const { group, setGroup, round, setRound } = useRoundsBehind();
  const p = usePlay(SPAN, 0, 3);
  // a way that never happens with these filters cannot be the one on show
  const h: Half = turn.no && (half === "no" || !turn.yes.rs.length) && turn.no.rs.length ? turn.no : turn.yes;
  const top = only(leaders(h.mix.by));
  const rs = part === "all" ? h.rs : h[part];
  const t = inSteps(p.t, 1);
  const { time } = h;
  const at = useCallback((r: Round) => (time.get(r.id) ?? 0) + t, [time, t]);
  const areas = useAreas(rs.length >= FEW ? rs : NONE, at);
  if (round) return <Watch g={round.g} r={round.r} on={(r) => setRound({ g: round.g, r })} back={() => setRound(null)} />;

  const g: Group = {
    ...h,
    rs,
    title: `${h.title}${part === "all" ? "" : part === "stayed" ? ", then plant there" : part === "switched" ? ", then plant elsewhere" : ", no plant"}`,
  };
  const first = key === "won";
  const place = first ? "where the fight was" : "where most stood";
  const sides = [turn.yes, ...(turn.no ? [turn.no] : [])];
  const parts: [Exclude<Part, "all">, string][] = [
    ["stayed", `Plant ${place}`],
    ["switched", "Plant somewhere else"],
    ["noPlant", "No plant"],
  ];
  return (
    <Layout
      marks={
        group
          ? null
          : rs.length < FEW
            ? "Every player in every one of these rounds"
            : `${first && t === 0 ? "Circles: how many first fights. " : "Brighter: more of them there. "}Arrows: where most go in the next ${Math.max(1, Math.round(SPAN - t))} s`
      }
      map={(w, hh) => (
        <Field w={w} h={hh} box={frames.full} siteSize={0}>
          {!(first && t === 0) && <Lit areas={areas} />}
          {rs.length >= FEW && t < SPAN - 2 && <Next rs={rs} at={at} span={SPAN - t} />}
          {rs.length < FEW && <Spots rs={rs} at={at} />}
          <SiteMarks lit={top} />
          {/* at 0 s the fights themselves; the players follow as the clock runs */}
          {first && t === 0 && (
            <FightMarks
              zones={fights.zones}
              won={h.key === "won"}
              zone={zone}
              going={{ rs, at, span: Math.max(1, SPAN - t) }}
              on={(z) => (setZone(z === zone ? "all" : z), setPart("all"))}
            />
          )}
        </Field>
      )}
      clock={<Clock p={p} max={SPAN} text={secondsAfter} steps={[0, 5, 10, 15]} />}
    >
      {group ? (
        <RoundsPanel g={group} back={() => setGroup(null)} watch={(r) => setRound({ g: group, r })} />
      ) : (
        <>
          {question}
          <div className="a-halves" role="group" aria-label="Which way it went">
            {sides.map((x, i) => (
              <button
                key={x.key}
                className={cx(x === h && "on")}
                aria-pressed={x === h}
                disabled={!x.rs.length}
                onClick={() => {
                  setHalf(i ? "no" : "yes");
                  setPart("all");
                }}
              >
                <b>{x.title}</b>
                <span>{x.rs.length ? `then ${side === "att" ? "win" : "hold"} ${say(x.won)}` : "never with these filters"}</span>
                {x.rs.length >= FEW && <FinishBar mix={x.mix} read={(x === h && top) || ""} />}
              </button>
            ))}
          </div>
          {h.rs.length < FEW ? (
            <section>
              <FewRounds n={h.rs.length} />
              <RoundRows g={g} onPick={(r) => setRound({ g, r })} first={FEW} />
            </section>
          ) : (
            <>
              {key === "gainMid" ? (
                <section>
                  <h2>What does Mid lead to?</h2>
                  <p>{h.tilt ? `${h.tilt.k} of their ${h.tilt.n} ${h.tilt.z} plants start this way.` : "No site follows it more than usual."}</p>
                </section>
              ) : (
                <section>
                  <h2>{side === "att" ? "Do they stay or go somewhere else?" : "Do the attackers stay or go somewhere else?"}</h2>
                  <div>
                    {parts.map(([k, name]) => (
                      <button
                        key={k}
                        className={cx("a-bar tap wide", part !== "all" && part !== k && "off")}
                        aria-pressed={part === k}
                        disabled={!h[k].length}
                        onClick={() => setPart(part === k ? "all" : k)}
                      >
                        <span>{name}</span>
                        <ShareBar k={h[k].length} n={h.rs.length} label={name} color={k === "stayed" ? OPP : "#4B6187"} />
                        <Of k={h[k].length} n={h.rs.length} />
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <div className="a-links">
                {h.movers.length > 0 && part === "all" && (
                  <div>
                    <Line open={who} on={() => setWho(!who)}>
                      Who moves in the next {SPAN} seconds?
                    </Line>
                    {who && <Movers list={h.movers.slice(0, 4)} />}
                  </div>
                )}
                <Line on={() => setGroup(g)}>See the {plural(rs.length, "round")}</Line>
              </div>
            </>
          )}
        </>
      )}
    </Layout>
  );
}
function Movers({ list }: { list: Half["movers"] }) {
  const { M } = usePlaycall();
  return (
    <ul className="a-movers">
      {list.map((m) => (
        <li key={m.name}>
          <Agent a={M.agentNow(M.them, m.name)} size={32} />
          <b>{m.name}</b>
          <span>
            {plural(m.n, "time")}, mostly {m.way}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Where the first fights are. Bigger: more of them. Click one to ask only about fights there. */
function FightMarks({
  zones,
  won,
  zone,
  going,
  on,
}: {
  zones: FightZone[];
  won: boolean;
  zone: string;
  going: { rs: Round[]; at: (r: Round) => number; span: number };
  on: (z: string) => void;
}) {
  const rem = useRem();
  const s = useScale();
  const { M } = usePlaycall();
  const ways = useWays(going);
  const count = (z: FightZone) => (won ? z.won : z.lost).length;
  const most = Math.max(1, ...zones.map(count));
  const text = (0.9375 * rem) / s;
  const line = ways.flatMap((w) =>
    w.line
      .slice(1)
      .flatMap((q, i) =>
        [0, 0.25, 0.5, 0.75, 1].map((f) => [(w.line[i][0] + (q[0] - w.line[i][0]) * f) * 1000, (w.line[i][1] + (q[1] - w.line[i][1]) * f) * 1000]),
      ),
  );
  // one mark says what the numbers count
  const named = zones.find((z) => (zone === "all" ? count(z) === most : z.z === zone));
  return zones.map((z) => {
    const n = count(z);
    if (!n || !z.spot) return null;
    const r = Math.max(1.1, 0.85 + 1.1 * Math.sqrt(n / most)) * (rem / s);
    const me = zone === z.z;
    // the mark steps aside for the site letters and the arrows, by no more than its own size
    const cost = (x: number, y: number) =>
      M.map.sites.filter((q) => Math.hypot(x - q.u * 1000, y - q.v * 1000) < r + (1.4 * rem) / s).length * 40 +
      line.filter(([a, b]) => Math.hypot(x - a, y - b) < r + (0.45 * rem) / s || (z === named && Math.abs(x - a) < text * 3 && b > y && b < y + r + text * 1.6))
        .length *
        4;
    let best = { x: z.spot.u * 1000, y: z.spot.v * 1000, cost: Infinity };
    for (const far of [0, 0.5, 1, 1.5])
      for (let a = 0; a < 12; a++) {
        const [x, y] = [z.spot.u * 1000 + Math.cos((a * Math.PI) / 6) * r * far, z.spot.v * 1000 + Math.sin((a * Math.PI) / 6) * r * far];
        const c = cost(x, y) + far;
        if (c < best.cost) best = { x, y, cost: c };
      }
    return (
      <g
        key={z.z}
        transform={`translate(${best.x} ${best.y})`}
        className="can a-fight"
        opacity={zone !== "all" && !me ? 0.4 : 1}
        {...press(() => on(z.z), `First fights ${z.name.toLowerCase()}`)}
        data-tip={`${z.name}|${z.won.length} won, ${z.lost.length} lost. ${me ? "Click to see every fight again" : "Click for only these"}`}
      >
        <circle r={r} fill={DEEP} fillOpacity=".85" stroke="#fff" strokeWidth={(me ? 4.5 : 2.5) / s} pointerEvents="all" />
        <text textAnchor="middle" dy=".35em" fontSize={(1.125 * rem) / s} fontWeight="750" fill={INK}>
          {n}
        </text>
        {z === named && (
          <text y={r + text * 1.15} textAnchor="middle" fontSize={text} fontWeight="650" fill={INK} stroke={DEEP} strokeWidth={text * 0.3} paintOrder="stroke">
            first fights
          </text>
        )}
      </g>
    );
  });
}
function AfterPlant({ question }: { question: React.ReactNode }) {
  const { frames, side, M } = usePlaycall();
  const { go } = useLab();
  const list = useAfterPlant();
  const best = [...list].sort((a, b) => b.rs.length - a.rs.length)[0];
  const [z, setZ] = useState(best?.z ?? "");
  const { group, setGroup, round, setRound } = useRoundsBehind();
  const p = usePlay(SPAN, 0, 3);
  const x = list.find((q) => q.z === z) ?? best;
  const t = inSteps(p.t, 1);
  const at = useCallback((r: Round) => (r.pt ?? 0) + t, [t]);
  const rs = x?.rs ?? NONE;
  const areas = useAreas(rs.length >= FEW ? rs : NONE, at);
  if (round) return <Watch g={round.g} r={round.r} on={(r) => setRound({ g: round.g, r })} back={() => setRound(null)} />;
  const g: Group | null = x ? { title: x.name, means: `${M.them.name} win the round`, rs: x.rs, hit: (r) => !!r.w, at: (r) => r.pt ?? 0 } : null;
  return (
    <Layout
      marks={
        group || !rs.length
          ? null
          : rs.length < FEW
            ? "Every player in every one of these rounds"
            : `Where ${M.them.name} stand after the plant. Brighter: more of them. Arrows: where most go next`
      }
      map={(w, h) => (
        <Field w={w} h={h} box={frames.full} siteSize={0}>
          <Lit areas={areas} />
          {rs.length >= FEW && t < SPAN - 2 && <Next rs={rs} at={at} span={SPAN - t} />}
          {rs.length < FEW && <Spots rs={rs} at={at} />}
          {rs.length < FEW && <Plants rs={rs} />}
          <SiteMarks lit={x?.z} onPick={setZ} />
        </Field>
      )}
      clock={<Clock p={p} max={SPAN} text={secondsAfter} steps={[0, 5, 10, 15]} />}
    >
      {group ? (
        <RoundsPanel g={group} back={() => setGroup(null)} watch={(r) => setRound({ g: group, r })} />
      ) : (
        <>
          {question}
          {list.length === 0 && <p className="soft">No plant with these filters.</p>}
          <div className="a-halves" role="group" aria-label="Which site">
            {list.map((q) => (
              <button key={q.z} className={cx(q === x && "on")} aria-pressed={q === x} onClick={() => setZ(q.z)}>
                <b>{q.name}</b>
                <span>{say(q.won)}</span>
                <ShareBar k={q.won[0]} n={q.won[1]} label={q.name} color={q === x ? OPP : "#4B6187"} />
              </button>
            ))}
          </div>
          {g && rs.length < FEW && (
            <section>
              <FewRounds n={rs.length} />
              <RoundRows g={g} onPick={(r) => setRound({ g, r })} first={FEW} />
            </section>
          )}
          {g && rs.length >= FEW && (
            <>
              <p className="soft">
                Run the clock to see where {M.them.name} stand {side === "att" ? "to hold it" : "when they come back"}.
              </p>
              <div className="a-links">
                <Line on={() => setGroup(g)}>See the {plural(rs.length, "round")}</Line>
                <Line on={() => go("overview", `finish:${x!.z}`)}>How these rounds start</Line>
              </div>
            </>
          )}
        </>
      )}
    </Layout>
  );
}
const NONE: Round[] = [];
