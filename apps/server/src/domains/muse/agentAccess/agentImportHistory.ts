import {
  isGenerationHistoryRecord,
  isGenerationHistoryVersion,
  type SyncHistoryRecord,
} from "@splayflo/sync";
import {
  isPortableChatMessage,
  isPortableGenerationDraft,
} from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";

const modalities = new Map([
  ["llmImage", "image"],
  ["replace", "image"],
  ["imageUpscale", "image"],
  ["captureFrame", "image"],
  ["segmentImage", "image"],
  ["llmVideo", "video"],
  ["videoUpscale", "video"],
  ["llmAudio", "audio"],
  ["llmText", "text"],
  ["model3d", "model"],
]);
export function importOutputHistory(
  kind: "chat" | "llm",
  record: unknown,
  source: string,
  destination: string,
  type: string
): SyncHistoryRecord | null {
  if (
    !isRecord(record) ||
    record.canvasId !== source ||
    typeof record.nodeId !== "string"
  ) {
    return null;
  }
  if (kind === "llm") {
    if (
      !(
        isGenerationHistoryRecord(record, isGenerationHistoryVersion) &&
        record.versions.every(
          (v) =>
            "modality" in v.gen &&
            v.gen.modality === modalities.get(type) &&
            isPortableGenerationDraft(v.gen)
        )
      )
    ) {
      return null;
    }
    return {
      schemaVersion: 1,
      canvasId: destination,
      nodeId: record.nodeId,
      nextVersionNumber: record.nextVersionNumber,
      selectedVersionId: record.selectedVersionId,
      updatedAt: record.updatedAt,
      versions: record.versions.map(
        ({
          id,
          number,
          text,
          startedAt,
          finishedAt,
          gen,
          batchId,
          launchIndex,
          media,
          audioTakes,
        }) => ({
          id,
          number,
          text,
          startedAt,
          finishedAt,
          gen,
          batchId,
          launchIndex,
          media,
          audioTakes,
        })
      ),
    };
  }
  if (
    type !== "chat" ||
    record.schemaVersion !== 1 ||
    record.selectedVersionId !== null ||
    !Array.isArray(record.versions) ||
    typeof record.nextVersionNumber !== "number" ||
    !Number.isSafeInteger(record.nextVersionNumber) ||
    record.nextVersionNumber < 1 ||
    typeof record.updatedAt !== "number" ||
    !Number.isFinite(record.updatedAt) ||
    record.updatedAt < 0
  ) {
    return null;
  }
  const versions: SyncHistoryRecord["versions"] = [],
    ids = new Set<string>();
  let last = record.nextVersionNumber;
  for (const v of record.versions) {
    if (
      !isRecord(v) ||
      typeof v.id !== "string" ||
      typeof v.number !== "number" ||
      !isPortableChatMessage(v) ||
      v.number >= last ||
      ids.has(v.id)
    ) {
      return null;
    }
    ids.add(v.id);
    last = v.number;
    const {
      id,
      number,
      createdAt,
      role,
      text,
      attachments,
      replyTo,
      status,
      request,
      usage,
    } = v;
    versions.push({
      id,
      number,
      createdAt,
      role,
      text,
      ...(role === "user"
        ? { attachments }
        : { replyTo, status, request, usage }),
    });
  }
  return {
    schemaVersion: 1,
    canvasId: destination,
    nodeId: record.nodeId,
    nextVersionNumber: record.nextVersionNumber,
    selectedVersionId: null,
    updatedAt: record.updatedAt,
    versions,
  };
}
