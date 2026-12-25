"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { lower } from "@/lib/playcall/math";
import { noRead, type Read } from "@/lib/playcall/reads";
import { title } from "@/lib/format";
import { OUR } from "./colors";
import { Field, Formation } from "./field";
import { Agent, cx, Ends, Fit, useSince, useSize } from "./kit";
import { usePlaycall } from "./PlaycallContext";
import { quote, ReadMap, useReadData } from "./ReadMap";

/** Marks a line the staff have not looked at yet. */
export const Suggested = ({ ok }: { ok: boolean }) => (ok ? null : <em className="suggested">suggested</em>);

/** Full screen for the team meeting: one read a slide. Arrow keys or the dots change the slide. */
export function Present({ close }: { close: () => void }) {
  const { M, H, Q, plan, calls, readById, frames, map } = usePlaycall();
  const dataOf = useReadData();
  const { line } = useSince();
  const [i, set] = useState(0);
  const [ref, w, h] = useSize();
  const box = useRef<HTMLDivElement>(null);
  const reads = plan.map(readById).filter((x): x is Read => !!x);
  const n = reads.length + 1;
  useEffect(() => {
    box.current?.focus();
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (["ArrowRight", " ", "PageDown"].includes(e.key)) set((v) => Math.min(n - 1, v + 1));
      else if (["ArrowLeft", "PageUp"].includes(e.key)) set((v) => Math.max(0, v - 1));
      else if (e.key === "Escape") close();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [n, close]);
  const s = Math.max(0.5, Math.min(w / 1600, h / 860));
  const attack = useMemo(() => Q.pool(M.them, 0), [Q, M]);
  const latest = useMemo(() => attack.filter((r) => r.recent), [attack]);
  const heat = useMemo(() => ({ points: H.points(attack, 20), sigma: 2.2 }), [H, attack]);
  const x = reads[i - 1];
  const d = x && dataOf(x);
  const c = x && calls(x.id);
  return (
    <div className="app-present no-print" ref={box} tabIndex={-1} role="dialog" aria-label="Presentation">
      <div ref={ref} style={{ position: "absolute", inset: 0 }}>
        {w > 0 && (
          <div className="pc" style={{ width: w / s, height: h / s, transform: `scale(${s})`, transformOrigin: "0 0" }}>
            <div className="present">
              {!x || !d || !c ? (
                <div className="slide-first">
                  <Fit>
                    {(a, b) => (
                      <Field w={a} h={b} box={frames.full} heat={heat}>
                        <Formation rs={latest} t={20} names={M.them.lineup} r={26} second={false} everyone />
                      </Field>
                    )}
                  </Fit>
                  <div>
                    <h1>
                      {M.them.name}, {title(map ?? "")}
                    </h1>
                    <ol>
                      {reads.map((r, k) => (
                        <li key={r.id}>
                          <button onClick={() => set(k + 1)}>{calls(r.id).say.replace(/\.$/, "")}</button>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              ) : (
                <div className="slide" key={i}>
                  <Fit>{(a, b) => <ReadMap x={x} d={d} w={a} h={b} box={frames.full} sigma={2.2} />}</Fit>
                  <div>
                    <span className="side-note">{x.side === "att" ? "We defend" : "We attack"}</span>
                    <h1>{x.name}</h1>
                    {noRead(d) ? (
                      <div className="slide-count nr">No read</div>
                    ) : (
                      <div className="slide-count">
                        {d.judge.k}
                        <i> of {d.judge.n}</i>
                      </div>
                    )}
                    <p>
                      {noRead(d)
                        ? `${d.judge.n} rounds, no side stands out`
                        : `${x.side === "att" ? `plant ${x.z}` : lower(x.want)}${line(d.judge) ? `. ${line(d.judge)}` : ""}`}
                    </p>
                    {x.side === "att" && <Ends mix={d.mix} read={noRead(d) ? "" : x.z} h={40} fs={20} />}
                    <div className="say">{quote(c.say)}</div>
                    <p className="slide-action">
                      {c.to && <Agent a={M.agentNow(M.us, c.to)} size={48} color={OUR} tip={c.to} />}
                      <span>
                        {c.act} <Suggested ok={c.ok} />
                      </span>
                    </p>
                  </div>
                </div>
              )}
              <div className="slide-nav">
                <button onClick={() => set(Math.max(0, i - 1))} disabled={!i}>
                  Back
                </button>
                <div>
                  {Array.from({ length: n }, (_, k) => (
                    <button key={k} aria-label={`Slide ${k + 1}`} className={cx(k === i && "on")} onClick={() => set(k)} />
                  ))}
                </div>
                <button onClick={() => set(Math.min(n - 1, i + 1))} disabled={i === n - 1}>
                  Next
                </button>
                <button className="close" onClick={close}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
