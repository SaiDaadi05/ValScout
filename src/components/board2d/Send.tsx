"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { title } from "@/lib/format";
import { downAt, phaseEnd, stamp } from "@/lib/plan/clock";
import { type PlanMap, calloutAt } from "@/lib/plan/maps";
import { pdfOf, type Sheet } from "@/lib/plan/pdf";
import { planFile } from "@/lib/plan/persist";
import type { AbilityObj, Page, Plan } from "@/lib/plan/types";
import { type Frame, webmOf } from "@/lib/plan/webm";
import { desk } from "./desk";
import { STILL, Still, bestTime, fitted } from "./Still";

const BG = "#070B12";
/** Size the map is laid out at. The picture is drawn sharper than this, not with smaller things on it. */
const [W, H] = [1920, 1080];

const data64 = async (url: string): Promise<string> => {
  const b = await (await fetch(url)).blob();
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });
};
/** Portraits are far larger than they are ever drawn: a small copy keeps every frame light. */
const small64 = async (url: string): Promise<string> => {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = Math.min(160, img.naturalWidth);
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL();
};
const kept = new Map<string, Promise<string>>();
const embed = (url: string, how = data64) => {
  let p = kept.get(url);
  if (!p) {
    p = how(url);
    p.catch(() => kept.delete(url));
    kept.set(url, p);
  }
  return p;
};
/** The page's own letters, so names in the picture look like on the board. */
async function fontCss(): Promise<string> {
  const want = ["--font-inter", "--font-mono"].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v).split(",")[0].replace(/["']/g, "").trim());
  const out: string[] = [];
  for (const s of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = s.cssRules;
    } catch {
      continue; // another site's sheet
    }
    for (const r of rules) {
      if (!(r instanceof CSSFontFaceRule)) continue;
      const family = r.style.getPropertyValue("font-family").replace(/["']/g, "").trim();
      const range = r.style.getPropertyValue("unicode-range");
      const src = /url\(["']?([^"')]+)["']?\)/.exec(r.style.getPropertyValue("src"));
      if (!want.includes(family) || !src || (range && !/U\+0{1,4}-0?0?FF/i.test(range))) continue;
      const url = await embed(new URL(src[1], s.href ?? location.href).href);
      out.push(`@font-face{font-family:"${family}";font-weight:${r.style.getPropertyValue("font-weight") || "400"};src:url(${url}) format("woff2")}`);
    }
  }
  return out.join("");
}

/** The drawing as a picture that stands on its own: icons and letters inside, line widths fixed. */
async function pictureOf(svg: SVGSVGElement, z: number, css: string, w: number, h: number): Promise<HTMLImageElement> {
  const c = svg.cloneNode(true) as SVGSVGElement;
  c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  c.setAttribute("width", String(w));
  c.setAttribute("height", String(h));
  const s = getComputedStyle(document.documentElement);
  c.setAttribute("style", `font-family:${getComputedStyle(document.body).fontFamily};--font-mono:${s.getPropertyValue("--font-mono")}`);
  for (const e of c.querySelectorAll<SVGElement>("[style*='vector-effect']")) {
    // widths that ignore the zoom would come out thinner on a larger picture
    e.style.removeProperty("vector-effect");
    e.setAttribute("stroke-width", String(+(e.getAttribute("stroke-width") ?? 1) / z));
    const d = e.getAttribute("stroke-dasharray");
    if (d) e.setAttribute("stroke-dasharray", d.split(/[\s,]+/).map((x) => +x / z).join(" "));
  }
  for (const i of c.querySelectorAll("image")) {
    const src = i.getAttribute("href");
    if (src?.startsWith("/")) i.setAttribute("href", await embed(src, small64).catch(() => ""));
  }
  const st = document.createElementNS("http://www.w3.org/2000/svg", "style");
  st.textContent = css;
  c.prepend(st);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: "image/svg+xml" }));
  try {
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const font = (weight: number, px: number, mono = false) => `${weight} ${px}px ${mono ? getComputedStyle(document.documentElement).getPropertyValue("--font-mono") : getComputedStyle(document.body).fontFamily}`;
/** Breaks a line of words to fit. */
function wrap(x: CanvasRenderingContext2D, s: string, w: number): string[] {
  const out: string[] = [];
  for (const line of s.split("\n")) {
    let cur = "";
    for (const word of line.split(" ")) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && x.measureText(next).width > w) {
        out.push(cur);
        cur = word;
      } else cur = next;
    }
    out.push(cur);
  }
  return out;
}

