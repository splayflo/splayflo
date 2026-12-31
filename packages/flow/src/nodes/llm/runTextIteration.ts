import type { LlmStreamChannel, StreamUsage } from "@/nodes/llm/types";
import { ABORTED_ERROR } from "@/stores/flowNodeRunners";
import { createStreamPartDecoder, type DecodedPart } from "./decodeStreamParts";
import type { LlmStreamAdapter, LlmStreamInput } from "./types";

export type TextIterationResult =
  | {
      ok: true;
      text: string;
      reasoning: string;
      startedAt: number;
      finishedAt: number;
      mock: boolean;
      chatTurnId?: string;
      /** The last usage frame of the stream; absent when none arrived. */
      usage?: StreamUsage;
    }
  | {
      ok: false;
      error: string;
      reason?: "contract_changed";
      /** What arrived before the failure or the abort. */
      text: string;
      reasoning: string;
    };

export type RunTextIterationArgs = {
  body: LlmStreamInput;
  signal: AbortSignal;
  streamAdapter: LlmStreamAdapter;
  onDelta?: (delta: string, channel: LlmStreamChannel) => void;
  now?: () => number;
};

/** Runs one text request without sharing accumulation or node state. */
export async function runTextIteration({
  body,
  signal,
  streamAdapter,
  onDelta,
  now = Date.now,
}: RunTextIterationArgs): Promise<TextIterationResult> {
  const startedAt = now();
  let text = "";
  let reasoning = "";
  let usage: StreamUsage | undefined;
  const failure = (error: string) => ({
    ok: false as const,
    error,
    text,
    reasoning,
  });
  try {
    const result = await streamAdapter(body, signal);
    if (!result.ok) {
      return {
        ...failure(result.error),
        ...(result.reason ? { reason: result.reason } : {}),
      };
    }

    const reader = result.stream.getReader();
    const decoder = createStreamPartDecoder();

    const consume = (
      parts: readonly DecodedPart[]
    ): { error: string } | null => {
      for (const part of parts) {
        if (part.type === "error") {
          return { error: part.message.trim() || "Stream failed" };
        }
        if (part.type === "reasoning") {
          reasoning += part.text;
          onDelta?.(part.text, "reasoning");
        } else if (part.type === "text") {
          text += part.text;
          onDelta?.(part.text, "text");
        } else if (part.type === "usage") {
          const { type: _type, ...counts } = part;
          usage = counts;
        }
      }
      return null;
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      if (value && !signal.aborted) {
        const failed = consume(decoder.push(value));
        if (failed) {
          return failure(failed.error);
        }
      }
    }

    if (!signal.aborted) {
      const failed = consume(decoder.finish());
      if (failed) {
        return failure(failed.error);
      }
    }
    if (signal.aborted) {
      return failure(ABORTED_ERROR);
    }
    return {
      ok: true,
      text,
      reasoning,
      startedAt,
      finishedAt: now(),
      mock: result.mock === true,
      ...(result.chatTurnId ? { chatTurnId: result.chatTurnId } : {}),
      ...(usage ? { usage } : {}),
    };
  } catch (error) {
    if (
      signal.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return failure(ABORTED_ERROR);
    }
    return failure(error instanceof Error ? error.message : "Stream failed");
  }
}
