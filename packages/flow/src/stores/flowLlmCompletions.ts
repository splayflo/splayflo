import { atom } from "nanostores";

/**
 * A node's committed output — what downstream resolvers read. In-flight text
 * lives in `$flowLlmRunStreams`; nothing writes here mid-run.
 */

export type FlowLlmCompletion = {
  nodeId: string;
  text: string;
  /** Run-local: the viewer's thinking block. Never persisted with the canvas. */
  reasoning: string;
  isStreaming: boolean;
  error: string | null;
  startedAt: number;
  finishedAt: number | null;
};

export const $flowLlmCompletions = atom<Record<string, FlowLlmCompletion>>({});

export function resetFlowLlmCompletions(): void {
  $flowLlmCompletions.set({});
}

export function publishLlmCompletion(completion: FlowLlmCompletion): void {
  $flowLlmCompletions.set({
    ...$flowLlmCompletions.get(),
    [completion.nodeId]: completion,
  });
}

export function clearLlmCompletion(nodeId: string): void {
  const current = $flowLlmCompletions.get();
  if (!(nodeId in current)) {
    return;
  }
  const next = { ...current };
  delete next[nodeId];
  $flowLlmCompletions.set(next);
}
