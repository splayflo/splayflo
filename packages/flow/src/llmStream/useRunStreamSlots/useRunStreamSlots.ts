import {
  $flowLlmRunStreams,
  type LlmRunSlot,
} from "@/stores/flowLlmRunStreams";
import { sameRunSlots } from "@/stores/sameRunSlots";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";

const EMPTY: readonly LlmRunSlot[] = [];

/** Subscribe to a node's run ids, launch order, and statuses — never text. */
export function useRunStreamSlots(nodeId: string): readonly LlmRunSlot[] {
  return useStoreSlice(
    $flowLlmRunStreams,
    (all) => {
      const batch = all[nodeId];
      if (!batch) {
        return EMPTY;
      }
      return batch.runs.map((run) => ({
        runId: run.runId,
        launchIndex: run.launchIndex,
        status: run.status,
      }));
    },
    sameRunSlots
  );
}
