"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { downAt, phaseAt, phaseEnd, stamp } from "@/lib/plan/clock";
import { type View, slide, zoomAt } from "@/lib/plan/view";
import { isSwipe, wheelReader, wheelZoom } from "@/lib/wheel";
import { cx, useSize } from "../playcall/kit";
import { desk } from "./desk";
import { KEYS } from "./keys";
import { STILL, Still, fitted } from "./Still";
import { useStore } from "./store";

/** Every shortcut. */
export function Keys() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const close = () => desk.ui.patch({ over: null });
  return (
    <div className="b2-dim" onClick={close}>
      <div className="b2-keys" role="dialog" aria-label="Shortcuts" onClick={(e) => e.stopPropagation()}>
        {KEYS.map(([name, list]) => (
          <section key={name}>
            <h3>{name}</h3>
            {list.map(([what, k]) => (
              <span key={what}>
                {what}
                <kbd>{k.replace(/mod /g, mac ? "⌘" : "Ctrl ").replace(/⇧ /g, mac ? "⇧" : "Shift ")}</kbd>
              </span>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

/** Steps that take a lot away ask first. */
export function Asking() {
  const asking = useStore(desk.ui, (u) => u.asking);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!asking) return;
    yes.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      desk.ui.patch({ asking: null });
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [asking]);
  if (!asking) return null;
  const n = desk.objs.length;
  const no = () => desk.ui.patch({ asking: null });
  return (
    <div className="b2-dim" onClick={no}>
      <div className="b2-ask" role="alertdialog" aria-label="Clear the map" onClick={(e) => e.stopPropagation()}>
        <b>Clear everything on this page?</b>
        <span>
          {n} {n === 1 ? "thing goes" : "things go"}, and the plant. The plan as it is now is kept as a version.
        </span>
        <div className="b2-acts">
          <button ref={yes} className="b2-btn" onClick={() => { no(); desk.clear("all"); }}>
            Clear the map
          </button>
          <button className="b2-btn b2-lite" onClick={no}>
            Keep it
          </button>
        </div>
      </div>
    </div>
  );
}

/** Wheel, pinch and drag on a picture of the map. Without a view of its own it shows the whole map. */
export function useLook(home: View | null) {
  const [own, setOwn] = useState<{ home: View; view: View } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const view = home && own?.home === home ? own.view : home;
  const now = useRef(view);
  useEffect(() => {
    now.current = view;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || !home) return;
    const read = wheelReader();
    const at = (e: { clientX: number; clientY: number }): [number, number] => {
      const b = el.getBoundingClientRect();
      const k = b.width / (el.offsetWidth || 1) || 1;
      const x = (e.clientX - b.left) / k;
      // two windows side by side move together
      return [x > home.w ? x - home.w - 1 : x, (e.clientY - b.top) / k];
    };
    const put = (v: View) => {
      now.current = v;
      setOwn({ home, view: v });
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = now.current!;
      put(read(e) === "slide" && isSwipe(e) ? slide(v, -e.deltaX, -e.deltaY) : zoomAt(v, wheelZoom(e), at(e), home.z * 0.8));
    };
    let last: [number, number] | null = null;
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest("button,[data-ui]")) return;
      last = at(e);
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const q = at(e);
      put(slide(now.current!, q[0] - last[0], q[1] - last[1]));
      last = q;
    };
    const up = () => (last = null);
    const back = () => setOwn(null);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("dblclick", back);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("dblclick", back);
    };
  }, [home]);
  return [ref, view] as const;
}

/** The plan for the whole room: the map as large as it goes, the call and the clock. */
export function Present() {
  const doc = useStore(desk.doc, (d) => d);
  const c = useStore(desk.clock, (x) => x);
  const show = useStore(desk.ui, (u) => u.show);
  const [box, w, h] = useSize();
  const [laser, setLaser] = useState(false);
  const [dot, setDot] = useState<[number, number][]>([]);
  const m = doc?.m;
  const plan = doc?.hist.now;
  const page = plan && (plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0]);
  const wide = w > 900;
  const home = useMemo(() => (m && w ? fitted(m, w, h, { l: wide ? Math.min(440, w * 0.26) : 30, r: 40, t: wide ? 40 : 150, b: 96 }) : null), [m, w, h, wide]);
  const [look, view] = useLook(home);
  useEffect(() => {
    const leave = () => desk.ui.patch({ over: null });
    const step = (way: 1 | -1) => {
      const g = desk.now!.page;
      const t = desk.t;
      desk.pause();
      const list = g.phases.map((p) => p.t);
      const to = way > 0 ? list.find((x) => x > t + 0.05) : [...list].reverse().find((x) => x < t - 0.6);
      desk.seek(to ?? (way > 0 ? g.end : g.start));
    };
    const pages = (way: 1 | -1) => {
      const n = desk.now!;
      const i = n.plan.pages.indexOf(n.page) + way;
      if (n.plan.pages[i]) {
        desk.toPage(n.plan.pages[i].id);
        desk.seek(n.plan.pages[i].start);
      }
    };
    const key = (e: KeyboardEvent) => {
      const act: Record<string, () => void> = {
        Escape: leave,
        " ": desk.play,
        ArrowRight: () => step(1),
        ArrowLeft: () => step(-1),
        PageDown: () => step(1),
        PageUp: () => step(-1),
        ArrowDown: () => pages(1),
        ArrowUp: () => pages(-1),
        l: () => setLaser((x) => !x),
        L: () => setLaser((x) => !x),
      };
      if (!act[e.key]) return;
      e.preventDefault();
      e.stopPropagation();
      act[e.key]();
    };
    const out = () => !document.fullscreenElement && leave();
    window.addEventListener("keydown", key, true);
    document.addEventListener("fullscreenchange", out);
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      window.removeEventListener("keydown", key, true);
      document.removeEventListener("fullscreenchange", out);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      desk.pause();
    };
  }, []);
  useEffect(() => {
    if (!laser || !dot.length) return;
    const id = setTimeout(() => setDot((d) => d.slice(1)), 45);
    return () => clearTimeout(id);
  }, [laser, dot]);
  if (!doc || !plan || !page || !m) return null;
  const t = c.t;
  const p = phaseAt(page, t);
  const s = stamp(t, downAt(page));
  return createPortal(
    <div className={cx("pc b2-present", laser && "laser")} ref={box} role="dialog" aria-label={`Presenting ${plan.name}`} data-testid="present">
      <div ref={look} className="pres-map" onPointerMove={(e) => laser && setDot((d) => [...d.slice(-14), [e.clientX, e.clientY]])}>
        {view && <Still m={m} plan={plan} page={page} t={t} view={view} show={{ ...STILL, cones: show.cones, callouts: show.callouts }} callouts r={Math.max(15, Math.min(24, h / 50))} text={Math.max(1, Math.min(1.5, h / 860))} />}
      </div>
      {laser && dot.length > 1 && (
        <svg className="pres-dot">
          <path d={`M${dot.map((q) => q.join(" ")).join("L")}`} fill="none" stroke="#FACC15" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
          <circle cx={dot[dot.length - 1][0]} cy={dot[dot.length - 1][1]} r={7} fill="#FDE68A" stroke="#0A1220" strokeWidth={1.5} />
        </svg>
      )}
      <div className="pres-t">
        <span className={cx("mono", s.spike && "gold")}>{s.s}</span>
        <h2>{p?.name}</h2>
        {(p?.note ?? "").split("\n").filter(Boolean).map((x, i) => (
          <p key={i}>{x}</p>
        ))}
        {!p?.note && page.notes && p === page.phases[0] && <p>{page.notes}</p>}
      </div>
      <div className="pres-n">
        <b>{plan.name}</b>
        {plan.pages.length > 1 && plan.pages.map((g) => (
          <button key={g.id} className={g === page ? "on" : ""} onClick={() => { desk.toPage(g.id); desk.seek(g.start); }}>
            {g.name}
          </button>
        ))}
      </div>
      <div className="pres-b">
        {page.phases.map((q) => {
          const end = phaseEnd(page, q.id);
          const k = Math.max(0, Math.min(1, (t - q.t) / (end - q.t || 1)));
          return (
            <button key={q.id} className={cx(q === p && "on")} onClick={() => { desk.pause(); desk.seek(q.t); }}>
              <i>
                <u style={{ width: `${k * 100}%` }} />
              </i>
              {q.name}
            </button>
          );
        })}
      </div>
      <div className="pres-k">
        <button onClick={desk.play}>
          <kbd>Space</kbd>
          {c.playing ? "pause" : "play"}
        </button>
        <span>
          <kbd>← →</kbd>step
        </span>
        <button onClick={() => setLaser(!laser)} aria-pressed={laser}>
          <kbd>L</kbd>laser
        </button>
        <button onClick={() => desk.ui.patch({ over: null })}>
          <kbd>Esc</kbd>leave
        </button>
      </div>
    </div>,
    document.body,
  );
}
