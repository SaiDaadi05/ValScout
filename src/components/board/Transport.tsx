"use client";

import { useSyncExternalStore } from "react";
import { downAt, phaseAt, stamp } from "@/lib/plan/clock";
import { PLANT_TIME } from "@/lib/plan/types";
import { cx, useDrag } from "../playcall/kit";
import { desk } from "./desk";
import { Ic } from "./Ic";
import { useStore } from "./store";

const minute = (f: () => void) => {
  const id = window.setInterval(f, 20000);
  return () => window.clearInterval(id);
};
const now = () => Math.floor(Date.now() / 20000);

/** The app's bottom bar on the Board: the clock of the open plan. */
export function Transport() {
  const doc = useStore(desk.doc, (d) => d);
  const { t, playing, rate } = useStore(desk.clock, (c) => c);
  useSyncExternalStore(minute, now, () => 0);
  const page = doc && (doc.hist.now.pages.find((g) => g.id === doc.page) ?? doc.hist.now.pages[0]);
  const drag = useDrag((x) => {
    if (!page) return;
    desk.pause();
    desk.seek(page.start + x * (page.end - page.start));
  });
  if (!doc || !page) return <span />;
  const span = page.end - page.start || 1;
  const st = stamp(t, downAt(page));
  const cur = phaseAt(page, t);
  const plant = page.plant && page.plant.t + PLANT_TIME > page.start ? [Math.max(page.start, page.plant.t), Math.min(page.end, page.plant.t + PLANT_TIME)] : null;
  const at = (s: number) => `${((s - page.start) / span) * 100}%`;
  return (
    <div className="b2-trans">
      <span className="tp">
        <button onClick={() => desk.hop(-1)} aria-label="Previous event" data-tip="Previous event (,)">
          <Ic n="prev" s={16} />
        </button>
        <button className="pl" onClick={desk.play} aria-label={playing ? "Pause" : "Play"} data-tip={playing ? "Pause (Enter)" : "Play (Enter)"}>
          <Ic n={playing ? "pause" : "play"} s={17} />
        </button>
        <button onClick={() => desk.hop(1)} aria-label="Next event" data-tip="Next event (.)">
          <Ic n="next" s={16} />
        </button>
        <b className={cx("mono", st.spike && "gold")} data-testid="clock" data-tip={st.spike ? "Until the spike goes off" : st.buy ? "Until the barriers drop" : "On the round clock"}>
          {st.s}
        </b>
      </span>
      <div className="phases" role="slider" tabIndex={0} aria-label="Time" aria-valuemin={page.start} aria-valuemax={page.end} aria-valuenow={Math.round(t)} aria-valuetext={`${st.s}, ${cur?.name ?? ""}`} {...drag}>
        {page.phases.map((p, i) => {
          const end = page.phases[i + 1]?.t ?? page.end;
          return (
            <span key={p.id} className={cx(p === cur && "on")} style={{ left: at(p.t), width: `calc(${((end - p.t) / span) * 100}% - 2px)` }}>
              {p.name}
            </span>
          );
        })}
        {plant && <u style={{ left: at(plant[0]), width: `${((plant[1] - plant[0]) / span) * 100}%` }} />}
        <i style={{ left: at(t) }} />
      </div>
      <span className="seg" role="group" aria-label="Speed">
        {[0.5, 1, 2, 4].map((r) => (
          <button key={r} className={r === rate ? "on" : ""} aria-pressed={r === rate} onClick={() => desk.speed(r)}>
            {r}×
          </button>
        ))}
      </span>
      <span className={cx("b2-saved", doc.saved === false && "bad")} data-testid="saved">
        {doc.saved === false ? "Not saved: this browser is out of room" : doc.dirty ? "Saving" : doc.saved ? `Saved ${new Date(doc.saved).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : ""}
      </span>
    </div>
  );
}
