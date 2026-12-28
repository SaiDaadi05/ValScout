"use client";

import { useMemo, useState } from "react";
import { usePlaycall } from "@/components/playcall/PlaycallContext";
import { INK, INK2, OPP, STEEL } from "@/components/playcall/colors";
import { abilityName } from "@/lib/playcall/names";
import { clock, pct, plural } from "@/lib/playcall/math";
import { EVERY_ROUND } from "@/lib/playcall/engine";
import type { Round } from "@/lib/playcall/model";
import { FEW, endsAt, say, useHowEarly, usePairs, useSigns, type Group, type Sign } from "../facts";
import { Field, Lit, Names, Of, RoundDots, RoundRows, Seg, ShareBar, Trust, cx, useFocus, useLab, usePlay } from "../kit";
import { trustText } from "../words";
import { CastMark, Markers, PairMarks, short, type Pair } from "./Markers";
import { Next, SiteMarks, Spots, Team, useAreas, type SiteText } from "./map";
import { Back, Clock, FewRounds, Layout, Line, RoundsPanel, Watch, inSteps, roundTime, useEscape } from "./shell";

const END = 35;
type View = { k: "home" } | { k: "sign"; id: string } | { k: "pairs" } | { k: "early" };

export function Signs() {
  const signs = useSigns();
  const pairs = usePairs();
  const { frames, M, side } = usePlaycall();
  const asked = useFocus("sign");
  const live = signs.works.filter((s) => s.live);
  const video = signs.works.filter((s) => !s.live);
  const start = signs.all.find((s) => s.id === asked) ?? null;
  const [view, setView] = useState<View>(start ? { k: "sign", id: start.id } : { k: "home" });
  const [when, setWhen] = useState<"live" | "video">((start ?? live[0])?.live === false || !live.length ? "video" : "live");
  const [hover, setHover] = useState<string | null>(null);
  const [pair, setPair] = useState<string | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const p = usePlay(END, start ? start.t : END - 5, 4);

  const sign = view.k === "sign" ? (signs.all.find((s) => s.id === view.id) ?? null) : null;
  const list = when === "live" ? live : video;
  const pick = (s: Sign | null) => {
    setView(s ? { k: "sign", id: s.id } : { k: "home" });
    if (s) setWhen(s.live ? "live" : "video");
    p.stop();
    p.set(s ? s.t : END - 5);
  };
  const back = round ? () => setRound(null) : group ? () => setGroup(null) : view.k !== "home" ? () => pick(null) : null;
  useEscape(round ? null : back);

  // ---- the map of one sign: where they stand when it happens, and where they go next
  const t = inSteps(p.t, 1);
  const there = sign && Math.abs(t - sign.t) < 0.75;
  const at = useMemo(() => (there && sign ? (r: Round) => sign.at(r) : () => t), [there, sign, t]);
  const areas = useAreas(sign && sign.n >= FEW ? sign.rs : NONE, at);
  const going = useMemo(() => {
    if (!sign) return NONE;
    const hits = sign.rs.filter(sign.hit);
    return sign.works && hits.length >= 4 ? hits : sign.rs;
  }, [sign]);
  const chosen = view.k === "pairs" ? (pairs.find((q) => q.key === pair) ?? pairs[0] ?? null) : null;

  if (round && (group || sign)) return <Watch g={group ?? sign!} r={round} on={setRound} back={() => setRound(null)} />;

  const sites: Record<string, SiteText> = {};
  if (sign && sign.read.side === "att") for (const z of M.sites) sites[z] = { sub: `${sign.rs.filter(endsAt(z)).length} of ${sign.n}` };
  const cast = sign?.read.cue[0]?.k === "cast" ? sign.read.cue[0] : null;

  return (
    <Layout
      marks={
        group
          ? null
          : sign
            ? sign.n < FEW
              ? "Every player in every one of these rounds"
              : `Brighter: more of them there. Arrows: where most go next${sign.works && side === "att" ? ` when they plant ${sign.z}` : ""}`
            : chosen
              ? "Pink: the first ability. White: the second"
              : view.k === "early"
                ? "Where each player is most often"
                : !list.length
                  ? signs.pool.length < FEW
                    ? "Every player in every one of these rounds"
                    : null
                  : side === "att"
                    ? "A mark: where to look. The arrow: the site that usually follows"
                    : "A mark: where attackers show up"
      }
      map={(w, h) => (
        <Field w={w} h={h} box={frames.full} siteSize={0}>
          <Lit areas={areas} />
          {view.k === "home" && !list.length && signs.pool.length < FEW && <Spots rs={signs.pool} at={at} />}
          {sign && sign.n >= FEW && <Next rs={going} at={at} />}
          {sign?.callout && <Names list={[sign.callout]} size={0.875} color={INK} />}
          {cast && sign && <CastMark s={sign} ability={cast.a} />}
          {chosen && <PairMarks q={chosen} />}
          {view.k === "early" && <Team rs={signs.pool} at={t} />}
          {sign && sign.n < FEW && <Spots rs={sign.rs} at={at} />}
          <SiteMarks
            text={sites}
            lit={sign ? (sign.works ? sign.z : null) : (hover && list.find((s) => s.id === hover)?.z) || (view.k === "home" ? list[0]?.z : null)}
          />
          {view.k === "home" && <Markers list={list.slice(0, 6)} t={t} lit={hover ?? list[0]?.id} hover={setHover} pick={pick} />}
        </Field>
      )}
      clock={
        <Clock
          p={p}
          max={END}
          text={roundTime}
          steps={[0, 10, 20, 30]}
          ticks={(view.k === "home" ? list : sign ? [sign] : []).map((s) => ({
            id: s.id,
            t: s.t,
            label: s.title,
            on: sign ? true : (hover ?? list[0]?.id) === s.id,
            pick: () => pick(s),
          }))}
        />
      }
    >
      {group ? (
        <RoundsPanel g={group} back={() => setGroup(null)} watch={setRound} />
      ) : sign ? (
        <One s={sign} next={nextOf(list, sign)} pick={pick} watch={setRound} rounds={setGroup} />
      ) : view.k === "pairs" ? (
        <Pairs list={pairs} on={chosen?.key ?? null} pick={setPair} back={() => pick(null)} rounds={setGroup} />
      ) : view.k === "early" ? (
        <Early back={() => pick(null)} t={t} />
      ) : (
        <Home
          live={live}
          video={video}
          rest={signs.rest}
          n={signs.pool.length}
          when={when}
          setWhen={setWhen}
          hover={setHover}
          pick={pick}
          go={setView}
          pairs={pairs.length}
          pool={signs.pool}
          watch={(g, r) => (setGroup(g), setRound(r))}
        />
      )}
    </Layout>
  );
}
const NONE: Round[] = [];
const nextOf = (list: Sign[], s: Sign) => {
  const i = list.findIndex((x) => x.id === s.id);
  return i >= 0 && list.length > 1 ? list[(i + 1) % list.length] : (list.find((x) => x.id !== s.id) ?? null);
};

