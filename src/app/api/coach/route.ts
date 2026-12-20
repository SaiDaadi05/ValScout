import { ApiError, GoogleGenAI, type Content, type FunctionCall, type Part, type ThinkingLevel } from "@google/genai";
import { SYSTEM_PROMPT } from "@/lib/coach/prompt";
import { TOOL_DECLARATIONS, runTool, toolLabel } from "@/lib/coach/tools";
import type { CoachContext, CoachEvent, Drawing } from "@/lib/coach/protocol";

/** Free-tier models, tried in order when one is out of quota or overloaded. */
const MODELS = [
  process.env.COACH_MODEL ?? "gemini-4-hydrogen",
  ...(process.env.COACH_FALLBACK_MODEL ?? "gemini-3.8-flash,gemini-3.5-flash-lite").split(","),
]
  .map((m) => m.trim())
  .filter((m, i, all) => m && all.indexOf(m) === i);
/** Gemini's documented placeholder for tool calls made by another model, so a switch mid-answer is accepted. */
const FOREIGN_SIGNATURE = "skip_thought_signature_validator";
const THINKING = (process.env.COACH_THINKING ?? "medium").toUpperCase() as ThinkingLevel;
/** Each step is one request. The free tier allows only a few a minute, so keep this small. */
const MAX_STEPS = 8;

const SETUP_HELP =
  "The AI isn't set up on this machine. Get a free key at https://aistudio.google.com/apikey, put GEMINI_API_KEY=... in .env.local, then restart `npm run dev`.";

function contextBlock(c: CoachContext) {
  const lines = [
    `Our team: ${c.us ? `${c.us.name} (id ${c.us.id})` : "not set"}`,
    `Scouting: ${c.them ? `${c.them.name} (id ${c.them.id})` : "not set"}`,
    `Page: ${c.page}`,
    `Map shown: ${c.map ?? "all maps"}`,
    `Filters: ${c.filters.length ? c.filters.join(", ") : "none"}`,
  ];
  return `<app_context>\n${lines.join("\n")}\n</app_context>`;
}

/** Errors worth retrying on the next model: quota, overload, server trouble, or a stream that broke off. */
const isRetryable = (e: unknown) =>
  e instanceof ApiError ? [429, 500, 502, 503, 504].includes(e.status) : e instanceof TypeError || /terminated|socket|ECONNRESET|network/i.test(String((e as Error)?.message));

function friendly(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403 || /api key/i.test(e.message)) return SETUP_HELP;
    if (e.status === 429) return "The free Gemini limit is used up for now. Wait a minute and ask again (the daily limit resets at midnight Pacific).";
    if (e.status >= 500) return "Gemini's free models are overloaded right now. Wait a minute and ask again.";
    if (e.status === 400) return `The request was rejected: ${e.message}`;
    return `The AI service returned an error (${e.status}). Try again.`;
  }
  if (isRetryable(e)) return "The connection to Gemini broke off. Ask again.";
  return `Something went wrong: ${(e as Error)?.message ?? e}`;
}

/** Adds a streamed part to the turn, joining plain text pieces so the history stays small. Parts that carry a signature stay as they came. */
function addPart(parts: Part[], p: Part) {
  const last = parts[parts.length - 1];
  const plain = (x: Part | undefined) => x && typeof x.text === "string" && !x.thought && !x.thoughtSignature && !x.functionCall;
  if (plain(p) && plain(last)) last!.text += p.text!;
  else parts.push({ ...p });
}

