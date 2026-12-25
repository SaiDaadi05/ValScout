"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { swapAgent } from "@/lib/plan/edit";
import type { Slot } from "@/lib/plan/types";
import { ScaleCheck } from "../ScaleCheck";
import { useSize } from "../playcall/kit";
import { Canvas, hands } from "./Canvas";
import { CheckOver, CheckPanel, CheckUnder, useCheck } from "./Check";
import { ClockPanel } from "./ClockPanel";
import { type Tab, desk } from "./desk";
import { Ic } from "./Ic";
import { Compare } from "./Compare";
import { Inspector } from "./Inspector";
import { onKeyDown, onKeyUp } from "./keys";
import { AgentPicker, Kit } from "./Kit";
import { LayerPanel, NotesPanel } from "./LayerPanel";
import { Library } from "./Library";
import { useZoomStep } from "./MapArt";
import { Asking, Keys, Present } from "./Over";
import { RoundCard } from "./Recorded";
import { useStore } from "./store";
import { ThemOver, ThemPanel, ThemUnder, UsedToo, useThem } from "./Them";
import { Corner, Note, Top } from "./Top";
import { Menu, StyleBar, Tools, Typing } from "./Tools";
import { View3D } from "./View3D";

export interface Fives {
  us: Slot[];
  them: Slot[];
  usName?: string;
  against?: { id: string; name: string };
  /** the side we play in a new plan */
  side: "atk" | "def";
}

const never = () => () => {};
/** ?debug=scale: a grid in metres and the numbers behind the map, to check sizes by eye. */
const useScaleCheck = () => useSyncExternalStore(never, () => new URLSearchParams(window.location.search).get("debug") === "scale", () => false);
function ScaleNumbers({ map, gridM, setGridM }: { map: string; gridM: number; setGridM: (m: number) => void }) {
  const m = useStore(desk.doc, (d) => d?.m);
  const z = useStore(desk.view, (v) => v.z);
  const [hover, setHover] = useState<[number, number] | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const h = hands.now;
      if (h && m && (e.target as Element).closest?.("[data-testid=board-2d]")) setHover(m.tf.boxToWorld(h.box(h.at(e))));
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [m]);
  return m ? (
    <div className="b2-scalecheck" data-ui="">
      <ScaleCheck.Panel tf={m.tf} map={map} zoom={z / desk.base()} pxPerM={m.unit * z} hover={hover} gridM={gridM} setGridM={setGridM} />
    </div>
  ) : null;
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
  const zoom = useZoomStep(desk.view);
  const turn = useStore(desk.view, (v) => Math.round(v.turn / 10) * 10);
  const looking = side && ready && ui.tab;
  const s = useThem(looking === "them" || (ready && ui.show.usual));
  const c = useCheck(looking === "check");
  const debug = useScaleCheck();
  const [gridM, setGridM] = useState(5);
  const [seen, setSeen] = useState({ seen: true, runs: true });
  const layers = c
    ? { under: <CheckUnder c={c} show={seen} />, over: <CheckOver c={c} show={seen} /> }
    : s
      ? { under: <ThemUnder s={s} />, over: <ThemOver s={s} zoom={zoom} turn={turn} faint={looking !== "them"} />, plan: looking === "them" ? 0.38 : 1 }
      : undefined;
  const man = swap && page?.objs.find((o) => o.id === swap.id);
  const tabs: [Tab, string][] = [
    ["clock", "Clock"],
    ["map", "On the map"],
    ["them", `${doc?.hist.now.against?.name ?? fives.against?.name ?? "They"} here`],
    ["check", "Check"],
    ["notes", "Notes"],
  ];
  return (
    <div className="b2" data-ready={ready || undefined} inert={!!doc && !ready}>
      {kit && <Kit />}
      <div className="b2-mid" ref={mid}>
        {ui.view3d && <View3D map={map} />}
        {ui.view3d ? null : <Canvas
          layers={debug && doc ? { ...layers, over: <><ScaleCheck.Grid tf={doc.m.tf} spacingM={gridM} zoom={zoom} />{layers?.over}</> } : layers}
          over={
            <>
              <Corner />
              <Typing />
              {ui.menu && <Menu onAgent={(id, x, y) => setSwap({ id, x, y })} />}
            </>
          }
        />}
        <Tools />
        <Top narrow={w < 860} />
        <StyleBar />
        <Note />
        {debug && <ScaleNumbers map={map} gridM={gridM} setGridM={setGridM} />}
        {ready && page && !page.objs.length && ui.tool === "select" && !ui.armed && !(side && ui.tab === "clock") && (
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
            {ui.tab === "clock" && doc && <RoundCard plan={doc.hist.now} />}
            {(ui.tab === "clock" || ui.tab === "map") && <Inspector extra={(o) => doc && <UsedToo ability={o.ability} agent={o.agent} team={o.team} plan={doc.hist.now} />} />}
            {ui.tab === "clock" && <ClockPanel />}
            {ui.tab === "map" && <LayerPanel />}
            {ui.tab === "them" && doc && page && <ThemPanel s={s} plan={doc.hist.now} pageId={page.id} />}
            {ui.tab === "check" && c && <CheckPanel c={c} show={seen} setShow={(p) => setSeen((v) => ({ ...v, ...p }))} />}
            {ui.tab === "notes" && <NotesPanel />}
          </div>
        </aside>
      )}
      {ready && ui.over === "library" && <Library />}
      {ready && ui.over === "compare" && <Compare />}
      {ready && ui.over === "present" && <Present />}
      {ui.over === "keys" && <Keys />}
      {ui.asking && <Asking />}
    </div>
  );
}
