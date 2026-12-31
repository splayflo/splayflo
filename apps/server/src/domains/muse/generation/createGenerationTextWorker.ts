import type { LlmProvider, StreamPart, TextRequest } from "@/core/llm/types";
import { TEXT_RUN_MAX_BYTES, type TextSnapshots } from "./createTextSnapshot";

export const GENERATION_TEXT_WIDTH = 4;
export const TEXT_INACTIVITY_MS = 5 * 60_000;
export const TEXT_EXECUTION_MS = 30 * 60_000;

type Done = Extract<StreamPart, { type: "done" }>;
type Failure = "canceled" | "failed" | "result_unknown";
export type GenerationTextOutcome =
  | { execution: "succeeded"; done: Done }
  | { execution: Failure; diagnostic: string; done?: Done };

/** This signal belongs to the executing run. No HTTP signal enters here. */
export function createGenerationTextWorker(deps: {
  snapshots: TextSnapshots;
  inactivityMs?: number;
  executionMs?: number;
}) {
  const running = new Map<
    string,
    {
      personId: string;
      stop: (diagnostic: string, execution: Failure) => void;
      closeSnapshot: () => void;
    }
  >();

  return {
    stop(personId: string, runId: string) {
      const worker = running.get(runId);
      if (worker?.personId === personId) {
        worker.stop("stopped", "canceled");
        worker.closeSnapshot();
      }
    },
    interrupt() {
      for (const worker of running.values()) {
        worker.stop("interrupted", "result_unknown");
        worker.closeSnapshot();
      }
    },
    async run<T>(
      args: {
        personId: string;
        batchId: string;
        runId: string;
        request: TextRequest;
        provider: Pick<LlmProvider, "streamText">;
      },
      settle: (outcome: GenerationTextOutcome) => Promise<T>
    ): Promise<T> {
      const { personId, batchId, runId } = args;
      const controller = new AbortController();
      const snapshot = deps.snapshots.begin(personId, { batchId, runId });
      let inactivity: ReturnType<typeof setTimeout> | undefined;
      let done: Done | undefined;
      let failure: GenerationTextOutcome | undefined;
      const abortOutcome = Promise.withResolvers<GenerationTextOutcome>();
      function stop(diagnostic: string, execution: Failure) {
        if (!controller.signal.aborted) {
          failure = { execution, diagnostic, done };
          controller.abort();
          abortOutcome.resolve(failure);
        }
      }
      const renew = () => {
        clearTimeout(inactivity);
        inactivity = setTimeout(
          () => stop("interrupted", "result_unknown"),
          deps.inactivityMs ?? TEXT_INACTIVITY_MS
        );
      };
      const deadline = setTimeout(
        () => stop("interrupted", "result_unknown"),
        deps.executionMs ?? TEXT_EXECUTION_MS
      );
      const closeSnapshot = () => snapshot.close(false);
      running.set(runId, { personId, stop, closeSnapshot });
      renew();

      async function consume(): Promise<GenerationTextOutcome> {
        const stream = await args.provider.streamText(
          args.request,
          controller.signal
        );
        const reader = stream.getReader();
        const cancel = () => {
          reader.cancel().catch(() => undefined);
        };
        if (controller.signal.aborted) {
          cancel();
          return abortOutcome.promise;
        }
        controller.signal.addEventListener("abort", cancel, { once: true });
        try {
          while (!controller.signal.aborted) {
            const next = await reader.read();
            if (next.done) {
              break;
            }
            const part = next.value;
            if (part.type === "error" || done) {
              stop("text_stream_failed", "failed");
              return abortOutcome.promise;
            }
            if (part.type === "done") {
              if (Buffer.byteLength(part.text) > TEXT_RUN_MAX_BYTES) {
                stop("text_stream_limit", "result_unknown");
                return abortOutcome.promise;
              }
              renew();
              done = part;
            } else if (part.text) {
              renew();
              if (!snapshot.append(part.type, part.text)) {
                stop("text_stream_limit", "result_unknown");
                return abortOutcome.promise;
              }
            }
          }
          if (failure) {
            return failure;
          }
          if (!done) {
            return { execution: "result_unknown", diagnostic: "interrupted" };
          }
          if (done.finishReason !== undefined && done.finishReason !== "stop") {
            return { execution: "failed", diagnostic: "text_incomplete", done };
          }
          return { execution: "succeeded", done };
        } finally {
          controller.signal.removeEventListener("abort", cancel);
          reader.releaseLock();
        }
      }

      let outcome: GenerationTextOutcome;
      try {
        const consumed = await Promise.race([consume(), abortOutcome.promise]);
        outcome = failure ?? consumed;
      } catch {
        outcome = failure ?? {
          execution: "failed",
          diagnostic: "text_stream_failed",
          done,
        };
      } finally {
        clearTimeout(inactivity);
        clearTimeout(deadline);
      }
      try {
        if (outcome.execution === "succeeded") {
          snapshot.flush();
        }
        // Until the terminal write commits, snapshots must still describe
        // the executing run and the sequence already published for it.
        return await settle(outcome);
      } finally {
        running.delete(runId);
        closeSnapshot();
      }
    },
  };
}

export type GenerationTextWorker = ReturnType<
  typeof createGenerationTextWorker
>;
