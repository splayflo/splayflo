import type { CanvasHistories, CollectionItem } from "@splayflo/flow";
import {
  selectLlmHistoryVersion,
  selectTextEditorHistoryVersion,
} from "@splayflo/flow";
import { toast } from "@splayflo/uikit";
import {
  CAPTURE_FRAME_OUT,
  IMAGE_UPSCALE_OUT_HANDLE,
  LLM_OUT_HANDLE,
  REPLACE_OUT_HANDLE,
  TEXT_EDITOR_OUT_HANDLE,
} from "../constants";

export function canSelectCollectionItem(
  sourceHandle: string | null | undefined
): boolean {
  return (
    sourceHandle === CAPTURE_FRAME_OUT ||
    sourceHandle === REPLACE_OUT_HANDLE ||
    sourceHandle === IMAGE_UPSCALE_OUT_HANDLE ||
    sourceHandle === LLM_OUT_HANDLE ||
    sourceHandle === TEXT_EDITOR_OUT_HANDLE
  );
}

/**
 * Selects a version of the source node's history: one change, applied by
 * storage to the stored record in that record's queue, so it lands after
 * the node's own writes instead of over them (D4). Storage shows the result.
 * For a text editor, the node writes the chosen text into itself once it has
 * no unsaved draft.
 */
export async function museSelectCollectionItem(
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined,
  item: CollectionItem,
  histories: CanvasHistories
): Promise<void> {
  if (item.takePosition !== undefined) {
    return;
  }
  if (sourceHandle === TEXT_EDITOR_OUT_HANDLE) {
    try {
      await histories.update("textEditor", sourceNode.id, (current) =>
        current === null
          ? null
          : selectTextEditorHistoryVersion(current, item.versionId, Date.now())
      );
    } catch {
      toast.error("Could not save the selected text editor version.");
    }
    return;
  }
  try {
    await histories.update("llm", sourceNode.id, (current) =>
      current === null
        ? null
        : selectLlmHistoryVersion(current, item.versionId, Date.now())
    );
  } catch {
    toast.error("Could not save the selected LLM version.");
  }
}
