"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { browserZoom, onWindow } from "@/lib/browserZoom";
import { mapsPlayed } from "@/lib/filters";
import { title } from "@/lib/format";
import { clock, plural, span } from "@/lib/playcall/math";
import { agentName, atZone, shortTeam } from "@/lib/playcall/names";
import { noRead, type Read } from "@/lib/playcall/reads";
import { useMatch } from "../MatchContext";
import { useFrame, usePlaycall } from "./PlaycallContext";

/** The same width as in frame.css, where the notice takes the place of the page. */
const NARROW = "(max-width: 959.98px)";
const onChange = (f: () => void) => {
  const q = window.matchMedia(NARROW);
  q.addEventListener("change", f);
  return () => q.removeEventListener("change", f);
};
const useNarrow = () => useSyncExternalStore(onChange, () => window.matchMedia(NARROW).matches, () => false);

/**
 * A window wide enough for the pages that is only narrow because the browser is zoomed in.
 * Under 640 px, or where the zoom cannot be told, the notice stays, with its button to the page.
 */
const zoomedIn = () => {
  const zoom = browserZoom();
  return zoom > 1.05 && window.innerWidth >= 640 && window.innerWidth * zoom >= 960;
};
export const useZoomedIn = () => useSyncExternalStore(onWindow, zoomedIn, () => false);

const dot = (s: string) => (!s || /[.!?]$/.test(s) ? s : `${s}.`);

/** Stands in for every page in a window too narrow for them: a notice, or on the Match Brief its calls as text. */
export function Narrow({ brief, showAnyway }: { brief: boolean; showAnyway: () => void }) {
  const narrow = useNarrow();
  const anyway = (
    <p className="narrow-soft">
      <button onClick={showAnyway}>Show the full page anyway</button> You will have to scroll to see all of it. Reload to come back here.
    </p>
  );
  return (
    <section className="narrow" aria-label={brief ? "Match Brief" : "This window is too narrow"}>
      <div>
        <Link href="/overview" className="narrow-logo">ValC9Scout</Link>
        {brief ? (
          <>
            <h1>Match Brief</h1>
            {narrow && <Brief />}
            <p className="narrow-soft">This is the short version. The maps and all other pages need a window as wide as a laptop.</p>
          </>
        ) : (
          <>
            <h1>ValC9Scout needs a wider window</h1>
            <p>Its maps and tables are drawn for a laptop screen, at least 960 pixels wide. Widen this window, or open it on a laptop.</p>
            <p>The calls and what each player does can be read here:</p>
            <Link href="/brief" className="narrow-go">Open the Match Brief</Link>
          </>
        )}
        {anyway}
      </div>
    </section>
  );
}

function Brief() {
  const { index, us, them, usId, themId, setUs, setThem, setFilters, error: teamError } = useMatch();
  const { map, engine, error } = useFrame();
  const teams = (index?.teams ?? []).map((t) => <option key={t.id} value={t.id}>{shortTeam(t.name)}</option>);
  const failed = error ?? teamError;
  return (
    <>
      <div className="narrow-pick">
        <Pick label="Our team" value={usId} on={setUs}>{teams}</Pick>
        <Pick label="Opponent" value={themId} on={setThem}>{teams}</Pick>
        <Pick label="Map" value={map ?? ""} on={(m) => setFilters({ map: m })}>
          {them && mapsPlayed(them).map(([m]) => <option key={m} value={m}>{title(m)}</option>)}
        </Pick>
      </div>
      {failed ? (
        <p role="alert">{failed === "missing" ? "The match data is missing. Run npm run pipeline first." : `The rounds did not load. ${failed}`}</p>
      ) : !engine || !us || !them ? (
        <p role="status">Reading every round</p>
      ) : !engine.M.them.r.length ? (
        <p>No rounds of {engine.M.them.name} on this map. Pick another one.</p>
      ) : (
        <Calls />
      )}
    </>
  );
}

function Pick({ label, value, on, children }: { label: string; value: string; on: (v: string) => void; children: ReactNode }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => on(e.target.value)}>{children}</select>
    </label>
  );
}

/** Our players with their calls, then the calls that are nobody's yet. The same plan and counts as the full brief. */
function Calls() {
  const { M, P, roundsOf, filter, plan, calls, readById } = usePlaycall();
  const [att, def] = useMemo(() => [roundsOf("them", 0, filter), roundsOf("them", 1, filter)], [roundsOf, filter]);
  const reads = plan.flatMap((id) => readById(id) ?? []);
  const five = M.us.lineup;
  const ok = reads.filter((x) => calls(x.id).ok).length;
  const played = span(M.them.games.map((g) => g.date));
  const list = (L: Read[]) => (
    <ul>
      {L.map((x) => {
        const c = calls(x.id);
        const d = x.data(att, def);
        const when = x.side === "def" ? "When we attack" : x.phase === "First fight" ? "First kill" : clock(d.t);
        return (
          <li key={x.id}>
            <p className="narrow-soft">{when}. {dot(x.name)}</p>
            <h3>{dot(c.say)}</h3>
            <p>{dot(c.act)}</p>
            <p className="narrow-soft">{noRead(d) ? "No site stands out" : `${x.want} in ${d.judge.k} of ${d.judge.n}`}. {c.ok ? "Approved" : "Suggested"}.</p>
          </li>
        );
      })}
    </ul>
  );
  const open = reads.filter((x) => !five.includes(calls(x.id).to ?? ""));
  return (
    <>
      {five.map((n) => {
        const { post, z, meet } = P.meets(n);
        const own = reads.filter((x) => calls(x.id).to === n);
        return (
          <article key={n}>
            <h2>{n}</h2>
            <p>{agentName(M.agentNow(M.us, n))}. {post.n ? `Holds ${post.callout}, as in ${post.k} of ${post.n} rounds we defended here.` : `Could hold ${post.callout}. We have no recorded round here.`}</p>
            {own.length ? list(own) : <p className="narrow-soft">No planned call is theirs yet.</p>}
            {meet && <p>Meets {meet.player}: {meet.k} of {meet.n} early fights {atZone(z)}, usually {clock(meet.when[0])} to {clock(meet.when[1])}.</p>}
          </article>
        );
      })}
      {open.length > 0 && (
        <article>
          <h2>For everyone</h2>
          {list(open)}
        </article>
      )}
      <p className="narrow-soft">
        {reads.length > 0 && `Staff approved ${ok} of ${plural(reads.length, "call")}, the rest are suggestions. `}
        Counted on {plural(M.them.r.length, "round")}{played && `, ${played}`}, GRID data. Edits and approvals stay on the device they were made on, so ask staff if theirs differ.
      </p>
    </>
  );
}
