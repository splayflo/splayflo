import type { CollectionItem, ResolveSourceCollectionFn } from "@splayflo/flow";
import {
  generativeOutDatatype,
  llmHistoryCollectionItems,
  llmHistoryKey,
  readSelectedItem,
  readSelectedItems,
  readSequenceClips,
  SELECT_ITEM_PREFIX,
  SELECT_OUT,
  segmentVersionOutputs,
  selectedAudioTrackId,
  textEditorHistoryCollectionItems,
  textEditorHistoryKey,
  toMediaRef,
  VIDEO_CLIPS_OUT,
} from "@splayflo/flow";
import type { ModelSummary } from "@splayflo/models";
import {
  CAPTURE_FRAME_OUT,
  IMAGE_UPSCALE_OUT_HANDLE,
  LLM_OUT_HANDLE,
  REDUCE_OUT_HANDLE,
  REPLACE_OUT_HANDLE,
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_MASK,
  TEXT_EDITOR_OUT_HANDLE,
  VIEWER_OUT_HANDLE,
} from "../constants";
import { museReadReduceOutput } from "./museReadReduceOutput";
import { museResolveSourcePayload } from "./museResolveSourcePayload";

const IMAGE_DATATYPE = "image";

export function createMuseResolveSourceCollection(
  // Kept so existing tests can still pass a catalog; llm-out visibility
  // follows data.kind, not the injected models.
  _models?: readonly ModelSummary[]
): ResolveSourceCollectionFn {
  return (sourceNode, sourceHandle, histories, canvasId) => {
    if (sourceHandle === SELECT_OUT) {
      return readSelectedItems(sourceNode.data);
    }
    if (sourceHandle?.startsWith(SELECT_ITEM_PREFIX)) {
      const item = readSelectedItem(sourceNode.data, sourceHandle);
      return item === undefined ? [] : [item];
    }
    if (sourceHandle === VIDEO_CLIPS_OUT) {
      return readSequenceClips(sourceNode.data);
    }
    if (
      sourceHandle === CAPTURE_FRAME_OUT ||
      sourceHandle === REPLACE_OUT_HANDLE ||
      sourceHandle === IMAGE_UPSCALE_OUT_HANDLE
    ) {
      const record = histories.llm[llmHistoryKey(canvasId, sourceNode.id)];
      return llmHistoryCollectionItems(record, "image", (version) => {
        const ref = toMediaRef(version.media);
        return ref?.kind === IMAGE_DATATYPE ? ref : undefined;
      });
    }
    if (
      sourceHandle === SEGMENT_IMAGE_MASK ||
      sourceHandle === SEGMENT_IMAGE_CUTOUT
    ) {
      const record = histories.llm[llmHistoryKey(canvasId, sourceNode.id)];
      return llmHistoryCollectionItems(record, "image", (version) => {
        const pair = segmentVersionOutputs(version);
        return (
          (sourceHandle === SEGMENT_IMAGE_MASK
            ? pair.media
            : pair.segmentCutout) ?? undefined
        );
      });
    }
    if (sourceHandle === LLM_OUT_HANDLE) {
      const datatype = generativeOutDatatype(
        typeof sourceNode.data.kind === "string"
          ? sourceNode.data.kind
          : undefined
      );
      const record = histories.llm[llmHistoryKey(canvasId, sourceNode.id)];
      if (
        datatype === "image" ||
        datatype === "video" ||
        datatype === "audio"
      ) {
        const items = llmHistoryCollectionItems(record, datatype, (version) => {
          const ref = toMediaRef(version.media);
          return ref && ref.kind === datatype ? ref : undefined;
        });
        if (datatype !== "audio" || !record) {
          return items;
        }
        return items.flatMap((item) => {
          const takes = record.versions.find(
            ({ id }) => id === item.versionId
          )?.audioTakes;
          if (!takes) {
            return [item];
          }
          const selected = selectedAudioTrackId(
            takes,
            item.versionId,
            sourceNode.data.audioTakeChoices
          );
          return takes.slots.flatMap((slot) =>
            slot.status === "ready"
              ? [
                  {
                    ...item,
                    versionId: `${item.versionId}:take:${slot.position}`,
                    index: slot.position - 1,
                    takePosition: slot.position,
                    selected:
                      item.selected === true && slot.trackId === selected,
                    payload: slot.media,
                  },
                ]
              : []
          );
        });
      }
      if (datatype === "markdown") {
        return llmHistoryCollectionItems(record, "markdown", (version) =>
          version.media === undefined && version.text !== ""
            ? version.text
            : undefined
        );
      }
      return [];
    }

    if (
      sourceHandle === REDUCE_OUT_HANDLE ||
      sourceHandle === VIEWER_OUT_HANDLE
    ) {
      return reduceOutCollection(sourceNode);
    }

    if (sourceHandle === TEXT_EDITOR_OUT_HANDLE) {
      return textEditorHistoryCollectionItems(
        histories.textEditor[textEditorHistoryKey(canvasId, sourceNode.id)],
        "markdown"
      );
    }

    return cursorFallback(sourceNode, sourceHandle);
  };
}

/**
 * Reduce keeps no history of its own — its collection is whatever its runner
 * last materialized, one item per selected element. This is what lets a reduce
 * feed a gallery, or chain into another reduce's collection input. A viewer's
 * pass-through materializes the same way, so a reduce's items pass on as they
 * came.
 */
function reduceOutCollection(sourceNode: {
  id: string;
  data: Record<string, unknown>;
}): readonly CollectionItem[] {
  const { values, datatype } = museReadReduceOutput(sourceNode.data);
  const occurrences = new Map<string, number>();
  return values.map((payload, index) => {
    const ref = toMediaRef(payload);
    let versionId = `${sourceNode.id}:reduce:${index}`;
    if (ref) {
      // Position can move when the upstream producer changes. Keep a socket on
      // the asset it exposed, distinguishing multiple uses of the same asset.
      const occurrence = occurrences.get(ref.assetId) ?? 0;
      occurrences.set(ref.assetId, occurrence + 1);
      versionId = `${sourceNode.id}:asset:${ref.assetId}:${occurrence}`;
    }
    return {
      versionId,
      index: 0,
      datatype: ref?.kind ?? datatype ?? "markdown",
      payload,
      createdAt: 0,
    };
  });
}

/** Sources with no history still answer a collection request, with one item,
 *  so a gallery wired to a dropped image shows a tile instead of erroring. */
function cursorFallback(
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined
): readonly CollectionItem[] {
  const payload = museResolveSourcePayload(sourceNode, sourceHandle, {}, {});
  if (payload === undefined) {
    return [];
  }
  const ref = toMediaRef(payload);
  return [
    {
      versionId: ref
        ? `${sourceNode.id}:asset:${ref.assetId}`
        : `${sourceNode.id}:cursor`,
      index: 0,
      datatype: ref?.kind ?? "markdown",
      payload,
      createdAt: 0,
    },
  ];
}

export const museResolveSourceCollection = createMuseResolveSourceCollection();
