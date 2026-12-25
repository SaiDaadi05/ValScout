"use client";

import { clock, gap, lower, pct, plural } from "@/lib/playcall/math";
import { noRead, type Read } from "@/lib/playcall/reads";
import type { Round } from "@/lib/playcall/model";
import { cx, Dots, endsAt, endsText, evidenceOf, Ends, Fit, Known, PlanButton, readSite, useSince, VerdictMark } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { quote, ReadMap, useReadData } from "../ReadMap";
import { OpeningBars } from "./shared";

interface Fact {
  value: string;
  text: string;
  sub: string;
  on: () => void;
}

/** The three things to know, where rounds end from each opening, and what else stands out. */
export function Overview() {
  const { M, R, side, go, open, calls, readById, frames } = usePlaycall();
  const { pool, few } = useRounds();
  const dataOf = useReadData();
  const { line } = useSince();
  const att = side === "att";
  const headline = useHeadline();
  const facts = useFacts();
  const three = R.top[side].map(readById).filter((x): x is Read => !!x);
  return (
    <div className={cx("overview", few && "greyed")}>
      <h1>{headline}</h1>
      <div className="three">
        {three.map((x) => {
          const d = dataOf(x);
          const j = d.judge;
          const none = noRead(d);
          const home = att && none ? M.sites.find((z) => pool.filter(endsAt(z)).length >= 5 && d.mix.by[z] / pool.filter(endsAt(z)).length >= 0.6) : undefined;
          return (
            <article key={x.id} onClick={() => go("/call-sheet", { read: x.id })}>
              <h2>{x.name}</h2>
              <div className="tile-text">
                {none ? (
                  <>
                    <span className="hero nr">No read</span>
                    <span className="reading">{plural(j.n, "round")}</span>
                    <em>
                      {att
                        ? home
                          ? `${d.mix.by[home]} of all ${pool.filter(endsAt(home)).length} ${home} plants start like this`
                          : "any site follows"
                        : `${j.k} of ${j.n}, no different from the rest`}
                    </em>
                  </>
                ) : (
                  <>
                    <span className="hero">
                      {j.k}
                      <i> of {j.n}</i>
                    </span>
                    <span className="reading">{att ? `plant ${x.z}` : lower(x.want)}</span>
                    <em>
                      {att ? "normally" : "otherwise"} {Math.round(j.base * 100)}%
                    </em>
                    {line(j) && <em>{line(j)}</em>}
                  </>
                )}
                {att && (
                  <em>
                    {M.them.name} won {d.mix.w} of {j.n}
                  </em>
                )}
                {!few && <VerdictMark v={j.verdict} />}
                {att && <Known k={d.know} />}
              </div>
              <Fit>{(w, h) => <ReadMap x={x} d={d} w={w} h={h} box={frames.full} />}</Fit>
              {att ? (
                <Ends mix={d.mix} read={readSite(x, d)} h={26} onPick={(z) => open({ ...evidenceOf(x, d), hit: endsAt(z), sub: endsText(z) })} />
              ) : (
                <Dots rs={d.rs} hit={x.isHit} size={d.rs.length > 48 ? 9 : 13} max={70} />
              )}
              <div className="say">
                {quote(calls(x.id).say)}
                <PlanButton id={x.id} />
              </div>
            </article>
          );
        })}
      </div>
      <div className="overview-more">
        <section>
          <h3>{att ? "Where three or more stand at 1:20, and where they plant" : `Where ${M.them.name} set up at 1:30, and where attackers plant`}</h3>
          <OpeningBars rs={pool} width={520} on={(b) => go("/tree", { path: [b.k] })} />
        </section>
        <section>
          <h3>Worth knowing</h3>
          {facts.map((f) => (
            <button key={f.text} className="fact" onClick={f.on}>
              <b>{f.value}</b>
              <span>
                {f.text}
                <em>{f.sub}</em>
              </span>
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}

/** One sentence with the counts in it, built from the strongest reads that the filters leave. */
function useHeadline(): string {
  const { M, R, side, readById } = usePlaycall();
  const { pool, few } = useRounds();
  const dataOf = useReadData();
  const T = M.them.name;
  if (few) return `${plural(pool.length, "round")}. Too few to call.`;
  if (side === "def") {
    const first = readById("first");
    const d = first && dataOf(first);
    if (d?.rest && !noRead(d)) return `Win the first fight and ${T} lose ${d.judge.k} of ${d.judge.n}. Lose it and they lose ${d.rest[0]} of ${d.rest[1]}.`;
    const lost = pool.filter((r) => !r.w).length;
    return `${T} lose ${lost} of ${pool.length} defense rounds here.`;
  }
  const strong = (x?: Read) => {
    const d = x && dataOf(x);
    return x && d && !noRead(d) && d.judge.n >= 8 ? { x, d } : null;
  };
  const look = R.look;
  const yes = strong(readById("look"));
  const clear = strong(readById("clear"));
  if (look && (yes || clear)) {
    const parts = [
      yes && `Someone there: they plant ${yes.x.z}, ${yes.d.judge.k} of ${yes.d.judge.n}.`,
      clear &&
        `${clear.x.cue.some((p) => p.k === "unseen") ? "Clear and Mid quiet" : "Nobody there"}: ${yes ? "" : "they plant "}${clear.x.z}, ${clear.d.judge.k} of ${clear.d.judge.n}.`,
    ];
    return [`Look at ${look.callout} at ${clock(look.t)}.`, ...parts.filter(Boolean)].join(" ");
  }
  const best = R.top.att.map(readById).map(strong).find(Boolean);
  if (best) return `${best.x.name}: they plant ${best.x.z}, ${best.d.judge.k} of ${best.d.judge.n}.`;
  const m = M.mix(pool);
  return `No early sign names their site here. They planted ${M.sites.map((z) => `${z} ${m.by[z]}`).join(", ")} times in ${m.n} rounds.`;
}

function useFacts(): Fact[] {
  const { M, Q, V, R, side, go, open, filter, readById } = usePlaycall();
  const { pool } = useRounds();
  const dataOf = useReadData();
  const T = M.them.name;
  const since = filter.era === "all" ? M.them.since : null;
  const of = (rs: Round[], f: (r: Round) => boolean = (r) => !!r.w) => `${rs.filter(f).length} of ${rs.length}`;
  const now = pool.filter((r) => r.recent);
  const old = pool.filter((r) => !r.recent);
  const out: Fact[] = [];
  const after = (rs: Round[], won: 0 | 1) => rs.filter((r) => M.fight(r)?.won === won);

  if (side === "att") {
    const lost = after(pool, 0);
    if (lost.length)
      out.push({
        value: of(lost),
        text: `${T} win after losing the first fight`,
        sub: `${since && after(now, 0).length && after(old, 0).length ? `${of(after(old, 0))} before, ${of(after(now, 0))} ${since.text}. ` : ""}After winning it: ${of(after(pool, 1))}`,
        on: () => go("/explorer", { moment: "won" }),
      });
    // the site whose share changed most with the lineup
    const moved =
      since && now.length >= 15 && old.length >= 15
        ? M.sites
            .map((z) => ({ z, a: now.filter(endsAt(z)).length, b: old.filter(endsAt(z)).length }))
            .map((q) => ({ ...q, g: gap(q.a, now.length, q.b, old.length) }))
            .filter((q) => q.g.clear || Math.abs(q.g.d) >= 0.1)
            .sort((a, b) => Math.abs(b.g.d) - Math.abs(a.g.d))[0]
        : undefined;
    const z = moved?.z ?? M.topSite(M.mix(pool));
    out.push(
      moved && since
        ? {
            value: of(now, endsAt(z)),
            text:
              moved.g.d > 0
                ? moved.b <= old.length * 0.08
                  ? `${z} is new ${since.text}`
                  : `More plants at ${z} ${since.text}`
                : `Fewer plants at ${z} ${since.text}`,
            sub: `${of(old, endsAt(z))} rounds before${moved.g.clear ? "" : ". Could still be chance"}`,
            on: () => open({ title: `${z} plants, ${T} attack`, sub: `Plants ${z}`, rs: pool, hit: endsAt(z), base: Q.share(pool, z) }),
          }
        : {
            value: of(pool, endsAt(z)),
            text: `${z} is where they plant most`,
            sub: "of all attack rounds",
            on: () => open({ title: `${z} plants, ${T} attack`, sub: `Plants ${z}`, rs: pool, hit: endsAt(z), base: Q.share(pool, z) }),
          },
    );
    const far = M.them.lineup
      .map((p) => V.profile(p, M.them, R.ATT))
      .filter((p) => p.known >= 30)
      .sort((a, b) => b.alone / b.known - a.alone / a.known)[0];
    if (far)
      out.push({
        value: `${pct(far.alone, far.known)}%`,
        text: `${far.name} is the one most often alone`,
        sub: "of recorded moments, more than 20 m from the next teammate. All rounds",
        on: () => go("/players", { player: far.name }),
      });
    return out;
  }
  const most = M.topSite(M.mix(pool));
  const there = pool.filter(endsAt(most));
  if (there.length) {
    const w = there.filter((r) => r.w).length;
    out.push({
      value: `${w} of ${there.length}`,
      text: `${most} is where teams plant${w / there.length >= 0.45 ? `, and ${T} often win it back` : ""}`,
      sub: `${T} won after a plant at ${most}`,
      on: () =>
        open({
          title: `Plants at ${most} against ${T}`,
          sub: `${T} win the round`,
          rs: there,
          base: pool.filter((r) => r.site && r.w).length / Math.max(1, pool.filter((r) => r.site).length),
          t: (r) => r.pt,
        }),
    });
  }
  const show = R.reads
    .filter((r) => r.id.startsWith("show"))
    .map((x) => ({ x, d: dataOf(x) }))
    .filter((q) => q.d.judge.n >= 8)
    .sort((a, b) => b.d.judge.n - a.d.judge.n)[0];
  if (show) {
    const { x, d } = show;
    const won = d.rs.filter((r) => !r.w).length;
    const pulls = !noRead(d) && d.judge.rate > d.judge.base;
    out.push({
      value: `${won} of ${d.rs.length}`,
      text: pulls ? `A defender follows when three show at ${x.z}` : `Showing three at ${x.z} draws no extra defender`,
      sub: `attackers won. A defender followed in ${d.judge.k} of ${d.judge.n}`,
      on: () => open(evidenceOf(x, d)),
    });
  }
  const at = readById("firstAt");
  if (at) {
    const d = dataOf(at);
    out.push({
      value: `${d.judge.k} of ${d.judge.n}`,
      text: at.name,
      sub: `attackers won.${d.rest ? ` When the first kill came elsewhere, ${d.rest[0]} of ${d.rest[1]}` : ""}`,
      on: () => open(evidenceOf(at, d)),
    });
  }
  return out;
}