export async function POST(req: Request) {
  let body: { history?: Content[]; question?: string; context?: CoachContext };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const question = body.question?.trim();
  if (!question || !body.context) return Response.json({ error: "question and context are required" }, { status: 400 });

  // The history comes back exactly as this route sent it, thought signatures included, as Gemini requires for tool calls.
  const contents: Content[] = [
    ...(Array.isArray(body.history) ? body.history : []),
    { role: "user", parts: [{ text: `${contextBlock(body.context)}\n\n${question}` }] },
  ];

  const firstNew = contents.length - 1;
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: CoachEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      const ctx = { emitDrawing: (d: Drawing) => send({ type: "drawing", drawing: d }) };
      try {
        const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
        if (!apiKey) {
          send({ type: "error", message: SETUP_HELP });
          return;
        }
        // the SDK retries short overloads itself; longer ones move on to the next model below
        const ai = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 3, initialDelay: 2, maxDelay: 8, httpStatusCodes: [500, 502, 503, 504] } } });
        let modelNo = 0;
        let callNo = 0;
        for (let step = 0; step < MAX_STEPS; step++) {
          const parts: Part[] = [];
          const calls: FunctionCall[] = [];
          let finish: string | undefined;
          let wrote = 0;
          const model = MODELS[modelNo];
          try {
            const s = await ai.models.generateContentStream({
              model,
              contents,
              config: {
                systemInstruction: SYSTEM_PROMPT,
                tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
                thinkingConfig: { thinkingLevel: THINKING },
                abortSignal: req.signal,
              },
            });
            for await (const chunk of s) {
              const cand = chunk.candidates?.[0];
              for (const p of cand?.content?.parts ?? []) {
                addPart(parts, p);
                if (p.functionCall) calls.push(p.functionCall);
                else if (p.text && !p.thought) {
                  wrote += p.text.length;
                  send({ type: "text", delta: p.text });
                }
              }
              if (cand?.finishReason) finish = cand.finishReason;
            }
          } catch (e) {
            // Out of free quota, overloaded or cut off: redo this step on the next model.
            if (isRetryable(e) && modelNo < MODELS.length - 1 && !req.signal.aborted) {
              modelNo++;
              console.warn(`coach: ${model} failed (${(e as ApiError).status ?? (e as Error).message}), using ${MODELS[modelNo]}`);
              if (wrote) send({ type: "undo_text", chars: wrote });
              // signatures belong to the model that made them; mark this answer's earlier calls as foreign
              for (const c of contents.slice(firstNew))
                if (c.role === "model") c.parts = c.parts?.map((p) => (p.functionCall ? { ...p, thoughtSignature: FOREIGN_SIGNATURE } : p));
              step--;
              continue;
            }
            throw e;
          }
          if (parts.length) contents.push({ role: "model", parts });

          if (finish === "SAFETY" || finish === "PROHIBITED_CONTENT" || finish === "BLOCKLIST") {
            send({ type: "text", delta: "\n\nI can't help with that one." });
            break;
          }
          if (finish === "MALFORMED_FUNCTION_CALL" && !calls.length) {
            send({ type: "error", message: "The AI made a broken lookup. Ask again, maybe a bit more simply." });
            break;
          }
          if (finish === "MAX_TOKENS") send({ type: "text", delta: "\n\n(The answer hit the length limit. Ask for the rest.)" });
          if (!calls.length) break;

          const ids = calls.map((c) => c.id ?? `call-${++callNo}`);
          calls.forEach((c, i) => send({ type: "tool", id: ids[i], name: c.name ?? "?", label: toolLabel(c.name ?? "", c.args) }));
          const results = await Promise.all(
            calls.map(async (c, i): Promise<Part> => {
              const r = await runTool(c.name ?? "", c.args ?? {}, ctx);
              send({ type: "tool_done", id: ids[i], ok: !r.isError });
              return { functionResponse: { id: c.id, name: c.name, response: r.isError ? { error: r.content } : { output: r.output } } };
            }),
          );
          contents.push({ role: "user", parts: results });
          if (step === MAX_STEPS - 1) send({ type: "text", delta: "\n\n(Stopped after many lookups. Ask a narrower question for more.)" });
        }
        send({ type: "history", messages: contents });
        send({ type: "done" });
      } catch (e) {
        if (!req.signal.aborted) {
          console.error("coach route failed", e);
          send({ type: "error", message: friendly(e) });
        }
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
