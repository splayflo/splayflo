import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type { GeneratorSequenceRow } from "./readGeneratorSequence";

export function sequenceRowHistory(
  history: FlowLlmHistoryRecord | null,
  row: GeneratorSequenceRow
): { count: number; lastTake: number } {
  let count = 0;
  let lastTake = 0;
  for (const version of history?.versions ?? []) {
    const tag = version.gen.sequence;
    if (!version.media || tag?.kind !== row.kind || tag.key !== row.key) {
      continue;
    }
    count++;
    const take = tag.take ?? 0;
    lastTake = Math.max(lastTake, take);
  }
  return { count, lastTake: Math.max(lastTake, count) };
}
