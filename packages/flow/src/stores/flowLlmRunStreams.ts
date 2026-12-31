import type { GenerationTextSnapshot } from "@splayflo/wire";
import { atom } from "nanostores";
import type { LlmStreamChannel } from "@/nodes/llm/types";

export type LlmRunStreamStatus = "streaming" | "done" | "failed" | "aborted";

/** One in-flight iteration of a batch. Ephemeral: cleared when the batch settles. */
export type LlmRunStream = {
  runId: string;
  launchIndex: number;
  text: string;
  reasoning: string;
  status: LlmRunStreamStatus;
};

/** What a shell reads — everything except the text, which only a leaf may see. */
export type LlmRunSlot = Omit<LlmRunStream, "text" | "reasoning">;

export type LlmRunBatch = {
  batchId: string;
  /** Ordered by launchIndex, fixed at launch. Never reordered by finish order. */
  runs: readonly LlmRunStream[];
};

export const $flowLlmRunStreams = atom<Record<string, LlmRunBatch>>({});

/** nodeId → runId → channel deltas not yet published. */
const buffers = new Map<
  string,
  Map<string, { text: string; reasoning: string }>
>();
let scheduled = false;

function scheduleFlush(): void {
  if (scheduled) {
    return;
  }
  scheduled = true;
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => flushLlmRunDeltas());
    return;
  }
  queueMicrotask(() => flushLlmRunDeltas());
}

export function flushLlmRunDeltas(): void {
  scheduled = false;
  if (buffers.size === 0) {
    return;
  }

  const current = $flowLlmRunStreams.get();
  const next = { ...current };
  let changed = false;

  for (const [nodeId, pending] of buffers) {
    const batch = next[nodeId];
    if (!batch) {
      continue;
    }
    const runs = batch.runs.map((run) => {
      const delta = pending.get(run.runId);
      return delta === undefined
        ? run
        : {
            ...run,
            text: run.text + delta.text,
            reasoning: run.reasoning + delta.reasoning,
          };
    });
    next[nodeId] = { ...batch, runs };
    changed = true;
  }

  buffers.clear();
  if (changed) {
    $flowLlmRunStreams.set(next);
  }
}

export function startLlmRunBatch(
  nodeId: string,
  batchId: string,
  runs: readonly { runId: string; launchIndex: number }[]
): void {
  buffers.delete(nodeId);
  $flowLlmRunStreams.set({
    ...$flowLlmRunStreams.get(),
    [nodeId]: {
      batchId,
      runs: [...runs]
        .sort((a, b) => a.launchIndex - b.launchIndex)
        .map((run) => ({
          runId: run.runId,
          launchIndex: run.launchIndex,
          text: "",
          reasoning: "",
          status: "streaming",
        })),
    },
  });
}

export function appendLlmRunDelta(
  nodeId: string,
  runId: string,
  delta: string,
  channel: LlmStreamChannel
): void {
  const batch = $flowLlmRunStreams.get()[nodeId];
  if (!batch?.runs.some((run) => run.runId === runId)) {
    return;
  }
  const pending =
    buffers.get(nodeId) ??
    new Map<string, { text: string; reasoning: string }>();
  const current = pending.get(runId) ?? { text: "", reasoning: "" };
  pending.set(runId, {
    text: channel === "text" ? current.text + delta : current.text,
    reasoning:
      channel === "reasoning" ? current.reasoning + delta : current.reasoning,
  });
  buffers.set(nodeId, pending);
  scheduleFlush();
}

function patchRun(
  nodeId: string,
  runId: string,
  patch: (run: LlmRunStream) => LlmRunStream
): void {
  const current = $flowLlmRunStreams.get();
  const batch = current[nodeId];
  if (!batch) {
    return;
  }
  let changed = false;
  const runs = batch.runs.map((run) => {
    if (run.runId !== runId) {
      return run;
    }
    changed = true;
    return patch(run);
  });
  if (!changed) {
    return;
  }
  $flowLlmRunStreams.set({ ...current, [nodeId]: { ...batch, runs } });
}

export function setLlmRunSnapshot(
  nodeId: string,
  snapshot: GenerationTextSnapshot
): void {
  if ($flowLlmRunStreams.get()[nodeId]?.batchId !== snapshot.batchId) {
    return;
  }
  patchRun(nodeId, snapshot.runId, (run) => ({
    ...run,
    text: snapshot.text,
    reasoning: snapshot.reasoning,
    status:
      snapshot.execution === "canceled"
        ? "aborted"
        : snapshot.execution === "succeeded"
          ? "done"
          : snapshot.execution === "waiting" ||
              snapshot.execution === "executing"
            ? "streaming"
            : "failed",
  }));
}

export function finishLlmRun(
  nodeId: string,
  runId: string,
  status: "done" | "failed" | "aborted"
): void {
  flushLlmRunDeltas();
  patchRun(nodeId, runId, (run) => ({ ...run, status }));
}

export function clearLlmRunBatch(nodeId: string): void {
  flushLlmRunDeltas();
  const current = $flowLlmRunStreams.get();
  if (!(nodeId in current)) {
    buffers.delete(nodeId);
    return;
  }
  const next = { ...current };
  delete next[nodeId];
  buffers.delete(nodeId);
  $flowLlmRunStreams.set(next);
}

export function runStreamTextFor(nodeId: string, runId: string): string | null {
  const run = $flowLlmRunStreams
    .get()
    [nodeId]?.runs.find((entry) => entry.runId === runId);
  return run ? run.text : null;
}

export function runStreamReasoningFor(
  nodeId: string,
  runId: string
): string | null {
  const run = $flowLlmRunStreams
    .get()
    [nodeId]?.runs.find((entry) => entry.runId === runId);
  return run ? run.reasoning : null;
}

export function resetFlowLlmRunStreams(): void {
  buffers.clear();
  scheduled = false;
  $flowLlmRunStreams.set({});
}
