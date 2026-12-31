import type { Edge, Node } from "@xyflow/react";
import type { CanvasDoc } from "@/canvasDoc/types";
import { collectCopySet } from "@/clipboard/collectCopySet/collectCopySet";
import {
  FLOW_CLIPBOARD_TYPE,
  FLOW_CLIPBOARD_VERSION,
} from "@/clipboard/constants";
import { stripNodeForCopy } from "@/clipboard/stripNodeForCopy/stripNodeForCopy";
import type {
  FlowClipboardHistoryEntry,
  FlowClipboardPayload,
} from "@/clipboard/types";
import {
  effectiveLlmVersionMedia,
  selectedAudioTrackId,
} from "@/llmHistory/effectiveLlmVersionMedia";
import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { isChatPromptSourceHandle } from "@/nodes/chat/isChatPromptSourceHandle";
import { SEGMENT_IMAGE_KIND } from "@/nodes/segmentImage/constants";
import { segmentVersionOutputs } from "@/nodes/segmentImage/segmentVersionOutputs";
import { selectedTextEditorHistoryVersion } from "@/textEditorHistory/selectedTextEditorHistoryVersion";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";
import { getNodeKind } from "@/utils/getNodeKind";
import { isVersionedOutputKind } from "@/utils/isVersionedOutputKind";

export function collectCanvasSelection(
  nodes: readonly Node[],
  edges: readonly Edge[],
  readLlm: (id: string) => FlowLlmHistoryRecord | null,
  readText: (id: string) => FlowTextEditorHistoryRecord | null,
  settle?: CanvasDoc["settle"]
): { payload: FlowClipboardPayload; historyPending: boolean } | null {
  const copySet = collectCopySet(nodes);
  if (copySet.length === 0) {
    return null;
  }

  const copyIds = new Set(copySet.map((node) => node.id));
  // A bound edit may still be in React Flow's queue. Use its latest prompt
  // data and keep the positions collectCopySet calculated for detached nodes.
  const settled = settle?.({ nodes: copySet }).nodes ?? copySet;
  const copiedNodes = copySet.map((node, index) =>
    stripNodeForCopy(
      { ...node, data: settled[index]?.data ?? node.data },
      node.parentId !== undefined && copyIds.has(node.parentId)
    )
  );
  // A pasted Chat starts with an empty conversation, so its prompt sockets
  // have no corresponding endpoints in the copy.
  const copiedEdges = edges.filter(
    (edge) =>
      copyIds.has(edge.source) &&
      copyIds.has(edge.target) &&
      !isChatPromptSourceHandle(edge.sourceHandle)
  );
  const histories: Record<string, FlowClipboardHistoryEntry> = {};
  let historyPending = false;

  for (const [index, node] of copySet.entries()) {
    const kind = getNodeKind(node);
    const copiedNode = copiedNodes[index];
    if (copiedNode === undefined) {
      continue;
    }

    if (isVersionedOutputKind(kind)) {
      const record = readLlm(node.id);
      if (record === null) {
        historyPending = true;
        continue;
      }
      const selected = selectedLlmHistoryVersion(record);
      if (kind === SEGMENT_IMAGE_KIND) {
        Object.assign(copiedNode.data, segmentVersionOutputs(selected));
      }
      if (selected === null) {
        continue;
      }
      const choices = settled[index]?.data.audioTakeChoices;
      const takes = selected.audioTakes;
      const selectedTrackId = takes
        ? selectedAudioTrackId(takes, selected.id, choices)
        : null;
      histories[node.id] = {
        kind: "llm",
        version: {
          text: selected.text,
          startedAt: selected.startedAt,
          finishedAt: selected.finishedAt,
          ...(selected.media === undefined ? {} : { media: selected.media }),
          ...(takes === undefined ? {} : { audioTakes: takes }),
          ...(selectedTrackId === null ||
          selectedTrackId === takes?.primaryTrackId
            ? {}
            : { selectedTrackId }),
          gen: selected.gen,
        },
      };
      if (kind !== SEGMENT_IMAGE_KIND) {
        copiedNode.data.media =
          effectiveLlmVersionMedia(selected, choices) ?? null;
      }
      continue;
    }

    if (kind !== "textEditor") {
      continue;
    }

    const record = readText(node.id);
    if (record === null) {
      historyPending = true;
      if (
        typeof copiedNode.data.value === "string" &&
        copiedNode.data.value !== ""
      ) {
        histories[node.id] = {
          kind: "textEditor",
          version: { markdown: copiedNode.data.value },
        };
      }
      continue;
    }
    const selected = selectedTextEditorHistoryVersion(record);
    if (selected === null) {
      continue;
    }
    histories[node.id] = {
      kind: "textEditor",
      version: { markdown: selected.markdown },
    };
    copiedNode.data.value = selected.markdown;
  }

  const payload = {
    type: FLOW_CLIPBOARD_TYPE,
    version: FLOW_CLIPBOARD_VERSION,
    nodes: copiedNodes,
    edges: copiedEdges,
    histories,
  } satisfies FlowClipboardPayload;

  return { payload, historyPending };
}
