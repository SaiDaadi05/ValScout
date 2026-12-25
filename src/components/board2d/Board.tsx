"use client";

import { useEffect, useState } from "react";
import { swapAgent } from "@/lib/plan/edit";
import type { Slot } from "@/lib/plan/types";
import { useSize } from "../playcall/kit";
import { Canvas } from "./Canvas";
import { ClockPanel } from "./ClockPanel";
import { type Tab, desk } from "./desk";
import { Ic } from "./Ic";
import { Inspector } from "./Inspector";
import { onKeyDown, onKeyUp } from "./keys";
import { AgentPicker, Kit } from "./Kit";
import { LayerPanel, NotesPanel } from "./LayerPanel";
import { useStore } from "./store";
import { Corner, Note, Top } from "./Top";
import { Menu, StyleBar, Tools, Typing } from "./Tools";

export interface Fives {
  us: Slot[];
  them: Slot[];
  usName?: string;
  against?: { id: string; name: string };
  /** the side we play in a new plan */
  side: "atk" | "def";
}

/** The tactics board: kit, map, side panel. The bottom bar of the app carries its clock. */
export function Board({ map, fives }: { map: string; fives: Fives }) {
  const doc = useStore(desk.doc, (d) => d);
  const ui = useStore(desk.ui, (u) => u);
  const [mid, w] = useSize();
  const [swap, setSwap] = useState<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    desk.fives = fives;
    void desk.open(map).then(() => desk.ready());
  }, [map, fives]);
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && desk.flush();
    const blur = () => desk.ui.patch({ held: false });
    const left = () => !document.fullscreenElement && desk.ui.get().full && desk.ui.patch({ full: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", blur);
    window.addEventListener("pagehide", desk.flush);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("storage", desk.fromOtherTab);
    window.addEventListener("scout-board", desk.takeNew);
    document.addEventListener("fullscreenchange", left);
    return () => {
      desk.flush();
      desk.pause();
      desk.full(false);
      desk.ui.patch({ over: null, menu: null, armed: null, held: false });
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", blur);
      window.removeEventListener("pagehide", desk.flush);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("storage", desk.fromOtherTab);
      window.removeEventListener("scout-board", desk.takeNew);
      document.removeEventListener("fullscreenchange", left);
    };
  }, []);

  const ready = doc?.map === map;
  const side = ui.side && !ui.full;
  const kit = ui.kit && !ui.full;
  const page = doc && (doc.hist.now.pages.find((g) => g.id === doc.page) ?? doc.hist.now.pages[0]);
  const man = swap && page?.objs.find((o) => o.id === swap.id);
  const tabs: [Tab, string][] = [
    ["clock", "Clock"],
    ["map", "On the map"],
    ["notes", "Notes"],
  ];
  return (
    <div className="b2" data-ready={ready || undefined}>
      {kit && <Kit />}
      <div className="b2-mid" ref={mid}>
        <Canvas
          over={
            <>
              <Corner />
              <Typing />
              {ui.menu && <Menu onAgent={(id, x, y) => setSwap({ id, x, y })} />}
            </>
          }
        />
        <Tools />
        <Top narrow={w < 860} />
        <StyleBar />
        <Note />
        {ready && page && !page.objs.length && ui.tool === "select" && !ui.armed && (
          <div className="b2-start">
            <b>Drag an agent or an ability onto the map</b>
          </div>
        )}
        {kit && (
          <button className="b2-tuck left" aria-label="Hide the agents" data-tip="Hide the agents" onClick={() => desk.panels({ kit: false })}>
            <Ic n="left" s={12} />
          </button>
        )}
        {side && (
          <button className="b2-tuck right" aria-label="Hide the side panel" data-tip="Hide this panel" onClick={() => desk.panels({ side: false })}>
            <Ic n="right" s={12} />
          </button>
        )}
        {man?.kind === "agent" && (
          <AgentPicker
            title={`${desk.nameOf(man)} plays`}
            used={doc!.hist.now.rosters[man.team].map((s) => s.agent)}
            style={{ left: Math.min(swap!.x, w - 270), top: Math.min(swap!.y, 380) }}
            close={() => setSwap(null)}
            on={(a) => {
              desk.plan((p) => swapAgent(p, man.team, man.agent, a));
              setSwap(null);
            }}
          />
        )}
      </div>
      {side && (
        <aside className="b2-side" aria-label="Plan">
          <div className="b2-tabs" role="tablist">
            {tabs.map(([k, name]) => (
              <button key={k} role="tab" aria-selected={ui.tab === k} className={ui.tab === k ? "on" : ""} onClick={() => desk.ui.patch({ tab: k })}>
                {name}
              </button>
            ))}
          </div>
          <div className={`b2-body ${ui.tab}`}>
            {(ui.tab === "clock" || ui.tab === "map") && <Inspector />}
            {ui.tab === "clock" && <ClockPanel />}
            {ui.tab === "map" && <LayerPanel />}
            {ui.tab === "notes" && <NotesPanel />}
          </div>
        </aside>
      )}
    </div>
  );
}