interface Shot {
  page: Page;
  t: number;
}
const LEFT = 470;
/** Clock, phase and call beside the map, like in Present. */
function words(x: CanvasRenderingContext2D, plan: Plan, m: PlanMap, { page, t }: Shot, list: boolean) {
  const i = Math.max(0, page.phases.findLastIndex((p) => p.t <= t + 0.01));
  const p = page.phases[i];
  const s = stamp(t, downAt(page));
  x.textBaseline = "alphabetic";
  x.fillStyle = "#8195B3";
  x.font = font(600, 21);
  x.fillText(`${plan.name}${plan.pages.length > 1 ? `, ${page.name}` : ""}`, 56, 74);
  x.fillStyle = s.spike ? "#FACC15" : "#fff";
  x.font = font(700, 78, true);
  x.fillText(s.s, 52, 168);
  x.fillStyle = "#fff";
  x.font = font(780, 46);
  let y = 236;
  for (const l of wrap(x, p?.name ?? "", LEFT - 56)) {
    x.fillText(l, 56, y);
    y += 50;
  }
  x.font = font(500, 23);
  x.fillStyle = "#C9D7EC";
  y += 4;
  for (const l of p?.note ? wrap(x, p.note, LEFT - 40) : []) {
    if (y > H - 130) break;
    x.fillText(l, 56, y);
    y += 33;
  }
  if (list && p) {
    const end = phaseEnd(page, p.id);
    const used = page.objs.filter((o): o is AbilityObj => o.kind === "ability" && !o.hide && o.t >= p.t - 0.01 && o.t < end).sort((a, b) => a.t - b.t);
    y += 18;
    for (const o of used) {
      if (y > H - 120) break;
      const q = m.tf.worldToBox([o.x, o.y]);
      x.font = font(600, 19, true);
      x.fillStyle = "#8195B3";
      x.fillText(stamp(o.t, downAt(page)).s, 56, y);
      x.font = font(600, 20);
      x.fillStyle = o.team === plan.us ? "#7DD3FC" : "#FDA4AF";
      x.fillText(o.ability, 124, y);
      const dx = x.measureText(o.ability).width;
      x.fillStyle = "#A9B8CF";
      x.font = font(500, 18);
      x.fillText(calloutAt(m, q[0] / 1000, q[1] / 1000), 124 + dx + 10, y);
      y += 30;
    }
  }
  x.fillStyle = "#8195B3";
  x.font = font(500, 18);
  x.fillText(`${title(plan.map)}, ${plan.us === "atk" ? "attack" : "defense"}${plan.against ? ` against ${plan.against.name}` : ""}`, 56, H - 44);
}

const save = (b: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
};
const FPS = 20;
/** Video runs at twice the speed of the round. */
const FASTER = 2;

