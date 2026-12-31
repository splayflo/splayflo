import { $flowLlmRunStreams } from "@/stores/flowLlmRunStreams";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";

/** Reasoning for exactly one in-flight run, or null when it is not present. */
export function useRunStreamReasoning(
  nodeId: string,
  runId: string
): string | null {
  return useStoreSlice(
    $flowLlmRunStreams,
    (all) =>
      all[nodeId]?.runs.find((run) => run.runId === runId)?.reasoning ?? null
  );
}
