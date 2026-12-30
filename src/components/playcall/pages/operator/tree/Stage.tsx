import { ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type EdgeTypes, type Node as RFNode, type NodeTypes } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Director } from "./director";
import { Nerve, Stem, Threads } from "./edges";
import { placeLabels } from "./labels";
import { live, settle } from "./live";
import { CanopyNode, MapNode, PosNode, RoundNode, SideNode, TeamNode } from "./nodes";
import { sceneOf } from "./scene";
import { get, go, set, subscribe, up } from "./store";

const nodeTypes = { team: TeamNode, map: MapNode, canopy: CanopyNode, side: SideNode, pos: PosNode, round: RoundNode } as NodeTypes;
const edgeTypes = { stem: Stem, nerve: Nerve, threads: Threads } as EdgeTypes;

interface Room {
  ui: number;
  /** size of the canvas without the zoom of the browser, or 0 */
  fullW: number;
  fullH: number;
}
function Flow({ ui, fullW, fullH }: Room) {
  const [picture, draw] = useState<{ nodes: RFNode[]; edges: Edge[] }>({ nodes: [], edges: [] });
  const host = useRef<HTMLDivElement>(null);
  const rf = useReactFlow();
  const held = useRef<Director | null>(null);

  useLayoutEffect(() => {
    const el = host.current!;
    let nodes: RFNode[] = [];
    const scale = (z: number) => el.style.setProperty("--iz", String(1 / z));
    const dir = new Director({
      nodes: (n) => (nodes = n),
      // nodes, threads and camera have to land in the same frame, or they drift apart while flying
      edges: (edges) => flushSync(() => draw({ nodes, edges })),
      viewport: (v) => {
        scale(v.zoom);
        void rf.setViewport(v);
      },
      settled: settle,
    });
    held.current = dir;
    live.dir = dir;
    live.host = el;
    const show = (seconds: number) => {
      const s = get();
      const scene = sceneOf(s, dir.fullW || dir.w);
      const v = dir.frame(scene);
      placeLabels(scene, dir, v.zoom, v.x, v.y);
      dir.show(scene, seconds);
    };
    const off = subscribe((s, was) => {
      if (s.focus !== was.focus || s.tree !== was.tree || s.all !== was.all) queueMicrotask(() => show(s.team !== was.team ? 0.7 : s.all !== was.all ? 0.45 : 0.95));
    });
    let sized = false;
    const watch = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (!width || !height || (width === dir.w && height === dir.h)) return;
      dir.w = width;
      dir.h = height;
      queueMicrotask(() => {
        show(0);
        if (!sized) el.classList.add("ready");
        sized = true;
      });
    });
    watch.observe(el);
    const by = (e: Event) => {
      const f = (e as CustomEvent<number>).detail;
      const v = dir.view;
      dir.release();
      const zoom = Math.max(0.05, Math.min(80, v.zoom * f));
      const k = zoom / v.zoom;
      const next = { x: dir.w / 2 - (dir.w / 2 - v.x) * k, y: dir.h / 2 - (dir.h / 2 - v.y) * k, zoom };
      dir.moved(next);
      scale(zoom);
      void rf.setViewport(next);
      if (!deeper(dir, k) && dir.scene) {
        placeLabels(dir.scene, dir, zoom, next.x, next.y);
        settle();
      }
    };
    window.addEventListener("zoom-by", by);
    return () => {
      window.removeEventListener("zoom-by", by);
      off();
      watch.disconnect();
      dir.stop();
      if (live.dir === dir) live.dir = null;
    };
  }, [rf]);

  // it only changes with the window, and then the canvas is measured and laid out again. rf: a new Director needs it too
  useLayoutEffect(() => {
    if (held.current) Object.assign(held.current, { ui, fullW, fullH });
  }, [ui, fullW, fullH, rf]);

  const from = useRef(1);
  return (
    <div ref={host} className="stage">
      <ReactFlow
        nodes={picture.nodes}
        edges={picture.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodeOrigin={[0.5, 0.5]}
        minZoom={0.05}
        maxZoom={80}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomOnDoubleClick={false}
        // a hand moves a little between press and release: that is still a click
        paneDragThreshold={8}
        autoPanOnNodeFocus={false}
        elevateNodesOnSelect={false}
        forceColorMode="dark"
        attributionPosition="bottom-left"
        onNodeClick={(_, n) => {
          const id = (n.data.go as string) ?? n.id;
          go(id);
        }}
        onNodeMouseEnter={(_, n) => set({ hover: n.id })}
        onNodeMouseLeave={() => set({ hover: null })}
        onFocus={(e) => {
          const at = e.target as HTMLElement;
          const id = at.matches(".react-flow__node:focus-visible") && at.dataset.id;
          const dir = held.current;
          if (!id || !dir?.scene || !dir.reveal(id)) return;
          placeLabels(dir.scene, dir, dir.view.zoom, dir.view.x, dir.view.y);
          settle();
        }}
        onKeyDown={(e) => {
          const id = (e.target as HTMLElement).closest?.<HTMLElement>(".react-flow__node")?.dataset.id;
          if (id && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            go(id);
          }
        }}
        onMoveStart={(e) => {
          if (!e) return;
          held.current?.release();
          from.current = held.current?.view.zoom ?? 1;
        }}
        onMove={(e, v) => {
          if (!e) return;
          held.current?.moved(v);
          host.current?.style.setProperty("--iz", String(1 / v.zoom));
        }}
        onMoveEnd={(e, v) => {
          const dir = held.current;
          if (!e || !dir?.scene) return;
          dir.moved(v);
          const box = host.current!.getBoundingClientRect();
          const aim = "clientX" in e ? { x: e.clientX - box.left, y: e.clientY - box.top } : undefined;
          if (!deeper(dir, v.zoom / from.current, aim)) {
            placeLabels(dir.scene, dir, v.zoom, v.x, v.y);
            settle();
          }
        }}
      />
    </div>
  );
}
/** Semantic zoom: zooming far enough into the node under the pointer, or in the middle, opens it, zooming far enough out goes back up. */
function deeper(dir: Director, change: number, aim = { x: dir.w / 2, y: dir.h / 2 }) {
  const s = dir.scene!;
  const v = dir.view;
  if (change < 0.98 && v.zoom < Math.min(dir.fitted, dir.whole) * 0.62) {
    const n = get().byId.get(s.focus);
    if (n?.parent) return up(), true;
    return false;
  }
  if (change < 1.02 || v.zoom < dir.fitted * 1.5) return false;
  const [cx, cy] = [(aim.x - v.x) / v.zoom, (aim.y - v.y) / v.zoom];
  let best: { id: string; d: number } | null = null;
  for (const i of s.items) {
    const g = dir.geo.get(i.id);
    if (!g || i.hit === false || !i.id.startsWith(s.focus) || i.id === s.focus || !get().byId.has(i.id)) continue;
    const d = Math.hypot(g.x - cx, g.y - cy);
    if (g.r * v.zoom > Math.min(dir.w, dir.h) * 0.13 && d < g.r * 1.6 && (!best || d < best.d)) best = { id: i.id, d };
  }
  if (!best) return false;
  go(best.id);
  return true;
}

export function Stage(room: Room) {
  useEffect(() => () => set({ hover: null }), []);
  return (
    <ReactFlowProvider>
      <Flow {...room} />
    </ReactFlowProvider>
  );
}
