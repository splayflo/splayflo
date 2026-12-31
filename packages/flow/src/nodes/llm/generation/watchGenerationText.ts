import type {
  GenerationAccepted,
  GenerationTextEvent,
  GenerationTextSnapshot,
} from "@splayflo/wire";
import { nextPollDelayMs } from "@/nodes/llm/nextPollDelayMs";
import type { GenerationCommandSession } from "@/storage/synced/types";
import { reconcileTextSnapshot } from "./reconcileTextSnapshot";
import type { GenerationNodeTransport } from "./types";

const MAX_BUFFERED_TEXT_EVENTS = 64;

export function watchGenerationText(
  transport: Pick<GenerationNodeTransport, "listen" | "text">,
  address: Pick<GenerationCommandSession, "personId" | "world">,
  batch: GenerationAccepted,
  publish: (snapshot: GenerationTextSnapshot) => void
): () => void {
  const lifetime = new AbortController();
  type Buffer = {
    current: GenerationTextSnapshot | null;
    events: GenerationTextEvent[];
    fetching: boolean;
    overflowed: boolean;
    failures: number;
    retrying: boolean;
  };
  const emptyBuffer = (): Buffer => ({
    current: null,
    events: [],
    fetching: false,
    overflowed: false,
    failures: 0,
    retrying: false,
  });
  const buffers = new Map<string, Buffer>(
    batch.runs.map(({ runId }) => [runId, emptyBuffer()])
  );
  const enqueue = (buffer: Buffer, event: GenerationTextEvent) => {
    if (buffer.events.length === MAX_BUFFERED_TEXT_EVENTS) {
      buffer.events.shift();
      buffer.overflowed = true;
    }
    buffer.events.push(event);
  };
  let newestRevision = batch.revision;
  const mayChange = (snapshot: GenerationTextSnapshot | null) =>
    snapshot === null ||
    snapshot.execution === "waiting" ||
    snapshot.execution === "executing" ||
    (snapshot.execution === "succeeded" && snapshot.history === undefined);
  const unsubscribe = transport.listen((event) => {
    const { scope } = event;
    if (
      lifetime.signal.aborted ||
      scope.signal.aborted ||
      scope.personId !== address.personId ||
      scope.world !== address.world ||
      event.type === "lost"
    ) {
      return;
    }
    const signal = AbortSignal.any([scope.signal, lifetime.signal]);
    const fetch = async (runId: string, buffer: Buffer) => {
      if (
        buffer.fetching ||
        buffer.retrying ||
        signal.aborted ||
        buffers.get(runId) !== buffer
      ) {
        return;
      }
      buffer.fetching = true;
      const requestedRevision = newestRevision;
      try {
        const reply = await transport.text({
          session: scope,
          batchId: batch.batchId,
          runId,
          signal,
        });
        if (signal.aborted || buffers.get(runId) !== buffer) {
          return;
        }
        if (reply.kind !== "reply") {
          retry(runId, buffer);
          return;
        }
        buffer.failures = 0;
        // A reconnect can include buffered events from the previous epoch.
        // An event for a different epoch here requests one fresh baseline.
        const next = reconcileTextSnapshot(reply.value, buffer.events);
        const needsFresh =
          mayChange(reply.value) &&
          (newestRevision > requestedRevision || buffer.overflowed || next.gap);
        buffer.events = [];
        buffer.overflowed = false;
        buffer.current = next.snapshot;
        publish(next.snapshot);
        if (needsFresh) {
          queueMicrotask(() => refresh(runId, buffer));
        }
      } catch {
        retry(runId, buffer);
      } finally {
        buffer.fetching = false;
      }
    };
    const refresh = (runId: string, buffer: Buffer) => {
      fetch(runId, buffer).catch(() => undefined);
    };
    const retry = (runId: string, buffer: Buffer) => {
      if (signal.aborted || buffers.get(runId) !== buffer) {
        return;
      }
      buffer.retrying = true;
      const timer = setTimeout(
        () => {
          signal.removeEventListener("abort", cancel);
          buffer.retrying = false;
          refresh(runId, buffer);
        },
        nextPollDelayMs(buffer.failures++)
      );
      const cancel = () => clearTimeout(timer);
      signal.addEventListener("abort", cancel, { once: true });
    };
    if (event.type === "open") {
      for (const runId of buffers.keys()) {
        const buffer = emptyBuffer();
        buffers.set(runId, buffer);
        refresh(runId, buffer);
      }
      return;
    }
    if (event.value.batchId !== batch.batchId) {
      return;
    }
    if (event.type === "generation") {
      newestRevision = Math.max(newestRevision, event.value.revision);
      for (const [runId, buffer] of buffers) {
        if (mayChange(buffer.current)) {
          refresh(runId, buffer);
        }
      }
      return;
    }
    const delta = event.value;
    const buffer = buffers.get(delta.runId);
    if (
      !buffer ||
      (buffer.current !== null &&
        buffer.current.execution !== "waiting" &&
        buffer.current.execution !== "executing")
    ) {
      return;
    }
    if (
      buffer.fetching ||
      buffer.retrying ||
      buffer.current === null ||
      buffer.current.execution === "waiting"
    ) {
      enqueue(buffer, delta);
      if (!buffer.fetching) {
        refresh(delta.runId, buffer);
      }
      return;
    }
    const previous = buffer.current;
    const next = reconcileTextSnapshot(previous, [delta]);
    buffer.current = next.snapshot;
    if (next.gap) {
      enqueue(buffer, delta);
      refresh(delta.runId, buffer);
    } else if (next.snapshot !== previous) {
      publish(next.snapshot);
    }
  });
  return () => {
    lifetime.abort();
    unsubscribe();
  };
}
