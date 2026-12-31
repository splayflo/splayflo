import type {
  GenerationTextEvent,
  GenerationTextSnapshot,
} from "@splayflo/wire";

/** Apply only a contiguous tail to a snapshot. Sequence is across both channels. */
export function reconcileTextSnapshot(
  snapshot: GenerationTextSnapshot,
  events: readonly GenerationTextEvent[]
): { snapshot: GenerationTextSnapshot; gap: boolean } {
  // A durable terminal snapshot restarts at sequence zero and carries no
  // reasoning. Its sequence does not refer to the earlier live buffer.
  if (snapshot.execution !== "executing") {
    return { snapshot, gap: false };
  }
  let current = snapshot;
  // Reconnect and buffered events can include already fetched revisions.
  const matching = events
    .filter(
      ({ batchId, runId }) =>
        batchId === snapshot.batchId && runId === snapshot.runId
    )
    .sort((a, b) => a.sequence - b.sequence);
  for (const event of matching) {
    if (event.epoch !== current.epoch) {
      return { snapshot: current, gap: true };
    }
    if (event.sequence <= current.sequence) {
      continue;
    }
    if (
      event.sequence !== current.sequence + 1 ||
      event.offset !== current[event.channel].length
    ) {
      return { snapshot: current, gap: true };
    }
    current = {
      ...current,
      sequence: event.sequence,
      [event.channel]: current[event.channel] + event.delta,
    };
  }
  return { snapshot: current, gap: false };
}
