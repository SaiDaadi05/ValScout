"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clock, pct, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { useBring } from "../board2d/bring";
import { RoundMap } from "./field";
import { ByMatch, Col, cx, Fit, PlayButton, Row, Seg, Slider, usePlay } from "./kit";
import { usePlaycall, type EvidenceRequest } from "./PlaycallContext";

type Show = "all" | "fit" | "miss" | "now";

/** Every number opens this: the rounds behind it, which fit, which do not, and what each looked like. */
export function Evidence({ e, close }: { e: EvidenceRequest; close: () => void }) {
  const { Q, M, frames, go } = usePlaycall();
  const box = useRef<HTMLElement>(null);
  const [show, setShow] = useState<Show>("all");
  const [picked, setPicked] = useState<string | null>(null);
  const hit = e.hit ?? ((r: Round) => !!r.w);
  const all = e.rs;
  const rs = all.filter((r) => (show === "fit" ? hit(r) : show === "miss" ? !hit(r) : show === "now" ? r.recent : true));
  const r = rs.find((x) => x.id === picked) ?? rs[0];
  const secondOf = (x: Round) => Math.max(0, (typeof e.t === "function" ? e.t(x) : e.t) ?? 20);
  const j = useMemo(() => Q.judge(all, e.hit ?? ((x: Round) => !!x.w), e.base ?? 0.5), [Q, all, e]);
  const T = all[0]?.T ?? M.them;
  const recent = all.filter((x) => x.recent);
  const won = all.filter((x) => x.w).length;
  useEffect(() => box.current?.focus(), []);
  return (
    <aside className="evidence no-print" role="dialog" aria-label="Rounds behind this number" ref={box} tabIndex={-1}>
      <Row justify="space-between" align="flex-start">
        <div>
          <h2>{e.title}</h2>
          {e.sub && <p>{e.sub}</p>}
        </div>
        <button className="x" onClick={close} aria-label="Close">
          ×
        </button>
      </Row>
      {!all.length ? (
        <p>No rounds match.</p>
      ) : (
        <>
          <Row gap={20} align="flex-end">
            <div className="big">
              {j.k}
              <i> of {j.n}</i>
            </div>
            <Col gap={5} grow={1}>
              <ByMatch judge={j} team={T} width={340} height={34} />
              <span className="small">
                {T.since && `${recent.filter(hit).length} of ${recent.length} ${T.since.text}. `}
                {T.name} won {won} of these {j.n}
                {j.without && `. ${pct(j.without[0], 1)} to ${pct(j.without[1], 1)}% if any one match is dropped`}
              </span>
            </Col>
          </Row>
          <Row>
            <Seg
              label="Show"
              value={show}
              on={setShow}
              options={[
                ["all", `All ${j.n}`],
                ["fit", `Fits ${j.k}`],
                ["miss", `Does not ${j.n - j.k}`],
                ...(T.since ? [["now", `${T.since.label} ${recent.length}`] as const] : []),
              ]}
            />
          </Row>
          {j.n < 8 && (
            <div className="few">
              Only {plural(j.n, "round")}. Watch {j.n === 1 ? "it" : "them"}, do not plan around {j.n === 1 ? "it" : "them"}.
            </div>
          )}
          <Row align="stretch" gap={18} grow={1} style={{ minHeight: 0 }}>
            <div className="evidence-list">
              {rs.map((x) => (
                <button key={x.id} className={cx(x === r && "on")} onClick={() => setPicked(x.id)}>
                  <i className={cx(hit(x) && "y")} />
                  <span>{M.roundTag(x)}</span>
                  <em>{e.about ? e.about(x) : x.site ? `Plants ${x.site}` : "No plant"}</em>
                  <em>{x.w ? "Won" : "Lost"}</em>
                </button>
              ))}
              {!rs.length && <p className="faint">None</p>}
            </div>
            {r && <Preview key={r.id} r={r} start={secondOf(r)} onOpen={(t) => go("/round", { round: { id: r.id, t } })} box={frames.full} />}
          </Row>
        </>
      )}
    </aside>
  );
}

function Preview({ r, start, onOpen, box }: { r: Round; start: number; onOpen: (t: number) => void; box: readonly [number, number, number, number] }) {
  const { M } = usePlaycall();
  const max = Math.min(120, r.dur);
  const p = usePlay(max, Math.min(start, max), 4);
  const bring = useBring();
  return (
    <Col gap={10} style={{ width: 316 }}>
      <Fit>{(w, h) => <RoundMap r={r} t={p.t} w={w} h={h} names={false} size={24} box={box} />}</Fit>
      <Row gap={10}>
        <PlayButton p={p} size={30} />
        <Slider
          value={p.t}
          max={max}
          on={(t) => {
            p.stop();
            p.set(t);
          }}
        />
        <span className="mono" style={{ width: 46 }}>
          {clock(p.t, r.pt)}
        </span>
      </Row>
      <div className="small">
        {M.roundName(r)}. {r.T.name} {r.w ? "won" : "lost"}
        {r.site && r.pt !== null ? `, planted ${r.site} at ${clock(r.pt)}` : ""}.
      </div>
      <Row gap={8}>
        <button className="act" onClick={() => onOpen(p.t)} style={{ textAlign: "center", flex: 1 }}>
          Open in Round
        </button>
        <button className="act quiet" onClick={() => void bring.round(r, p.t)} data-tip="Put it on the board|As a plan you can change" style={{ textAlign: "center", flex: 1 }}>
          On the board
        </button>
      </Row>
    </Col>
  );
}
