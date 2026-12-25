"use client";

import { Fragment, useMemo, useState } from "react";
import { clock, gap, median, pct, plural, sum } from "@/lib/playcall/math";
import type { Mix, Round } from "@/lib/playcall/model";
import { INK, INK3, OPP, OUR } from "../colors";
import { Field, type HeatLayer, Moves } from "../field";
import { cx, Ends, endsAt, endsText, Fit, Pick, Row, VerdictMark } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { five } from "../ReadMap";
import { Empty, useStandout } from "./shared";

type Path = string[];
const same = (a: Path | null, b: Path) => !!a && a.length === b.length && a.every((x, i) => x === b[i]);
const plain = (k: string) => k.replace(" before the plant", "");
const fightColor = (k: string) => (k.startsWith("Won") ? OPP : k.startsWith("Lost") ? OUR : INK3);

/** Where rounds ended when there are too few for a bar: one letter a round. */
function Few({ mix }: { mix: Mix }) {
  const { M } = usePlaycall();
  return (
    <span className="few-rounds">
      {M.sites.flatMap((z) => Array.from({ length: mix.by[z] }, (_, i) => <b key={z + i}>{z}</b>))}
      {Array.from({ length: mix.no }, (_, i) => (
        <i key={i} data-tip="No plant">
          –
        </i>
      ))}
    </span>
  );
}
const End = ({ mix, ...rest }: { mix: Mix; width?: number; h?: number; fs?: number; read?: string; onPick?: (z: string) => void }) =>
  mix.n < 5 ? <Few mix={mix} /> : <Ends mix={mix} {...rest} />;

/** All rounds as branches: how they line up, who wins the first fight, where it ends. */
export function Tree() {
  const { M, V, side, focus, setFocus } = usePlaycall();
  const { pool } = useRounds();
  const [only, setOnly] = useState<string | null>(null);
  const [other, setOther] = useState<Path | null>(null);
  const [picking, setPicking] = useState(false);
  const branches = useMemo(() => V.children(pool, []).map((b) => ({ ...b, next: V.children(pool, [b.k]) })), [V, pool]);
  if (!pool.length) return <Empty>No rounds under these filters.</Empty>;
  const path = focus.path.length && V.branch(pool, focus.path).length ? focus.path : [branches[0].k];
  const alone = branches.some((b) => b.k === only) ? only : null;
  const select = (p: Path) => {
    if (picking) {
      setOther(p);
      setPicking(false);
    } else {
      setFocus({ path: p });
      setOther(null);
    }
  };
  const T = M.them.name;
  const att = side === "att";
  return (
    <div className="tree">
      <div className="tree-main">
        <Row justify="space-between">
          <h1>{att ? "Where they stand, who wins the first fight, where it ends" : "Set-up, first fight, where attackers plant"}</h1>
          <Pick
            label="Show"
            value={alone ?? ""}
            options={[["", "Everything", pool.length], ...branches.map((b) => [b.k, `Only ${b.k}`, b.n] as const)]}
            on={(v) => {
              setOnly(v || null);
              if (v) setFocus({ path: [v] });
            }}
          />
        </Row>
        <div className="tree-head">
          <span>{att ? "Together at 1:20" : `${T} at 1:30`}</span>
          <span>First fight</span>
          <span>Rounds</span>
          <span>{att ? `Where ${T} plant` : "Where they plant"}</span>
          <span>They win</span>
          <span>Clock</span>
        </div>
        <Fit>
          {(w, h) => (
            <Branches
              w={w}
              h={h}
              list={alone ? branches.filter((b) => b.k === alone) : branches}
              total={pool.length}
              wide={!!alone}
              rs={pool}
              picking={picking}
              select={select}
              on={(p) => same(path, p)}
              compared={(p) => same(other, p)}
            />
          )}
        </Fit>
      </div>
      <Branch path={path} other={other} setOther={setOther} picking={picking} setPicking={setPicking} />
    </div>
  );
}

