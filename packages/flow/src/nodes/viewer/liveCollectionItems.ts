import type { CollectionItem } from "@/collections/types";
import type {
  LlmRunSlot,
  LlmRunStreamStatus,
} from "@/stores/flowLlmRunStreams";

export type LiveCollectionItem = CollectionItem & {
  live: true;
  status: LlmRunStreamStatus;
};

/** Project the fixed set of in-flight runs into provisional gallery items. */
export function liveCollectionItems(
  slots: readonly LlmRunSlot[],
  datatype: string
): readonly LiveCollectionItem[] {
  return slots
    .filter((slot) => slot.status !== "failed" && slot.status !== "aborted")
    .map((slot) => ({
      versionId: slot.runId,
      index: 0,
      datatype,
      payload: undefined,
      createdAt: 0,
      live: true,
      status: slot.status,
    }));
}
