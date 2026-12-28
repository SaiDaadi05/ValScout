"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { useMatch } from "@/components/MatchContext";
import { MatchPicker } from "@/components/playcall/MatchPicker";
import { Seg } from "@/components/playcall/kit";
import { useFrame } from "@/components/playcall/PlaycallContext";
import { Safe } from "@/components/playcall/Stage";
import { shortTeam } from "@/lib/playcall/names";
import type { NavPage } from "@/components/nav";
import { ACCENT } from "@/lib/format";
import { LabCtx, cx, type DesignKey } from "./kit";
import { PAGES, type PageKey } from "./words";
import * as A from "./a";
import * as B from "./b";
import * as C from "./c";
import "./lab.css";

type Pages = Record<PageKey, ComponentType>;
const DESIGNS: { key: DesignKey; name: string; idea: string; pages: Pages }[] = [
  { key: "a", name: "Map", idea: "The map is the page. Pick anything on it.", pages: { overview: A.Overview, signs: A.Signs, midround: A.MidRound } },
  { key: "b", name: "Briefing", idea: "One question at a time, answered first.", pages: { overview: B.Overview, signs: B.Signs, midround: B.MidRound } },
  { key: "c", name: "Rounds", idea: "Every round is a dot. Split them yourself.", pages: { overview: C.Overview, signs: C.Signs, midround: C.MidRound } },
];
const PICKER = { href: "/lab", title: "Lab", singleMap: true, filters: [] } as unknown as NavPage;

const never = () => () => {};
/** The prototypes, over the whole window, so the app underneath stays exactly as it is. */
export function Lab() {
  // straight under the body: the app scales its pages, and a scaled parent would shrink these too
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return here ? createPortal(<Frame />, document.body) : null;
}

function Frame() {
  const params = useSearchParams();
  const design = DESIGNS.find((d) => d.key === params.get("d")) ?? DESIGNS[0];
  const page = PAGES.find((p) => p.key === params.get("p")) ?? PAGES[0];
  const focus = params.get("f");
  const { them } = useMatch();
  const { engine, error, side, setSide, map } = useFrame();
  const to = useCallback((d: DesignKey, p: PageKey, f?: string | null) => {
    window.history.pushState(null, "", `?${new URLSearchParams({ d, p, ...(f ? { f } : {}) })}`);
  }, []);
  const go = useCallback((p: PageKey, f?: string | null) => to(design.key, p, f), [to, design.key]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
      const d = DESIGNS[+e.key - 1];
      if (d && !e.metaKey && !e.ctrlKey && !e.altKey) to(d.key, page.key);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [to, page.key]);
  // the app underneath cannot be seen, so the keyboard must not get lost in it either
  useEffect(() => {
    const under = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.querySelector(":scope > .lab-strip"));
    under.forEach((el) => (el.inert = true));
    return () => under.forEach((el) => (el.inert = false));
  }, []);
  const frame = useMemo(() => ({ design: design.key, page: page.key, focus, go }), [design.key, page.key, focus, go]);
  const name = engine?.M.them.name ?? (them ? shortTeam(them.team.name) : "They");
  const Page = design.pages[page.key];
  return (
    <div className={cx("pc lab", `design-${design.key}`)}>
      <div className="lab-strip">
        <span>Prototype</span>
        <div role="group" aria-label="Design">
          {DESIGNS.map((d, i) => (
            <button key={d.key} aria-pressed={d === design} onClick={() => to(d.key, page.key)} data-tip={`${d.name}|${d.idea} Key ${i + 1}`}>
              Design {d.key.toUpperCase()}
              <b>{d.name}</b>
            </button>
          ))}
        </div>
        <em>{design.idea}</em>
      </div>
      <header className="lab-head">
        <span className="logo">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M3 20L12 3l9 17h-5l-4-8-4 8z" fill="none" stroke={ACCENT} strokeWidth="2.2" strokeLinejoin="round" />
          </svg>
          ValC9Scout
        </span>
        <MatchPicker page={PICKER} />
        <nav aria-label="Sections">
          {PAGES.map((p) => (
            <button key={p.key} aria-current={p === page ? "page" : undefined} onClick={() => go(p.key)} data-tip={`${p.name}|${p.about}`}>
              {p.name}
            </button>
          ))}
        </nav>
        {engine && (
          <Seg
            label="Side"
            value={side}
            on={setSide}
            options={[
              ["att", `${name} attack`],
              ["def", `${name} defend`],
            ]}
          />
        )}
      </header>
      <main className="lab-page">
        {error ? (
          <p className="lab-wait">These rounds could not be loaded. Is the data built? Run npm run pipeline, then npm run positions.</p>
        ) : !engine ? (
          <p className="lab-wait">Loading the rounds</p>
        ) : (
          <LabCtx.Provider value={frame}>
            <Safe key={`${design.key}${page.key}`}>
              <Page key={`${design.key}${page.key}${map}${side}${focus ?? ""}${engine.M.them.id}`} />
            </Safe>
          </LabCtx.Provider>
        )}
      </main>
    </div>
  );
}
