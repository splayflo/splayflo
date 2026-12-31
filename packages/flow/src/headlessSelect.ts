import { toMediaRef } from "./assets/toMediaRef";
import { llmHistoryCollectionItems } from "./collections/llmHistoryCollectionItems";
import type { CollectionItem } from "./collections/types";
import type { planSelectChoices } from "./headless.d";
import { isFlowLlmHistoryRecord } from "./llmHistory/isFlowLlmHistoryRecord";
import { CAPTURE_FRAME_OUT } from "./nodes/captureFrame/constants";
import { readSelectPicks } from "./nodes/select/readSelectPicks";
import { selectCandidates } from "./nodes/select/selectCandidates";
import {
  readSelectedItem,
  readSelectedItems,
  SELECT_SOURCE,
} from "./nodes/select/selectedOutput";

export const selectChoices: typeof planSelectChoices = (args) => {
  const { source, history, scalar } = args;
  let items: readonly CollectionItem[] = [];
  if (
    [CAPTURE_FRAME_OUT, "image-upscale-out", "replace-out", "llm-out"].includes(
      source.sourceHandle ?? ""
    )
  ) {
    if (isFlowLlmHistoryRecord(history)) {
      items = llmHistoryCollectionItems(history, "image", (v) => {
        const f = toMediaRef(v.media);
        return f?.kind === "image" ? f : undefined;
      });
    }
  } else if (args.sourceKind === "select" && args.parent) {
    const projected = projectSelectSource(
      args.sourceData,
      args.parent.sourceNodeId,
      args.parent.sourceHandle
    );
    const one = readSelectedItem(projected, source.sourceHandle);
    items =
      source.sourceHandle === "select-out"
        ? readSelectedItems(projected)
        : one
          ? [one]
          : [];
  } else if (scalar?.kind === "image") {
    items = [
      {
        versionId: `${source.sourceNodeId}:asset:${scalar.assetId}`,
        index: 0,
        datatype: "image",
        payload: scalar,
        createdAt: 0,
      },
    ];
  }
  return selectCandidates(
    source,
    items,
    readSelectPicks(args.data),
    args.sourceKind === "llmImage"
  ).flatMap((g) => g.candidates);
};

export function projectSelectSource(
  data: Record<string, unknown>,
  sourceNodeId: string,
  sourceHandle: string | null
) {
  return { ...data, [SELECT_SOURCE]: { sourceNodeId, sourceHandle } };
}
