"use client";

import { useMemo } from "react";
import { clock, lower, median, noDot, plural } from "@/lib/playcall/math";
import { abilityName } from "@/lib/playcall/names";
import { FEW, knowText, type Path, type Topic, type Tried } from "../analysis/paths";
import { useFilm } from "../Film";
import { Dots, Edit, Face, Ground, next, Of, useStage, Walk } from "../kit";
import { Fit, useKept, useKeys, useSize, cx } from "../ui/base";
import { AbilityIcon } from "../ui/media";
import { useChosen, usePrepared, useSay, useWork } from "../work";

/** What defenders or attackers did in these rounds that went with fewer wins for them, in one line. */
const triedLine = (x: Tried, T: string) => `${x.label}: ${T} won ${x.a[0]} of ${x.a[1]}, otherwise ${x.b[0]} of ${x.b[1]}.`;

/** One moment splits their rounds into a few paths, and each path has our response next to it. */
export function Counters() {
  const { paths, side, att, def, place, tune, scope, facts, R, T } = useFilm();
  const topics = useMemo(() => paths.topics(side, att, def), [paths, side, att, def]);
  const [kept, keep] = useKept<string>(scope, `ct.${side}`, "");
  const { fact, read, site, key } = place.params;
  /** a finding or a call another page pointed at */
  const asked = useMemo((): Path | null => {
    const f = fact ? facts.byId.get(fact) : undefined;
    if (f) return paths.ofFact(f, att, def, side);
    const x = read ? R.byId.get(read) : undefined;
    return x ? paths.ofRead(x, att, def) : null;
  }, [fact, read, facts, paths, att, def, side, R]);
  const all = topics.flatMap((t) => t.paths);
  const picked = asked ?? all.find((p) => p.key === key) ?? (site ? all.find((p) => p.site === site && /^(site|[A-Z]$)/.test(p.key)) : undefined);
  const topic = topics.find((t) => t.key === place.params.topic) ?? topics.find((t) => picked && t.paths.some((p) => p.key === picked.key)) ?? topics.find((t) => t.key === kept) ?? topics[0];
  const close = () => tune({ key: undefined, fact: undefined, read: undefined, site: undefined, player: undefined, topic: topic?.key });
  const ref = useKeys((k) => {
    if (k === "Escape" && picked) return (close(), true);
    if (!topic) return;
    const own = picked && topic.paths.find((p) => p.key === picked.key);
    if (own && (k === "ArrowDown" || k === "ArrowUp" || k === "ArrowRight" || k === "ArrowLeft")) return (tune({ key: next(topic.paths, own, k === "ArrowDown" || k === "ArrowRight" ? 1 : -1).key, fact: undefined, read: undefined, site: undefined }), true);
    if (!picked && /^[1-4]$/.test(k) && topic.paths[+k - 1]) return (tune({ key: topic.paths[+k - 1].key }), true);
  });
  if (!topic && !picked) return <p className="a-nothing">Too few rounds of {T} under these filters.</p>;
  return (
    <div ref={ref} className="a-ct">
      {picked ? (
        <One key={picked.key} p={picked} siblings={topic?.paths.some((p) => p.key === picked.key) ? topic.paths : [picked]} close={close} />
      ) : (
        <>
          <Walk className="a-tabs" label="What we answer" value={topic.key} onPick={(k) => (keep(k), tune({ topic: k }))} items={topics.map((t) => ({ key: t.key, name: t.name }))} />
          <Split key={topic.key} topic={topic} />
        </>
      )}
    </div>
  );
}

// ---- the moment on the left, their paths, and what we do on each

