import Anthropic from "@anthropic-ai/sdk";
import type { Beta } from "@anthropic-ai/sdk/resources/beta";
import { SYSTEM_PROMPT } from "@/lib/coach/prompt";
import { TOOL_DEFS, runTool, toolLabel } from "@/lib/coach/tools";
import type { CoachContext, CoachEvent, Drawing } from "@/lib/coach/protocol";

type MessageParam = Beta.Messages.BetaMessageParam;

const MODEL = process.env.COACH_MODEL ?? "claude-opus-5-5";
const EFFORT = (process.env.COACH_EFFORT ?? "medium") as "low" | "medium" | "high" | "xhigh" | "max";
const MAX_STEPS = 14;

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

function friendly(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return "The AI isn't set up on this machine. Add ANTHROPIC_API_KEY to .env.local (or run `ant auth login`), then restart `npm run dev`.";
  if (e instanceof Anthropic.RateLimitError) return "Too many questions at once. Wait a few seconds and ask again.";
  if (e instanceof Anthropic.BadRequestError) return `The request was rejected: ${e.message}`;
  if (e instanceof Anthropic.APIError) return `The AI service returned an error (${e.status}). Try again.`;
  if (e instanceof Error && /credential|api key|apiKey/i.test(e.message))
    return "The AI isn't set up on this machine. Add ANTHROPIC_API_KEY to .env.local (or run `ant auth login`), then restart `npm run dev`.";
  return `Something went wrong: ${(e as Error)?.message ?? e}`;
}

export async function POST(req: Request) {
  let body: { history?: MessageParam[]; question?: string; context?: CoachContext };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const question = body.question?.trim();
  if (!question || !body.context) return Response.json({ error: "question and context are required" }, { status: 400 });

  // The history comes back exactly as this route sent it, so the conversation stays append-only.
  const messages: MessageParam[] = [
    ...(Array.isArray(body.history) ? body.history : []),
    { role: "user", content: [{ type: "text", text: `${contextBlock(body.context)}\n\n${question}` }] },
  ];

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: CoachEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      const ctx = { emitDrawing: (d: Drawing) => send({ type: "drawing", drawing: d }) };
      try {
        const client = new Anthropic();
        for (let step = 0; step < MAX_STEPS; step++) {
          const s = client.beta.messages.stream(
            {
              model: MODEL,
              max_tokens: 32000,
              betas: ["server-side-fallback-2026-07-01", "thinking-binding-controls-2026-08-01"],
              fallbacks: "default",
              thinking: { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } },
              output_config: { effort: EFFORT },
              cache_control: { type: "ephemeral" },
              system: SYSTEM_PROMPT,
              tools: TOOL_DEFS,
              messages,
            },
            { signal: req.signal },
          );
          s.on("text", (delta) => send({ type: "text", delta }));
          const msg = await s.finalMessage();
          messages.push({ role: "assistant", content: msg.content });

          if (msg.stop_reason === "refusal") {
            send({ type: "text", delta: "\n\nI can't help with that one." });
            break;
          }
          if (msg.stop_reason === "pause_turn") continue;
          const calls = msg.content.filter((b): b is Beta.Messages.BetaToolUseBlock => b.type === "tool_use");
          if (!calls.length) break;
          if (msg.stop_reason === "max_tokens") {
            send({ type: "error", message: "The answer ran too long and was cut off. Ask a narrower question." });
            // close the open tool calls so the history stays valid for the next question
            messages.push({ role: "user", content: calls.map((c) => ({ type: "tool_result" as const, tool_use_id: c.id, content: "cut off", is_error: true })) });
            break;
          }
          for (const c of calls) send({ type: "tool", id: c.id, name: c.name, label: toolLabel(c.name, c.input) });
          const results = await Promise.all(
            calls.map(async (c) => {
              const r = await runTool(c.name, c.input, ctx);
              send({ type: "tool_done", id: c.id, ok: !r.isError });
              return { type: "tool_result" as const, tool_use_id: c.id, content: r.content, is_error: r.isError || undefined };
            }),
          );
          messages.push({ role: "user", content: results });
          if (step === MAX_STEPS - 1) send({ type: "text", delta: "\n\n(Stopped after many lookups. Ask a narrower question for more.)" });
        }
        send({ type: "history", messages });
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
