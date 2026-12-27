"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMatch } from "./MatchContext";
import { Icon } from "./ui";
import { CoachDrawing } from "./CoachDrawing";
import type { pageFor } from "./nav";
import { scopeOf } from "@/lib/filters";
import { title } from "@/lib/format";
import type { CoachContext, CoachEvent, Drawing } from "@/lib/coach/protocol";

interface ToolChip {
  id: string;
  label: string;
  state: "running" | "ok" | "failed";
}

/** One assistant reply: the lookups it made, its text and any drawings, in order. */
type Part = { kind: "text"; text: string } | { kind: "tools"; tools: ToolChip[] } | { kind: "drawing"; drawing: Drawing };

interface Turn {
  q: string;
  parts: Part[];
  error?: string;
  done: boolean;
}

interface Chat {
  turns: Turn[];
  /** the conversation as the server last returned it; sent back with the next question */
  history: unknown[];
}

const STORE = "scout.chat";
const EMPTY: Chat = { turns: [], history: [] };

// Kept outside the component so closing and reopening the panel keeps the chat.
let memory: Chat | null = null;

function loadChat(): Chat {
  if (memory) return memory;
  try {
    const s = sessionStorage.getItem(STORE);
    memory = s ? JSON.parse(s) : EMPTY;
  } catch {
    memory = EMPTY;
  }
  return memory!;
}

function saveChat(c: Chat) {
  memory = c;
  try {
    sessionStorage.setItem(STORE, JSON.stringify(c));
  } catch {
    // too big for session storage: keep it in memory only
  }
}

/* ---------------------------------------------------------------- text rendering */

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    out.push(
      t.startsWith("**") ? (
        <b key={i++} className="font-semibold text-slate-950">
          {t.slice(2, -2)}
        </b>
      ) : (
        <code key={i++} className="rounded bg-slate-200/60 px-1 text-[0.75rem]">
          {t.slice(1, -1)}
        </code>
      ),
    );
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

/** Small Markdown subset: paragraphs, headings, bullet and numbered lists, bold and code. */
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const L = list.ordered ? "ol" : "ul";
    blocks.push(
      <L key={blocks.length} className={`flex flex-col gap-1 pl-5 ${list.ordered ? "list-decimal" : "list-disc"} marker:text-slate-400`}>
        {list.items.map((it, i) => (
          <li key={i}>{inline(it)}</li>
        ))}
      </L>,
    );
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const num = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || num) {
      const ordered = !!num;
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? num)![1]);
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const h = /^#{1,4}\s+(.*)$/.exec(line);
    blocks.push(
      h ? (
        <p key={blocks.length} className="font-semibold text-slate-950">
          {inline(h[1])}
        </p>
      ) : (
        <p key={blocks.length}>{inline(line)}</p>
      ),
    );
  }
  flush();
  return <div className="flex flex-col gap-2">{blocks}</div>;
}

