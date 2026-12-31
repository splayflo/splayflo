import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { GENERATIVE_KIND_BY_MODALITY } from "./constants";
import { historyVersionMatchesKind } from "./historyVersionMatchesKind";
import type { LlmModality } from "./types";

/**
 * Drops the versions a node of this modality cannot hold: media from a text
 * node, text from an image node. A legacy `llm` node held every kind; the
 * node runs this at every open, so a failed write is tried again at the
 * next one. A selection on a dropped version moves to the newest left; no
 * selection stays none (an open batch with no winner yet). Answers `record`
 * itself when nothing is dropped.
 */
export function dropMismatchedLlmHistoryVersions(
  record: FlowLlmHistoryRecord,
  modality: LlmModality,
  updatedAt: number
): FlowLlmHistoryRecord {
  // A 3D node is no generative kind: its versions are matched by the media
  // they hold, never through the map of generate-node kinds.
  const versions =
    modality === "model"
      ? record.versions.filter((version) => version.media?.kind === "model")
      : record.versions.filter((version) =>
          historyVersionMatchesKind(
            version,
            GENERATIVE_KIND_BY_MODALITY[modality]
          )
        );
  if (versions.length === record.versions.length) {
    return record;
  }
  const selectionKept =
    record.selectedVersionId === null ||
    versions.some((version) => version.id === record.selectedVersionId);
  return {
    ...record,
    versions,
    selectedVersionId: selectionKept
      ? record.selectedVersionId
      : (versions[0]?.id ?? null),
    updatedAt,
  };
}
