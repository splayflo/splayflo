import type { MediaRef } from "@/assets/types";
import { effectiveLlmVersionMedia } from "./effectiveLlmVersionMedia";
import { selectedLlmHistoryVersion } from "./selectedLlmHistoryVersion";
import type { FlowLlmHistoryRecord } from "./types";

/** What projecting a record onto its node depends on. */
export type LlmHistoryProjection = {
  selectedVersionId: string | null;
  /** The selected version's number; null when the record selects none it holds. */
  number: number | null;
  /** The selected version's file; null for a text version or no selection. */
  media: MediaRef | null;
};

/**
 * The selection, and the selected version's `number` and `media`. A record
 * whose projection equals the one last projected needs no new projection; a
 * renumbering or a renamed file from another device changes it with the
 * selection unchanged (sync spec §9, "The media cursor follows a remote
 * change").
 */
export function llmHistoryProjection(
  record: FlowLlmHistoryRecord,
  audioTakeChoices?: unknown
): LlmHistoryProjection {
  const selected = selectedLlmHistoryVersion(record);
  return {
    selectedVersionId: record.selectedVersionId,
    number: selected?.number ?? null,
    media: effectiveLlmVersionMedia(selected, audioTakeChoices) ?? null,
  };
}
