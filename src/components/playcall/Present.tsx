"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { lower } from "@/lib/playcall/math";
import { noRead, type Read } from "@/lib/playcall/reads";
import { title } from "@/lib/format";
import { OUR } from "./colors";
import { Field, Formation } from "./field";
import { Agent, cx, Ends, Fit, useSince, useSize } from "./kit";
import { usePlaycall } from "./PlaycallContext";
import { quote, ReadMap, useReadData } from "./ReadMap";
import { useFrameScale } from "./Stage";

/** Marks a line the staff have not looked at yet. */
export const Suggested = ({ ok }: { ok: boolean }) => (ok ? null : <em className="suggested">suggested</em>);

/** Slides are drawn for a screen of 1600 by 860 and scaled to the one they are on, never below a readable size. */
const SMALLEST = 0.85;
/** The smallest slide with the words next to the map. */
const BESIDE = { width: 1300, height: 700 };

/**
 * The full screen of a presentation: arrow keys or the dots change the slide. With `print`, all slides are laid out one a
 * sheet when somebody prints.
 */
export function Slides({ count, close, label, children, print }: { count: number; close: () => void; label: string; children: (i: number, set: (i: number) => void) => ReactNode; print?: boolean }) {
  const [i, set] = useState(0);
  const [ref, w, h] = useSize();
  const { zoom } = useFrameScale();
  const [printing, setPrinting] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const n = count;
  useEffect(() => {
    box.current?.focus();
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // somebody is rewriting a line
      if ((e.target as HTMLElement).isContentEditable) return;
      if (["ArrowRight", " ", "PageDown"].includes(e.key)) set((v) => Math.min(n - 1, v + 1));
      else if (["ArrowLeft", "PageUp"].includes(e.key)) set((v) => Math.max(0, v - 1));
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") box.current?.querySelector(".on-screen .present > :first-child")?.scrollBy({ top: e.key === "ArrowDown" ? 120 : -120 });
      else if (e.key === "Escape") close();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [n, close]);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    // the maps measure themselves before they draw
    const id = window.setTimeout(() => window.print(), 600);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);
  // the room without the zoom of the browser, so that zooming in makes a slide larger
  const s = Math.max(SMALLEST, Math.min((w * zoom) / 1600, (h * zoom) / 860));
  const stacked = w / s < BESIDE.width || h / s < BESIDE.height;
  const at = Math.min(i, n - 1);
  return (
    <div className={cx("app-present", printing ? "printing" : "no-print")} ref={box} tabIndex={-1} role="dialog" aria-label={label}>
      <div ref={ref} style={{ position: "absolute", inset: 0 }} className="on-screen">
        {w > 0 && (
          <div className="pc" style={{ width: w / s, height: h / s, transform: `scale(${s})`, transformOrigin: "0 0", "--room": `${h / s}px` } as CSSProperties}>
            <div className={cx("present", stacked && "stacked")}>
              {children(at, set)}
              <div className="slide-nav">
                <button onClick={() => set(Math.max(0, at - 1))} disabled={!at}>
                  Back
                </button>
                <div>
                  {Array.from({ length: n }, (_, k) => (
                    <button key={k} aria-label={`Slide ${k + 1}`} className={cx(k === at && "on")} onClick={() => set(k)} />
                  ))}
                </div>
                <button onClick={() => set(Math.min(n - 1, at + 1))} disabled={at === n - 1}>
                  Next
                </button>
                <span className="close">
                  {print && <button onClick={() => setPrinting(true)}>Print</button>}
                  <button onClick={close}>Close</button>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
      {printing && (
        <div className="print-deck">
          {Array.from({ length: n }, (_, k) => (
            <div key={k} className="pc">
              <div className="present">{children(k, set)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Full screen for the team meeting: one read a slide. */
export function Present({ close }: { close: () => void }) {
  const { M, H, Q, plan, calls, readById, frames, map } = usePlaycall();
  const dataOf = useReadData();
  const { line } = useSince();
  const reads = plan.map(readById).filter((x): x is Read => !!x);
  const attack = useMemo(() => Q.pool(M.them, 0), [Q, M]);
  const latest = useMemo(() => attack.filter((r) => r.recent), [attack]);
  const heat = useMemo(() => ({ points: H.points(attack, 20), sigma: 2.2 }), [H, attack]);
  return (
    <Slides count={reads.length + 1} close={close} label="Presentation">
      {(i, set) => {
        const x = reads[i - 1];
        const d = x && dataOf(x);
        const c = x && calls(x.id);
        return !x || !d || !c ? (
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
        );
      }}
    </Slides>
  );
}
