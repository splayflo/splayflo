import { atom, type ReadableAtom } from "nanostores";

/** A chat reply streaming in, in this tab. Reasoning lives only here: it is never stored. */
export type ChatStream = {
  /** The user message it answers. */
  replyTo: string;
  text: string;
  reasoning: string;
  startedAt: number;
};

const $streams = atom<ReadonlyMap<string, ChatStream>>(new Map());

/**
 * The reply each chat node is streaming, keyed by node id. The request
 * belongs to the node, not to a component: its controller lives in this
 * module, so the panel or the card unmounting changes nothing.
 */
export const $flowChatStreams: ReadableAtom<ReadonlyMap<string, ChatStream>> =
  $streams;

const controllers = new Map<string, AbortController>();
const stopped = new Set<string>();

function withEntry(nodeId: string, entry: ChatStream | null): void {
  const next = new Map($streams.get());
  if (entry === null) {
    next.delete(nodeId);
  } else {
    next.set(nodeId, entry);
  }
  $streams.set(next);
}

export function beginFlowChatStream(
  nodeId: string,
  replyTo: string,
  controller: AbortController,
  now: number
): void {
  controllers.set(nodeId, controller);
  stopped.delete(nodeId);
  withEntry(nodeId, { replyTo, text: "", reasoning: "", startedAt: now });
}

export function appendFlowChatStream(
  nodeId: string,
  delta: { text?: string; reasoning?: string }
): void {
  const current = $streams.get().get(nodeId);
  if (current === undefined) {
    return;
  }
  withEntry(nodeId, {
    ...current,
    text: current.text + (delta.text ?? ""),
    reasoning: current.reasoning + (delta.reasoning ?? ""),
  });
}

export function endFlowChatStream(nodeId: string): void {
  controllers.delete(nodeId);
  stopped.delete(nodeId);
  if ($streams.get().has(nodeId)) {
    withEntry(nodeId, null);
  }
}

/** Stop: the partial reply is kept. Marks the stream stopped, then aborts it. */
export function stopFlowChatStream(nodeId: string): void {
  const controller = controllers.get(nodeId);
  if (controller === undefined) {
    return;
  }
  stopped.add(nodeId);
  controller.abort();
}

/** The node was deleted: the reply is lost, so nothing is marked. */
export function abortFlowChatStream(nodeId: string): void {
  controllers.get(nodeId)?.abort();
}

/** The editor or the canvas closed: every reply is lost, so nothing is marked. */
export function abortAllFlowChatStreams(): void {
  for (const controller of controllers.values()) {
    controller.abort();
  }
}

export function isFlowChatStreamStopped(nodeId: string): boolean {
  return stopped.has(nodeId);
}

const $failures = atom<ReadonlyMap<string, ReadonlyMap<string, string>>>(
  new Map()
);

/**
 * Why a request failed, per chat node and user message, in the tab that sent
 * it only: "No reply" itself is never stored.
 */
export const $flowChatFailures: ReadableAtom<
  ReadonlyMap<string, ReadonlyMap<string, string>>
> = $failures;

function withFailures(
  nodeId: string,
  change: (current: Map<string, string>) => void
): void {
  const next = new Map($failures.get());
  const messages = new Map(next.get(nodeId));
  change(messages);
  if (messages.size === 0) {
    next.delete(nodeId);
  } else {
    next.set(nodeId, messages);
  }
  $failures.set(next);
}

export function recordFlowChatFailure(
  nodeId: string,
  messageId: string,
  error: string
): void {
  withFailures(nodeId, (messages) => messages.set(messageId, error));
}

export function clearFlowChatFailure(nodeId: string, messageId: string): void {
  if ($failures.get().get(nodeId)?.has(messageId) !== true) {
    return;
  }
  withFailures(nodeId, (messages) => messages.delete(messageId));
}

export function resetFlowChatFailures(): void {
  $failures.set(new Map());
}
