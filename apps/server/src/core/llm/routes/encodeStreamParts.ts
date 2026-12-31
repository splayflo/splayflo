import { STREAM_PING_MS } from "@/core/llm/constants";
import type { StreamPart } from "../types";

type Frame =
  | Exclude<StreamPart, { type: "done" }>
  | { type: "ping" }
  | {
      type: "usage";
      inputTokens?: number;
      outputTokens?: number;
      cacheReadTokens?: number;
      cacheWriteTokens?: number;
    };

/**
 * Turns typed parts into NDJSON: one JSON object per `\n`-terminated line.
 *
 * All wire framing lives here. Because every payload is a JSON string, a
 * newline inside a part is escaped and can never be read as a frame boundary.
 *
 * `done` is consumed by the route for logging and vault auto-save. When it
 * carries the host's usage, one `{"type":"usage",…}` line goes out in its
 * place (input, output, cache read and cache write tokens), last.
 *
 * While the stream is open a `{"type":"ping"}` line goes out every
 * `STREAM_PING_MS`, so a model that is silent for a while still sends bytes;
 * the browser's decoder skips line types it does not know. The timer stops
 * when the stream closes or the client cancels it, and every write checks
 * the stream is still open: a write into a cancelled stream throws, and from
 * inside the timer nothing would catch it.
 */
export function encodeStreamParts(
  parts: AsyncIterable<StreamPart>,
  onDisconnect?: () => void
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let open = true;
  let ping: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    open = false;
    clearInterval(ping);
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const frame = (part: Frame) => {
        if (open) {
          controller.enqueue(encoder.encode(`${JSON.stringify(part)}\n`));
        }
      };
      ping = setInterval(() => frame({ type: "ping" }), STREAM_PING_MS);

      try {
        for await (const part of parts) {
          if (!open) {
            break;
          }
          if (part.type !== "done") {
            frame(part);
          } else if (part.usage) {
            const { totalTokens: _total, ...usage } = part.usage;
            frame({ type: "usage", ...usage });
          }
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Stream failed";
        frame({ type: "error", message });
      }
      if (open) {
        stop();
        controller.close();
      }
    },
    cancel() {
      stop();
      onDisconnect?.();
    },
  });
}