function Split({ topic }: { topic: Topic }) {
  const { M, T, tune, paths, side } = useFilm();
  const { show } = useStage();
  const say = useSay();
  const { spots, board, onBoard } = usePrepared();
  const [box, W, H] = useSize();
  const n = topic.paths.length;
  const top = 116;
  const gap = 14;
  const h = (H - top - 22 - gap * (n - 1)) / n;
  const [x0, x1] = [240, 400];
  const total = topic.paths.reduce((s, p) => s + p.n, 0);
  const tall = Math.min(300, H - top - 150);
  const y0 = top + (H - top - 22) / 2 - tall / 2;
  const flows = topic.paths.map((p, i) => {
    const before = topic.paths.slice(0, i).reduce((s, q) => s + q.n, 0);
    const a = y0 + (before / total) * tall;
    const b = a + (p.n / total) * tall;
    const mid = top + i * (h + gap) + h / 2;
    const half = Math.min(h, Math.max(14, (p.n / total) * h * n * 0.62)) / 2;
    const m = (x0 + x1) / 2;
    return { p, d: `M${x0} ${a + 1.5}C${m} ${a + 1.5} ${m} ${mid - half} ${x1} ${mid - half}V${mid + half}C${m} ${mid + half} ${m} ${b - 1.5} ${x0} ${b - 1.5}Z` };
  });
  const who = topic.first.who;
  const mapW = Math.min(330, h * 1.45);
  const low = h < 170;
  /** marks that fit next to each other under what they do */
  const across = Math.floor((W - x1 - 44 - 104 - mapW) / 2.25 / 15);
  return (
    <div className="a-fill" ref={box}>
      <header className="a-cthead">
        <h1>{topic.head}</h1>
        <p className="a-soft">{topic.sub}</p>
      </header>
      {W > 10 && h > 40 && (
        <>
          <svg className="a-ways" width={W} height={H} aria-hidden>
            {flows.map(({ p, d }) => <path key={p.key} d={d} fill={p.sure ? "var(--a-them)" : "#3a3937"} opacity={p.sure ? 0.42 : 1} />)}
          </svg>
          <div className="a-moment" style={{ top: y0, height: tall }}>
            {who && <Face agent={M.agentNow(M.us, who)} w={104} h={118} head={0.44} />}
            <h2>{topic.first.text}</h2>
          </div>
          {topic.paths.map((p, i) => {
            const c = say(p);
            const best = side === "att" ? paths.worked(p.rs).find((x) => x.clear) : undefined;
            return (
              <section key={p.key} className={cx("a-path", low && "a-low")} style={{ left: x1, top: top + i * (h + gap), height: h, gridTemplateColumns: `minmax(0, 1fr) ${mapW}px minmax(0, 1.25fr)` }}>
                <div className="a-seen">
                  <button className="a-open" onClick={() => tune({ key: p.key })} data-tip="Everything about this path"><h2>{p.see}</h2></button>
                  <p><button className="a-link" onClick={() => show({ title: p.see, line: p.what, rs: p.rs, t: p.at })}>{p.what}</button></p>
                  {!low && p.n <= across * 3 && <Dots rs={p.rs} hit={p.sure || p.side === "def" ? p.hit : () => false} cols={Math.min(across, Math.max(8, Math.ceil(p.n / 3)))} size={11} onPick={() => show({ title: p.see, line: p.what, rs: p.rs, t: p.at })} />}
                  {!p.sure && p.n >= FEW && p.side === "def" && <p className="a-soft">Close to normal.</p>}
                  {p.n < FEW && <p className="a-soft">Only {plural(p.n, "round")}.</p>}
                </div>
                <button className="a-pathmap" onClick={() => tune({ key: p.key })} data-tip="Open the map">
                  <Ground w={mapW} h={h} label={`${noDot(p.see)}: ${p.what}`} rs={p.rs} at={p.at} spots={spots(p)} home={paths.home} r={46} names={false} letters={1} cap={2} />
                </button>
                <div className="a-ourside">
                  <span className="a-tag">Our idea</span>
                  <h1 className={c.say.length > 22 ? "a-longer" : undefined}>{c.say}</h1>
                  {c.act && <p>{c.act}{/[.!?]$/.test(c.act) ? "" : "."}</p>}
                  {!low && best && <p className="a-soft">Has worked: {lower(best.label)}. {T} won {best.a[0]} of {best.a[1]}, otherwise {best.b[0]} of {best.b[1]}.</p>}
                  <nav>
                    <button className="a-link" onClick={() => tune({ key: p.key })}>Work on it</button>
                    <button className="a-link" onClick={() => board(p)}>{onBoard(p) ? "Open it on the Board again" : "Put it on the Board"}</button>
                  </nav>
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

// ---- one path: what they do, what has worked, and our idea, kept apart

function One({ p, siblings, close }: { p: Path; siblings: Path[]; close: () => void }) {
  const { T, U, tune, go, paths, V, plan, facts, side, setSide } = useFilm();
  const { show } = useStage();
  const say = useSay();
  const c = say(p);
  const { spots, move, moved, steps, rewrite, board, onBoard } = usePrepared();
  const { mark, settled } = useWork();
  const chosen = useChosen();
  const theirs = p.side === "att";
  const worked = useMemo(() => (theirs ? paths.worked(p.rs).slice(0, 3) : []), [paths, p.rs, theirs]);
  const uses = useMemo(() => V.thrown(p.rs, 0, theirs ? 30 : 45).filter((x) => x.n >= 2).slice(0, 5), [V, p.rs, theirs]);
  const ours = useMemo(() => (theirs ? paths.ours(p.site) : null), [paths, p.site, theirs]);
  const lag = median(p.rs.filter((r) => r.pt !== null && r.pt > p.at(r)).map((r) => r.pt! - p.at(r)));
  const won = p.rs.filter((r) => r.w).length;
  const see = () => show({ title: p.see, line: p.what, rs: p.rs, t: p.at });
  /** the finding this answers: the one we came from, else one that leans on the same call */
  const id = p.fact ?? facts.list.find((f) => f.read && f.read === p.read)?.id;
  const done = id ? settled(id) : false;
  const settle = () => {
    if (!id) return;
    if (!done && !chosen.has(id)) chosen.toggle(id);
    else mark("counter", id, !done);
  };
  const act = `${c.act}${c.act && !/[.!?]$/.test(c.act) ? "." : ""}`;
  return (
    <div className="a-one">
      <header>
        <button className="a-link" onClick={close}>All paths</button>
        {siblings.length > 1 && <Walk label="Paths" value={p.key} onPick={(key) => tune({ key, fact: undefined, read: undefined, site: undefined })} items={siblings.map((q) => ({ key: q.key, name: q.see }))} />}
        {side !== p.side && <button className="a-link" onClick={() => setSide(p.side)}>This is about {theirs ? "our defense" : "our attack"}</button>}
      </header>
      <div className="a-onemap">
        <Fit>{(w, h) => <Ground w={w} h={h} label={`${noDot(p.see)}: ${p.what}`} rs={p.rs} at={p.at} spots={spots(p)} home={paths.home} r={27} labels={false} cap={4} move={theirs ? (n, to) => move(p, n, to) : undefined} />}</Fit>
        <p className="a-soft">
          <b className="a-them">Red</b>: where {T} are {p.t ? `at ${p.when === "First kill" ? "the first kill" : p.when.replace(/^A/, "a")}` : "then"}. White: where they go next.
          {theirs && <> <b className="a-ours">Blue</b>: our five, drag them.{moved(p) && <> <button className="a-link" onClick={() => Object.entries(p.spots).forEach(([n, at]) => move(p, n, at))}>Put them back</button></>}</>}
        </p>
      </div>
      <div className="a-onetext">
        <section className="a-does">
          <span className="a-tag">{theirs ? "They do this" : "What happens against them"}</span>
          <h1>{p.see}</h1>
          <div>
            {p.n > 0 && p.rs.length > 0 && <button className="a-num" onClick={see} data-tip="Show the rounds"><Of k={p.k} n={p.n} /></button>}
            <div>
              <p><b>{p.what}</b>{p.normal && <> {p.normal}.</>}{!p.sure && p.n >= FEW && " No clear difference."}{p.n < FEW && p.n > 0 && " Too few to count on."}</p>
              <p className="a-soft">
                {p.know !== null && <span tabIndex={0} data-tip={knowText(p.know)}>Known: {p.when}, {lower(knowText(p.know).split("|")[0])}. </span>}
                {theirs && lag !== null && lag > 2 && <>Then about {Math.round(lag)} s until the spike is down. </>}
                {p.rs.length > 0 && <>{T} win {won} of these {p.rs.length}.</>}
              </p>
            </div>
          </div>
          {uses.length > 0 && (
            <div className="a-gear">
              <span className="a-soft">{T} use</span>
              {uses.map((x) => <i key={x.a} data-tip={`${abilityName(x.a)}|${x.who}, in ${x.n} of ${p.rs.length} of these rounds, usually around ${clock(x.t)}`}><AbilityIcon ability={x.a} size={26} color="var(--a-them)" />{x.n}</i>)}
            </div>
          )}
        </section>
        {theirs && (
          <section className="a-worked">
            <span className="a-tag">Has worked against them</span>
            {worked.length ? (
              <ul>
                {worked.map((x) => (
                  <li key={x.label}>
                    <button onClick={() => show({ title: `${p.see}. ${x.label}`, line: triedLine(x, T), rs: x.yes, t: x.t })} data-tip="Show the rounds">
                      <b>{x.label}</b>
                      <span>{T} won {x.a[0]} of {x.a[1]}, otherwise {x.b[0]} of {x.b[1]}{x.clear ? "" : ". Too close to call"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="a-soft">Nothing defenders did stands out in these rounds.</p>
            )}
            {worked.length > 0 && <p className="a-soft">Good teams also win more, so this is a hint and not proof.</p>}
          </section>
        )}
        <section className="a-idea">
          <span className="a-tag">Our idea, not proven</span>
          <h1><Edit label="What we say" value={c.say} on={(v) => c.edit({ say: v })} /></h1>
          {act && <p><Edit label="What we do" value={act} on={(v) => c.edit({ act: v })} /></p>}
          <ol>
            {steps(p).map(([t, s], i) => <li key={i}><span>{clock(t)}</span><Edit label={`Step ${i + 1}`} value={s} on={(v) => rewrite(p, i, v)} /></li>)}
          </ol>
          {ours && ours.list.length > 0 && (
            <div className="a-gear">
              <span className="a-soft">{U} use{p.site ? ` around ${p.site}` : ""}</span>
              {ours.list.map((x) => <i key={x.a} data-tip={`${abilityName(x.a)}|${x.who}, in ${x.n} of our ${ours.n} recorded defense rounds here`}><AbilityIcon ability={x.a} size={26} color="var(--a-us)" />{x.n}</i>)}
            </div>
          )}
        </section>
      </div>
      <nav className="a-onedo">
        <button className="a-take" onClick={() => board(p)}>{onBoard(p) ? "Open it on the Board again" : "Put it on the Board"}</button>
        {id && <button className={cx("a-take", done && "a-on")} aria-pressed={done} onClick={settle}>{done ? "This is our counter" : chosen.has(id) ? "Make this our counter" : "Prepare for it"}</button>}
        {p.read && <button className="a-link" onClick={() => plan.toggle(p.read!)} aria-pressed={plan.has(p.read)}>{plan.has(p.read) ? "In our plan. Take it out" : "Put the call in our plan"}</button>}
        {p.read && <button className="a-link" onClick={() => go("CS", { read: p.read })}>Call Sheet</button>}
      </nav>
    </div>
  );
}