function Chips({ tools }: { tools: ToolChip[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {tools.map((t) => (
        <span
          key={t.id}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[0.75rem] ${t.state === "failed" ? "bg-rose-400/10 text-rose-300" : "bg-slate-100 text-slate-500"}`}
          title={t.state === "failed" ? "This lookup failed; the answer works around it" : "Looked up in the scouting data"}
        >
          {t.state === "running" ? <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" /> : <Icon name={t.state === "ok" ? "check" : "x"} size={11} />}
          {t.label}
        </span>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- panel */

export function CoachPanel({ page, onClose }: { page: ReturnType<typeof pageFor>; onClose: () => void }) {
  const { us, them, filters } = useMatch();
  const scope = useMemo(() => (them ? scopeOf(them, filters, page.filters, { singleMap: page.singleMap }) : null), [them, filters, page]);
  const prompts = them && scope ? page.prompts(them.team.name, scope.map ? title(scope.map) : "their best map") : [];
  const [chat, setChat] = useState<Chat>(EMPTY);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setChat(loadChat());
  }, []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [chat]);
  useEffect(() => () => abort.current?.abort(), []);

  const update = (f: (c: Chat) => Chat) =>
    setChat((c) => {
      const next = f(c);
      saveChat(next);
      return next;
    });
  const patchLast = (f: (t: Turn) => Turn) => update((c) => ({ ...c, turns: [...c.turns.slice(0, -1), f(c.turns[c.turns.length - 1])] }));

  const ask = async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    const context: CoachContext = {
      us: us ? { id: us.team.id, name: us.team.name } : null,
      them: them ? { id: them.team.id, name: them.team.name } : null,
      page: `${page.section.label}, ${page.title}`,
      map: scope?.map ?? null,
      filters: scope?.labels ?? [],
    };
    const history = loadChat().history;
    update((c) => ({ ...c, turns: [...c.turns, { q, parts: [], done: false }] }));
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q, context, history }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error(`The assistant could not start (HTTP ${res.status}).`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (line.trim()) handle(JSON.parse(line) as CoachEvent);
        }
      }
    } catch (e) {
      if (!ctrl.signal.aborted) patchLast((t) => ({ ...t, error: (e as Error).message }));
    } finally {
      patchLast((t) => ({ ...t, done: true }));
      setBusy(false);
      abort.current = null;
    }
  };

  const handle = (e: CoachEvent) => {
    switch (e.type) {
      case "text":
        patchLast((t) => {
          const last = t.parts[t.parts.length - 1];
          if (last?.kind === "text") return { ...t, parts: [...t.parts.slice(0, -1), { kind: "text", text: last.text + e.delta }] };
          return { ...t, parts: [...t.parts, { kind: "text", text: e.delta }] };
        });
        break;
      case "undo_text":
        patchLast((t) => {
          let left = e.chars;
          const parts = [...t.parts];
          while (left > 0 && parts.length && parts[parts.length - 1].kind === "text") {
            const last = parts[parts.length - 1] as { kind: "text"; text: string };
            if (last.text.length > left) {
              parts[parts.length - 1] = { kind: "text", text: last.text.slice(0, last.text.length - left) };
              left = 0;
            } else {
              left -= last.text.length;
              parts.pop();
            }
          }
          return { ...t, parts };
        });
        break;
      case "tool":
        patchLast((t) => {
          const last = t.parts[t.parts.length - 1];
          const chip: ToolChip = { id: e.id, label: e.label, state: "running" };
          if (last?.kind === "tools") return { ...t, parts: [...t.parts.slice(0, -1), { kind: "tools", tools: [...last.tools, chip] }] };
          return { ...t, parts: [...t.parts, { kind: "tools", tools: [chip] }] };
        });
        break;
      case "tool_done":
        patchLast((t) => ({
          ...t,
          parts: t.parts.map((p) => (p.kind === "tools" ? { ...p, tools: p.tools.map((c) => (c.id === e.id ? { ...c, state: e.ok ? "ok" : "failed" } : c)) } : p)),
        }));
        break;
      case "drawing":
        patchLast((t) => ({ ...t, parts: [...t.parts, { kind: "drawing", drawing: e.drawing }] }));
        break;
      case "history":
        update((c) => ({ ...c, history: e.messages }));
        break;
      case "error":
        patchLast((t) => ({ ...t, error: e.message }));
        break;
    }
  };

  const stop = () => abort.current?.abort();
  const reset = () => {
    stop();
    update(() => EMPTY);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5">
        <span className="text-sky-400">
          <Icon name="spark" size={18} />
        </span>
        <span className="text-[0.875rem] font-semibold">Ask AI</span>
        {chat.turns.length > 0 && (
          <button onClick={reset} className="ml-auto rounded-lg px-2 py-1 text-[0.75rem] text-slate-500 hover:bg-slate-100 hover:text-slate-800">
            New chat
          </button>
        )}
        <button onClick={onClose} aria-label="Close" className={`${chat.turns.length ? "" : "ml-auto"} rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800`}>
          <Icon name="x" size={16} />
        </button>
      </div>

      <div ref={scroller} className="scroll-thin flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        {chat.turns.length === 0 && (
          <div className="flex flex-col gap-1.5 text-[0.7812rem] leading-relaxed text-slate-500">
            <p>Ask about any team in the data: how they play a map, what they do after the first kill, who to target, or ask for a drawn counter.</p>
          </div>
        )}
        {chat.turns.map((t, i) => (
          <Fragment key={i}>
            <div className="max-w-[90%] self-end whitespace-pre-wrap rounded-lg bg-slate-200 px-3.5 py-2 text-[0.8125rem] text-slate-950">{t.q}</div>
            <div className="flex flex-col gap-2.5 text-[0.8125rem] leading-relaxed text-slate-700">
              {t.parts.map((p, j) =>
                p.kind === "text" ? <Markdown key={j} text={p.text} /> : p.kind === "tools" ? <Chips key={j} tools={p.tools} /> : <CoachDrawing key={j} d={p.drawing} />,
              )}
              {!t.done && !t.parts.length && (
                <span className="flex items-center gap-2 text-[0.75rem] text-slate-400">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" /> Thinking
                </span>
              )}
              {t.error && <div className="rounded-lg bg-rose-400/10 px-3 py-2 text-[0.7812rem] text-rose-200">{t.error}</div>}
            </div>
          </Fragment>
        ))}
        {!busy && (
          <div className="mt-auto flex flex-col gap-1.5">
            {prompts.slice(0, chat.turns.length ? 2 : 3).map((p) => (
              <button key={p} onClick={() => ask(p)} className="rounded-lg border border-edge px-3 py-2 text-left text-[0.8125rem] text-slate-600 hover:border-slate-300 hover:text-slate-900">
                {p}
              </button>
            ))}
          </div>
        )}
      </div>

      <form
        className="border-t border-slate-100 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <div className="flex items-end gap-2 rounded-lg border border-edge bg-canvas p-1.5">
          <textarea
            aria-label="Ask AI"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(input);
              }
            }}
            placeholder={them ? `Ask about ${them.team.name} or any team` : "Ask about any team"}
            className="max-h-32 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-[0.8125rem] outline-none placeholder:text-slate-400"
          />
          {busy ? (
            <button type="button" onClick={stop} className="flex h-8 flex-none items-center justify-center rounded-lg bg-slate-200 px-2.5 text-[0.75rem] font-medium text-slate-800" aria-label="Stop">
              Stop
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()} className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-sky-400 text-[#0B1120] disabled:bg-sky-400/40" aria-label="Send">
              <Icon name="send" size={15} />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
