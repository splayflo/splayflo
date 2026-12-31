import type {
  StreamPart,
  TextRequest,
  TextResult,
  TokenUsage,
} from "@/core/llm/types";
import { mockConversationReply } from "./mockConversationReply";
import { mockDelayMs } from "./mockDelayMs";
import { mockPromptEcho } from "./mockPromptEcho";
import { mockSeededFiller } from "./mockSeededFiller";

const OBJECT_FINDING_PROMPT = "Find objects for image replacement.";
const DEFAULT_SEED = 1;
const ZERO_USAGE = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
} satisfies TokenUsage;

function finalText(req: TextRequest): string {
  const echo = mockPromptEcho(req);
  if (echo.startsWith(OBJECT_FINDING_PROMPT)) {
    return JSON.stringify({
      boxes: [
        { label: "Mock object", box_2d: [200, 200, 600, 600] },
        { label: "Mock detail", box_2d: [650, 650, 850, 850] },
      ],
    });
  }
  const filler = mockSeededFiller(req.seed ?? DEFAULT_SEED);
  return `[mock] ${echo}\n\n${filler}`;
}

export async function mockGenerateText(req: TextRequest): Promise<TextResult> {
  const delay = mockDelayMs();
  if (delay > 0) {
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return {
    text: finalText(req),
    finishReason: "stop",
    usage: { ...ZERO_USAGE },
  };
}

/** Delays live inside `pull()`; canceling the reader ends the mock stream. */
export function mockStreamText(
  req: TextRequest
): Promise<ReadableStream<StreamPart>> {
  const reply = req.contractRoute?.conversation
    ? mockConversationReply(req.messages ?? [])
    : { text: finalText(req), usage: { ...ZERO_USAGE } };
  const text = reply.text;
  const half = Math.ceil(text.length / 2);
  const queue: StreamPart[] = [
    { type: "reasoning", text: "Answering locally; no provider is called." },
    { type: "text", text: text.slice(0, half) },
    { type: "text", text: text.slice(half) },
    { type: "done", text, finishReason: "stop", usage: reply.usage },
  ];

  let cancelled = false;
  let index = 0;

  return Promise.resolve(
    new ReadableStream<StreamPart>({
      async pull(controller) {
        if (cancelled) {
          return;
        }
        const delay = mockDelayMs();
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        if (cancelled) {
          return;
        }
        const part = queue[index];
        index += 1;
        if (part === undefined) {
          controller.close();
          return;
        }
        controller.enqueue(part);
      },
      cancel() {
        cancelled = true;
      },
    })
  );
}
