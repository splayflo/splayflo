import type {
  FlowLlmHistoryRecord,
  FlowLlmHistoryVersion,
} from "@/llmHistory/types";
import {
  CAPTURE_FRAME_OPERATION,
  CAPTURE_POSITION_SETTING,
} from "@/nodes/captureFrame/constants";
import type { CollectionItem } from "./types";

function orderedByBatch(
  versions: readonly FlowLlmHistoryVersion[]
): FlowLlmHistoryVersion[] {
  const ordered: FlowLlmHistoryVersion[] = [];
  let index = 0;

  while (index < versions.length) {
    const batchId = versions[index]?.batchId;
    if (batchId === undefined) {
      const version = versions[index];
      if (version) {
        ordered.push(version);
      }
      index += 1;
      continue;
    }

    let end = index;
    while (end < versions.length && versions[end]?.batchId === batchId) {
      end += 1;
    }
    const group = versions.slice(index, end);
    group.sort((a, b) => (a.launchIndex ?? 0) - (b.launchIndex ?? 0));
    ordered.push(...group);
    index = end;
  }

  return ordered;
}

/**
 * Projects an LLM history into collection items, newest first — the stored
 * order, since appendLlmHistoryVersion prepends. `toPayload` returns undefined
 * to drop a version, which is how callers filter to the handle's current
 * element datatype.
 */
export function llmHistoryCollectionItems(
  record: FlowLlmHistoryRecord | null | undefined,
  datatype: string,
  toPayload: (version: FlowLlmHistoryVersion) => unknown
): CollectionItem[] {
  if (!record) {
    return [];
  }
  const items: CollectionItem[] = [];
  for (const version of orderedByBatch(record.versions)) {
    const payload = toPayload(version);
    if (payload === undefined) {
      continue;
    }
    const capture = version.gen.operation === CAPTURE_FRAME_OPERATION;
    const position = capture
      ? version.gen.operationSettings?.find(
          (setting) => setting.key === CAPTURE_POSITION_SETTING
        )?.value
      : undefined;
    items.push({
      versionId: version.id,
      ...(version.gen.sequence ? { sequence: version.gen.sequence } : {}),
      index: 0,
      datatype,
      payload,
      createdAt: version.finishedAt,
      versionNumber: version.number,
      ...(capture
        ? {
            capturePosition:
              typeof position === "number" && Number.isFinite(position)
                ? position
                : 0,
          }
        : { modelName: version.gen.modelName, mock: version.gen.mock }),
      ...(version.id === record.selectedVersionId ? { selected: true } : {}),
    });
  }
  return items;
}