type Kind = "png" | "pdf" | "video" | "file";
/** Ways out of the app: a picture, a sheet per phase, a video, or the plan itself as a file. */
export function SendIt({ plan }: { plan: Plan }) {
  const doc = desk.doc.get();
  const [job, setJob] = useState<{ kind: Kind; done: number } | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  if (!doc) return null;
  const m = doc.m;
  const cur = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const view = fitted(m, W, H, { l: LEFT, r: 50, t: 40, b: 40 });
  const base = plan.name.replace(/[^\w\- ]+/g, "").trim() || "Plan";

  const run = async (kind: Kind) => {
    if (kind === "file") {
      save(new Blob([planFile(plan)], { type: "application/json" }), `${base}.json`);
      return;
    }
    if (kind === "video" && typeof VideoEncoder === "undefined") {
      desk.say("This browser can't write video. Chrome and Edge can");
      return;
    }
    stop.current = false;
    setJob({ kind, done: 0 });
    try {
      const css = await fontCss();
      // the drawing fills in its icons a moment after it first appears
      flushSync(() => setShot({ page: cur, t: desk.t }));
      const icons = () => !cur.objs.some((o) => o.kind === "agent" && !o.hide) || stage.current?.querySelector("image");
      for (let i = 0; i < 40 && !icons(); i++) await new Promise((ok) => setTimeout(ok, 25));
      const draw = async (s: Shot, scale: number, list: boolean): Promise<HTMLCanvasElement> => {
        flushSync(() => setShot(s));
        const img = await pictureOf(stage.current!.querySelector("svg")!, view.z, css, W * scale, H * scale);
        const c = document.createElement("canvas");
        c.width = W * scale;
        c.height = H * scale;
        const x = c.getContext("2d", { alpha: false })!;
        x.fillStyle = BG;
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
        x.scale(scale, scale);
        words(x, plan, m, s, list);
        return c;
      };
      if (kind === "png") {
        const c = await draw({ page: cur, t: desk.t }, 2, false);
        const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
        if (b) save(b, `${base}.png`);
      } else if (kind === "pdf") {
        const sheets: Sheet[] = [];
        const all = plan.pages.flatMap((page) => page.phases.map((p, i) => ({ page, t: Math.max(p.t, Math.min(phaseEnd(page, p.id) - 0.5, middle(page, p.t, page.phases[i + 1]?.t ?? page.end))) })));
        for (const s of all) {
          if (stop.current) return;
          const c = await draw(s, 1.25, true);
          const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.92));
          if (b) sheets.push({ jpeg: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height });
          setJob({ kind, done: sheets.length / all.length });
        }
        save(new Blob([pdfOf(sheets, plan.name) as BlobPart], { type: "application/pdf" }), `${base}.pdf`);
      } else {
        const [w, h] = [1280, 720];
        const frames: Frame[] = [];
        let failed: Error | null = null;
        const e = new VideoEncoder({
          output: (k) => {
            const d = new Uint8Array(k.byteLength);
            k.copyTo(d);
            frames.push({ data: d, t: k.timestamp / 1000, key: k.type === "key" });
          },
          error: (x) => (failed = x),
        });
        const vp9 = (await VideoEncoder.isConfigSupported({ codec: "vp09.00.31.08", width: w, height: h }).catch(() => null))?.supported;
        e.configure({ codec: vp9 ? "vp09.00.31.08" : "vp8", width: w, height: h, bitrate: 3_500_000, framerate: FPS });
        const n = Math.ceil(((cur.end - cur.start) / FASTER) * FPS);
        for (let i = 0; i <= n; i++) {
          if (stop.current || failed) break;
          const c = await draw({ page: cur, t: Math.min(cur.end, cur.start + (i / FPS) * FASTER) }, w / W, false);
          const f = new VideoFrame(c, { timestamp: (i * 1e6) / FPS, duration: 1e6 / FPS });
          e.encode(f, { keyFrame: i % (FPS * 4) === 0 });
          f.close();
          if (i % 5 === 0) {
            setJob({ kind, done: i / n });
            await new Promise((ok) => setTimeout(ok));
          }
        }
        await e.flush();
        e.close();
        if (failed) throw failed as Error;
        if (stop.current) return;
        save(new Blob([webmOf(frames, w, h, vp9 ? "V_VP9" : "V_VP8", ((n + 1) * 1000) / FPS) as BlobPart], { type: "video/webm" }), `${base}.webm`);
      }
    } catch (x) {
      desk.say(`That didn't work: ${x instanceof Error ? x.message : "unknown reason"}`);
    } finally {
      setJob(null);
      setShot(null);
    }
  };
  const btn = (kind: Kind, name: string, tip: string) => (
    <button className="b2-btn b2-lite" disabled={!!job} data-tip={tip} onClick={() => void run(kind)}>
      {job?.kind === kind ? `${Math.round(job.done * 100)}%` : name}
    </button>
  );
  return (
    <section>
      <h3>Send it</h3>
      <div className="lib-send">
        {btn("png", "Picture, 4K", "The page as it stands on the clock, 3840 by 2160")}
        {btn("pdf", "PDF by phase", "A sheet for every phase, with the call and the utility in it")}
        {btn("video", "Video", "The open page at twice the speed, as a WebM file")}
        {btn("file", "File for a teammate", "They open it under Plans with Open a file")}
      </div>
      {job?.kind === "video" && (
        <button className="b2-link" onClick={() => { stop.current = true; }}>
          Stop the video
        </button>
      )}
      {shot &&
        createPortal(
          <div ref={stage} style={{ position: "fixed", left: -99999, top: 0, width: W, height: H, pointerEvents: "none" }} aria-hidden>
            <Still m={m} plan={plan} page={shot.page} t={shot.t} view={view} show={{ ...STILL, cones: desk.ui.get().show.cones }} callouts r={18} text={1.25} />
          </div>,
          document.body,
        )}
    </section>
  );
}
/** A second within a phase at which most of its utility is up. */
function middle(page: Page, from: number, to: number): number {
  const cut = { ...page, phases: [{ id: "x", t: from, name: "" }], objs: page.objs.filter((o) => o.kind !== "ability" || (o.t >= from && o.t < to)), plant: page.plant && page.plant.t >= from && page.plant.t < to ? page.plant : null };
  const uses = cut.objs.filter((o) => o.kind === "ability");
  return uses.length || cut.plant ? bestTime(cut) + 0.5 : from;
}
