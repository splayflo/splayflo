import { logEvent } from "@/core/logEvent";
import { getErrorMessage } from "@/utils/getErrorMessage";
import type { StreamPart } from "../types";

type DonePart = Extract<StreamPart, { type: "done" }>;

type TapDoneHandlers = {
  onSettled?: () => void;
  clientDisconnected?: () => boolean;
  onDone: (done: DonePart) => void;
  onError: (error: unknown, done?: DonePart) => void;
  onCancel: (done: DonePart | undefined, providerError: boolean) => void;
};

/** Forward frames immediately. Account for the call exactly once, at the end
 * of the provider stream, including any final usage following an error. */
export async function* tapDone(
  parts: ReadableStream<StreamPart>,
  handlers: TapDoneHandlers
): AsyncIterable<StreamPart> {
  const reader = parts.getReader();
  let ending: DonePart | undefined;
  let failure: { cause: unknown; disconnectedFirst: boolean } | undefined;
  let ended = false;
  function noteFailure(cause: unknown, draining = false) {
    failure ??= {
      cause,
      disconnectedFirst: draining || handlers.clientDisconnected?.() === true,
    };
  }
  function observe(part: StreamPart, draining = false) {
    if (part.type === "done") {
      ending = part;
      if (part.finishReason === "error") {
        noteFailure(
          new Error("Provider ended the stream with an error"),
          draining
        );
      }
    } else if (part.type === "error") {
      noteFailure(part.message, draining);
    }
  }
  function report(disconnected: boolean) {
    try {
      if (failure && !failure.disconnectedFirst) {
        handlers.onError(failure.cause, ending);
      } else if (disconnected || handlers.clientDisconnected?.()) {
        handlers.onCancel(ending, failure !== undefined);
      } else if (ending) {
        handlers.onDone(ending);
      } else {
        handlers.onError(new Error("Stream ended without done part"));
      }
    } finally {
      handlers.onSettled?.();
    }
  }

  async function drain() {
    // The host may still report a bill after the consumer has stopped.
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) {
          break;
        }
        observe(part.value, true);
      }
    } catch (cause) {
      noteFailure(cause, true);
    }
    try {
      report(true);
    } catch (cause) {
      logEvent("ERROR", "tapDone cancel handler failed", {
        error: getErrorMessage(cause),
      });
    }
  }
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) {
        ended = true;
        if (!(ending || failure)) {
          const message = "Stream ended without done part";
          noteFailure(new Error(message));
          yield { type: "error", message };
        }
        return;
      }
      const previousFailure = failure;
      observe(part.value);
      if (
        part.value.type === "done" &&
        part.value.finishReason === "error" &&
        !previousFailure
      ) {
        yield {
          type: "error",
          message: "Provider ended the stream with an error",
        };
      }
      yield part.value;
    }
  } catch (cause) {
    ended = true;
    noteFailure(cause);
    throw cause;
  } finally {
    if (ended) {
      report(false);
    } else {
      // biome-ignore lint/complexity/noVoid: the drain outlives the disconnected consumer
      void drain();
    }
  }
}