interface Child {
  k: string;
  rs: Round[];
  n: number;
  mix: Mix;
}
/** Left edge of the first fight column, and right edge of the openings. */
const [FROM, TO] = [226, 300];

function Branches({
  w,
  h,
  list,
  total,
  wide,
  rs,
  picking,
  select,
  on,
  compared,
}: {
  w: number;
  h: number;
  list: (Child & { next: Child[] })[];
  total: number;
  wide: boolean;
  rs: Round[];
  picking: boolean;
  select: (p: Path) => void;
  on: (p: Path) => boolean;
  compared: (p: Path) => boolean;
}) {
  const { M, Q, V, open } = usePlaycall();
  const standout = useStandout();
  const [more, setMore] = useState<Record<string, boolean>>({});
  const fightTime = (L: Round[]) => median(L.map((r) => M.fight(r)?.t).filter((t) => t !== undefined));
  const least = wide ? 1 : 3;
  const space = wide ? 0 : 20;
  const [low, high] = wide ? [62, 92] : [27, 46];
  const rows = list.map((b) => {
    const big = b.next.filter((c) => c.n >= least || more[b.k]);
    return { b, big, small: b.next.filter((c) => !big.includes(c)) };
  });
  const linesOf = (r: (typeof rows)[number]) => r.big.length + (r.small.length ? 1 : 0);
  const line = Math.max(low, Math.min(high, (h - space * (rows.length - 1)) / sum(rows.map(linesOf))));
  const placed = rows.map((r, i) => {
    // an opening with only a round or two gets one line, not a block
    const height = (x: typeof r) => (x.big.length ? Math.max(78, linesOf(x) * line) : line);
    return { ...r, top: sum(rows.slice(0, i).map((x) => height(x) + space)), height: height(r) };
  });
  const last = placed[placed.length - 1];
  const need = last.top + last.height;
  return (
    <div className="tree-scroll">
      <div style={{ position: "relative", height: need, width: w }}>
        <svg width={w} height={need} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {placed.map((r) => {
            const mid = r.top + r.height / 2;
            const thick = Math.min(0.62, 74 / Math.max(1, r.b.n));
            const start = mid - (sum(r.big.map((c) => c.n)) * thick) / 2;
            return r.big.map((c, i) => {
              const a = start + sum(r.big.slice(0, i).map((x) => x.n)) * thick + (c.n * thick) / 2;
              const b = r.top + (i + 0.5) * line;
              const active = on([r.b.k, c.k]);
              return (
                <path
                  key={r.b.k + c.k}
                  d={`M${FROM} ${a}C${FROM + 42} ${a} ${TO - 46} ${b} ${TO - 8} ${b}`}
                  fill="none"
                  stroke={active ? INK : "#33476A"}
                  strokeWidth={Math.max(1.5, c.n * thick)}
                  strokeDasharray={c.n < 5 ? "3 4" : undefined}
                  opacity={active ? 0.95 : 0.8}
                />
              );
            });
          })}
        </svg>
        {placed.map((r) => (
          <Fragment key={r.b.k}>
            <button
              className={cx("tree-opening", !r.big.length && "slim", on([r.b.k]) && "on", compared([r.b.k]) && "compared")}
              style={{ top: Math.max(0, r.top + r.height / 2 - (r.big.length ? 41 : 15)), width: FROM - 6 }}
              onClick={() => select([r.b.k])}
            >
              <b>{r.b.k}</b>
              <span>
                {plural(r.b.n, "round")}
                {r.big.length > 0 && `, ${pct(r.b.n, total)}% of all`}
              </span>
              {r.big.length > 0 && <End mix={r.b.mix} read={standout(r.b.rs, rs)} width={FROM - 26} h={20} fs={12} />}
            </button>
            {r.big.map((c, i) => {
              const p = [r.b.k, c.k];
              const t = fightTime(c.rs);
              return (
                <div
                  key={c.k}
                  role="button"
                  tabIndex={0}
                  className={cx("tree-fight", on(p) && "on", compared(p) && "compared", picking && "picking", c.n < 5 && "thin")}
                  style={{ top: r.top + i * line, left: TO, height: line, width: w - TO }}
                  onClick={() => select(p)}
                  onKeyDown={(e) => e.key === "Enter" && select(p)}
                >
                  <b>
                    <i style={{ background: fightColor(c.k) }} />
                    {plain(c.k)}
                  </b>
                  <span className="tree-n">
                    {c.n}
                    <em>{pct(c.n, r.b.n)}%</em>
                  </span>
                  <End
                    mix={c.mix}
                    read={standout(c.rs, rs)}
                    width={wide ? 330 : 300}
                    h={Math.min(24, line - 9)}
                    fs={12.5}
                    onPick={(z) => open({ title: p.join(", "), sub: endsText(z), rs: c.rs, hit: endsAt(z), base: Q.share(rs, z), t: t ?? 20 })}
                  />
                  <span className="tree-win" data-tip={`${M.them.name} won ${c.mix.w} of ${c.n}`}>
                    {c.n < 5 ? `${c.mix.w} of ${c.n}` : `${pct(c.mix.w, c.n)}%`}
                  </span>
                  <span className="mono tree-clock">{t === null ? "–" : clock(t)}</span>
                  {wide && (
                    <div className="tree-next">
                      {V.children(rs, p).map((q) => (
                        <button
                          key={q.k}
                          className={cx(on([...p, q.k]) && "on")}
                          onClick={(e) => {
                            e.stopPropagation();
                            select([...p, q.k]);
                          }}
                        >
                          {q.k}
                          <b>{q.n}</b>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {r.small.length > 0 && (
              <button
                className="tree-fight tree-small"
                style={{ top: r.top + r.big.length * line, left: TO, height: line, width: w - TO }}
                onClick={() => setMore({ ...more, [r.b.k]: true })}
              >
                <span className="tree-small-text">
                  +{" "}
                  {r.small.map((c) => (
                    <Fragment key={c.k}>
                      <em>{plain(c.k)}</em>
                      <Few mix={c.mix} />
                    </Fragment>
                  ))}
                </span>
              </button>
            )}
            {!r.small.length && more[r.b.k] && !wide && (
              <button className="link tree-fold" style={{ top: r.top + r.height + 1, left: TO }} onClick={() => setMore({ ...more, [r.b.k]: false })}>
                Fold small branches
              </button>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** The picked branch on the map, next to another one if asked. */
function Branch({
  path,
  other,
  setOther,
  picking,
  setPicking,
}: {
  path: Path;
  other: Path | null;
  setOther: (p: Path | null) => void;
  picking: boolean;
  setPicking: (p: boolean) => void;
}) {
  const { M, Q, V, H, side, open, go, frames } = usePlaycall();
  const { pool } = useRounds();
  const att = side === "att";
  const T = M.them.name;
  const parts = useMemo(() => {
    const from = (p: Path) => (p.length > 1 ? (r: Round) => M.fight(r)?.t ?? 20 : () => 20);
    const rs = V.branch(pool, path);
    const B = other ? V.branch(pool, other) : null;
    const heatOf = (L: Round[], p: Path) => H.density(H.points(L, from(p)), 2.3);
    const heat: HeatLayer = B && other ? { a: heatOf(rs, path), b: heatOf(B, other), less: INK } : { a: heatOf(rs, path) };
    return { rs, B, from: from(path), heat };
  }, [M, V, H, pool, path, other]);
  const { rs, B } = parts;
  const mix = M.mix(rs);
  const z = M.topSite(mix);
  const j = Q.judge(rs, endsAt(z), Q.share(pool, z), pool);
  const parent = path.length > 1 ? V.branch(pool, path.slice(0, -1)).length : pool.length;
  const until = (r: Round) => Math.min(path.length > 1 ? parts.from(r) + 15 : 35, r.pt || r.dur, r.dur);
  const plant = median(rs.map((r) => r.pt));
  const title = path.join(", ");
  const second = path.length > 1 ? Math.round(median(rs.map(parts.from)) ?? 20) : 20;
  return (
    <aside className="branch">
      <div>
        <h2>{title}</h2>
        {other && (
          <h2 className="branch-other">
            {other.join(", ")}
            <button className="x" onClick={() => setOther(null)} aria-label="Stop comparing">
              ×
            </button>
          </h2>
        )}
      </div>
      <Fit className="branch-map">
        {(w, h) => (
          <Field w={w} h={h} box={frames.full} heat={parts.heat}>
            {!B && <Moves rs={rs} from={parts.from} to={until} who={att ? undefined : five} cap={3} min={0.35} />}
          </Field>
        )}
      </Fit>
      <p className="small">
        {B
          ? "Pink: more of the first. White: more of the second."
          : `${T} ${path.length > 1 ? "when the first fight lands, arrows show the next 15 s" : "at 1:20, arrows show the next 15 s"}`}
      </p>
      {B ? (
        <div className="branch-compare">
          <Ends mix={mix} h={28} color={(k) => (k === "no" ? "#3A1F2C" : "#B34A5C")} />
          <Ends mix={M.mix(B)} h={28} color={(k) => (k === "no" ? "#1E2D47" : "#5B7296")} />
          {[...M.sites.map((s) => [`Plant ${s}`, s]), ["No plant", "no"], [`${T} win`, "win"]].map(([label, k]) => {
            const f = endsAt(k);
            const [a, b] = [rs.filter(f).length, B.filter(f).length];
            return (
              <div key={k}>
                <b>{pct(a, rs.length)}%</b>
                <span>{label}</span>
                <b>{pct(b, B.length)}%</b>
                <em>{gap(a, rs.length, b, B.length).clear ? "Clear gap" : "Could be chance"}</em>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <Row gap={16} align="flex-end">
            <span className="hero">
              {rs.length}
              <i> {rs.length === 1 ? "round" : "rounds"}</i>
            </span>
            <span className="branch-share">
              {pct(rs.length, parent)}% of {path.length > 1 ? path[path.length - 2] : att ? "attack rounds" : "defense rounds"}
              {path.length > 1 && (
                <>
                  <br />
                  {pct(rs.length, pool.length)}% of all
                </>
              )}
            </span>
          </Row>
          <Ends
            mix={mix}
            read={j.verdict === "held" || j.verdict === "lean" ? z : ""}
            h={30}
            onPick={(k) => open({ title, sub: endsText(k), rs, hit: endsAt(k), base: Q.share(pool, k), t: second })}
          />
          <div className="branch-facts">
            <span>
              {att ? "Plant" : "They plant"} {z}
              <b>
                {j.k} of {j.n}
              </b>
              <VerdictMark v={j.verdict} />
            </span>
            <span>
              {T} win
              <b>
                {mix.w} of {mix.n}
              </b>
            </span>
            <span>
              Plant at<b>{plant === null ? "–" : clock(plant)}</b>
            </span>
          </div>
        </>
      )}
      <Row gap={18} wrap>
        <button
          className="act"
          onClick={() => open({ title, sub: att ? `Plants ${z}` : `They plant ${z}`, rs, hit: endsAt(z), base: Q.share(pool, z), t: second })}
        >
          Open {plural(rs.length, "round")}
        </button>
        <button className={cx("link", picking && "waiting")} onClick={() => setPicking(!picking)}>
          {picking ? "Click a second branch" : "Compare with another"}
        </button>
        {att && (
          <button className="link" onClick={() => go("/endings", { path })}>
            Two endings
          </button>
        )}
      </Row>
    </aside>
  );
}