// ---------------------------------------------------------------- the panel
/** The first two lines of the page: the one thing to watch for. */
function headline(best: Sign | undefined, n: number, video: boolean): [string, string] {
  if (!best && n < 3 * FEW) return ["Too few rounds to find a sign", n ? "So here they are, one by one." : "No round is left with these filters."];
  if (!best) return ["Nothing early gives them away", "No early sign says more than their usual choice of site."];
  if (best.read.side === "def") return ["Show a site to move a defender", "What we do early, and how their defenders answer."];
  if (video) return ["What to look for on video", "Easy to miss while playing."];
  if (best.callout) return [`Watch ${best.callout} ${best.when}`, "The best early look at where they finish."];
  return [`Watch for this ${best.when}: ${best.title[0].toLowerCase()}${best.title.slice(1)}`, "The clearest early sign of where they finish."];
}
function Home({
  live,
  video,
  rest,
  n,
  when,
  setWhen,
  hover,
  pick,
  go,
  pairs,
  pool,
  watch,
}: {
  live: Sign[];
  video: Sign[];
  rest: Sign[];
  n: number;
  when: "live" | "video";
  setWhen: (w: "live" | "video") => void;
  hover: (id: string | null) => void;
  pick: (s: Sign) => void;
  go: (v: View) => void;
  pairs: number;
  pool: Round[];
  watch: (g: Group, r: Round) => void;
}) {
  const { M, filter, setFilter } = usePlaycall();
  const own: Group = { title: "These rounds", means: `${M.them.name} win the round`, rs: pool, hit: (r) => !!r.w, at: () => 15 };
  const [more, setMore] = useState(false);
  const [idle, setIdle] = useState(false);
  const list = when === "live" ? live : video;
  const best = live[0] ?? video[0];
  const many = 4;
  const [title, under] = headline(best, n, when === "video" && live.length > 0);
  return (
    <>
      <div>
        <h1>{title}</h1>
        <p className="a-under">{under}</p>
      </div>
      {!best && n > 0 && n < 3 * FEW && (
        <section>
          <RoundRows g={own} onPick={(r) => watch(own, r)} first={FEW} />
          {(filter.opp !== "all" || filter.era !== "all" || filter.buy !== "all") && (
            <button className="more" onClick={() => setFilter(EVERY_ROUND)}>
              Use every round again
            </button>
          )}
        </section>
      )}
      {live.length > 0 && video.length > 0 && (
        <Seg
          label="Who can notice it"
          value={when}
          on={(w) => (setWhen(w), setMore(false))}
          options={
            [
              ["live", "Seen in the round"],
              ["video", "Easier on video"],
            ] as const
          }
        />
      )}
      {list.length > 0 && (
        <div className="a-signs">
          {list.slice(0, more ? 99 : many).map((s) => (
            <button key={s.id} onClick={() => pick(s)} onPointerEnter={() => hover(s.id)} onPointerLeave={() => hover(null)}>
              <b>
                {short(s)} {s.when}
              </b>
              <span>{s.then}</span>
              <Of k={s.k} n={s.n} />
            </button>
          ))}
          {list.length > many && (
            <button className="more" onClick={() => setMore(!more)}>
              {more ? "Show fewer" : `Show ${list.length - many} more`}
            </button>
          )}
        </div>
      )}
      <div className="a-links">
        {rest.length > 0 && (
          <div>
            <Line open={idle} on={() => setIdle(!idle)}>
              What can we ignore?
            </Line>
            {idle && (
              <div className="a-signs quiet">
                {rest.map((s) => (
                  <button key={s.id} onClick={() => pick(s)}>
                    <b>{short(s)}</b>
                    <Of k={s.k} n={s.n} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {pairs > 0 && <Line on={() => go({ k: "pairs" })}>Which abilities come together?</Line>}
        {best && best.read.side === "att" && <Line on={() => go({ k: "early" })}>How early can we know the site?</Line>}
      </div>
    </>
  );
}

function One({
  s,
  next,
  pick,
  watch,
  rounds,
}: {
  s: Sign;
  next: Sign | null;
  pick: (s: Sign | null) => void;
  watch: (r: Round) => void;
  rounds: (g: Group) => void;
}) {
  const { M, calls } = usePlaycall();
  const { go } = useLab();
  const since = M.them.since;
  const act = calls(s.id).act;
  const def = s.read.side === "def";
  return (
    <>
      <Back on={() => pick(null)}>All signs</Back>
      <div>
        <h1>
          {short(s)} {s.when}
        </h1>
        <p className="a-under">
          {def ? `${s.read.want} in` : `They plant ${s.z} in`} {s.k} of {plural(s.n, "round")}.
        </p>
      </div>
      {s.n >= FEW ? (
        <>
          <section>
            <div className="a-bar two">
              <span>When it happens</span>
              <ShareBar k={s.k} n={s.n} label="When it happens" />
              <b>{pct(s.k, s.n)}%</b>
            </div>
            <div className="a-bar two">
              <span>{def ? "Otherwise" : "Normally"}</span>
              <ShareBar k={Math.round(s.base * 1000)} n={1000} color={STEEL} label="Normally" />
              <b>{Math.round(s.base * 100)}%</b>
            </div>
          </section>
          <section>
            <h3>
              <Trust v={s.judge.verdict} />
            </h3>
            <p className="soft">
              {since && s.since && s.before ? `${since.label}: ${say(s.since)}. Before: ${say(s.before)}.` : trustText(s.judge.verdict, since?.text ?? null)}
            </p>
          </section>
          {act && (
            <section>
              <h3>What we could do</h3>
              <p>{act.replace(/\.$/, "")}.</p>
            </section>
          )}
          <section>
            <h3>Watch it happen</h3>
            <RoundDots g={s} onPick={watch} size={0.875} />
            <p className="a-small">Filled: {s.means[0].toLowerCase() + s.means.slice(1)}. Pick one to play it on the map.</p>
          </section>
        </>
      ) : (
        <section>
          <FewRounds n={s.n} />
          <RoundRows g={s} onPick={watch} first={FEW} />
        </section>
      )}
      <div className="a-links">
        {s.n >= FEW && <Line on={() => rounds(s)}>See the {plural(s.n, "round")} as a list</Line>}
        {!def && s.works && <Line on={() => go("overview", `finish:${s.z}`)}>How they finish at {s.z}</Line>}
        <Line on={() => go("midround", "turn:won")}>What happens after the first fight?</Line>
        {next && <Line on={() => pick(next)}>Next: {short(next)}</Line>}
      </div>
    </>
  );
}

function Pairs({ list, on, pick, back, rounds }: { list: Pair[]; on: string | null; pick: (k: string) => void; back: () => void; rounds: (g: Group) => void }) {
  const { M } = usePlaycall();
  const now = list.find((q) => q.key === on);
  return (
    <>
      <Back on={back}>All signs</Back>
      <div>
        <h1>Which abilities come together?</h1>
        {now && (
          <p className="a-under">
            On the map: <b style={{ color: OPP }}>{abilityName(now.a)}</b>, then <b style={{ color: "#fff" }}>{abilityName(now.b)}</b>.{" "}
            {now.judge.verdict === "held" || now.judge.verdict === "lean"
              ? `They plant ${now.z} in ${now.mix.by[now.z]} of ${now.n}.`
              : "It does not point at a site."}
          </p>
        )}
      </div>
      <div className="a-signs">
        {list.slice(0, 7).map((q) => (
          <button key={q.key} aria-pressed={q.key === on} className={cx(q.key === on && "on")} onClick={() => pick(q.key)}>
            <b>
              {abilityName(q.a)}, then {abilityName(q.b)}
            </b>
            <span>
              {q.hits[0]?.x.player} and {q.hits[0]?.y.player}
              {M.them.since ? `, ${q.now} ${M.them.since.text}` : ""}
            </span>
            <span className="of">{plural(q.n, "round")}</span>
          </button>
        ))}
      </div>
      {now && (
        <div className="a-links">
          <Line
            on={() =>
              rounds({
                title: `${abilityName(now.a)}, then ${abilityName(now.b)}`,
                means: `Plant ${now.z}`,
                rs: now.rs,
                hit: endsAt(now.z),
                at: (r) => now.hits.find((h) => h.r.id === r.id)?.x.t ?? 5,
              })
            }
          >
            See the {plural(now.n, "round")}
          </Line>
        </div>
      )}
    </>
  );
}

/** How often the site can be named at the time on the clock, against always saying their usual site. */
function Early({ back, t }: { back: () => void; t: number }) {
  const { M } = usePlaycall();
  const { mix } = useSigns();
  const [a, b] = [...M.sites].sort((x, y) => mix.by[y] - mix.by[x]);
  const e = useHowEarly(a, b);
  type Row = { t: number; ok: number; n: number; guess: number };
  const now = (list: Row[]) => list.filter((q) => q.n).reduce((p, q) => (Math.abs(q.t - t) < Math.abs(p.t - t) ? q : p));
  const [W, H] = [400, 150];
  const x = (s: number) => (s / END) * W;
  const y = (k: number, n: number) => H - ((k / n - 0.3) / 0.7) * H;
  const line = (list: Row[], of: (q: Row) => number) =>
    list
      .filter((q) => q.n && q.t <= END)
      .map((q) => `${x(q.t)},${y(of(q), q.n)}`)
      .join(" ");
  const video = e && now(e.video);
  const see = e && now(e.see);
  return (
    <>
      <Back on={back}>All signs</Back>
      <h1>How early can we know the site?</h1>
      {!e || !video || !see ? (
        <p className="soft">
          Too few rounds. It takes six that finish at {a} and six at {b}.
        </p>
      ) : (
        <>
          <p>
            At {clock(video.t)} <b style={{ color: OPP }}>everyone&apos;s position</b> gives away {a} or {b} in {video.ok} of {video.n} rounds. What{" "}
            <b>defenders can see</b> does in {see.ok}. Always saying {mix.by[a] >= mix.by[b] ? a : b} <span className="soft">is right in {video.guess}.</span>
          </p>
          <svg className="a-early" viewBox={`0 0 ${W} ${H + 26}`} role="img" aria-label="How often the site is named right, by time">
            <line x1={x(video.t)} x2={x(video.t)} y1="0" y2={H} stroke="#33476A" strokeWidth="1.5" />
            <polyline points={line(e.video, (q) => q.guess)} fill="none" stroke="#8195B3" strokeWidth="2" strokeDasharray="4 4" />
            <polyline points={line(e.see, (q) => q.ok)} fill="none" stroke="#fff" strokeWidth="2.5" />
            <polyline points={line(e.video, (q) => q.ok)} fill="none" stroke={OPP} strokeWidth="2.5" />
            <circle cx={x(see.t)} cy={y(see.ok, see.n)} r="5" fill="#fff" />
            <circle cx={x(video.t)} cy={y(video.ok, video.n)} r="5" fill={OPP} />
            {[0, 10, 20, 30].map((q) => (
              <text key={q} x={x(q)} y={H + 22} fontSize="14" fill={INK2} textAnchor={q ? "middle" : "start"}>
                {clock(q)}
              </text>
            ))}
          </svg>
          <p className="soft">The early signs only help when somebody goes and looks. Move the clock to check another time.</p>
        </>
      )}
    </>
  );
}
