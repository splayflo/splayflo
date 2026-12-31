import { isGenerationSequenceTag } from "@splayflo/wire";
import { toMediaRef } from "@/assets/toMediaRef";
import { isRecord } from "@/utils/isRecord";
import type { SelectImage, SelectPick } from "./types";

export function readSelectImage(value: unknown): SelectImage | undefined {
  if (
    !isRecord(value) ||
    value.datatype !== "image" ||
    typeof value.versionId !== "string" ||
    typeof value.index !== "number" ||
    typeof value.createdAt !== "number"
  ) {
    return undefined;
  }
  const payload = toMediaRef(value.payload);
  if (payload?.kind !== "image") {
    return undefined;
  }
  const sequence = isGenerationSequenceTag(value.sequence, "image")
    ? value.sequence
    : undefined;
  return {
    versionId: value.versionId,
    index: value.index,
    datatype: "image",
    payload,
    createdAt: value.createdAt,
    ...(sequence ? { sequence } : {}),
    ...(typeof value.versionNumber === "number"
      ? { versionNumber: value.versionNumber }
      : {}),
    ...(typeof value.modelName === "string"
      ? { modelName: value.modelName }
      : {}),
    ...(typeof value.mock === "boolean" ? { mock: value.mock } : {}),
    ...(typeof value.capturePosition === "number" &&
    Number.isFinite(value.capturePosition)
      ? { capturePosition: value.capturePosition }
      : {}),
  };
}

export function readSelectPicks(data: unknown): SelectPick[] {
  if (!(isRecord(data) && Array.isArray(data.picks))) {
    return [];
  }
  const seen = new Set<string>();
  const picks: SelectPick[] = [];
  for (const entry of data.picks) {
    if (
      !isRecord(entry) ||
      typeof entry.sourceNodeId !== "string" ||
      !(
        typeof entry.sourceHandle === "string" || entry.sourceHandle === null
      ) ||
      typeof entry.socketKey !== "string" ||
      seen.has(entry.socketKey)
    ) {
      continue;
    }
    const item = readSelectImage(entry.item);
    if (!item) {
      continue;
    }
    seen.add(entry.socketKey);
    picks.push({
      sourceNodeId: entry.sourceNodeId,
      sourceHandle: entry.sourceHandle,
      socketKey: entry.socketKey,
      item,
    });
  }
  return picks;
}
