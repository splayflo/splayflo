import { isMediaRef } from "@/assets/isMediaRef";
import {
  FLOW_CLIPBOARD_TYPE,
  FLOW_CLIPBOARD_VERSION,
} from "@/clipboard/constants";
import type { FlowClipboardPayload } from "@/clipboard/types";
import { isGenerationMeta } from "@/llmHistory/isGenerationMeta";
import { isRecord } from "@/utils/isRecord";

export function isFlowClipboardPayload(
  value: unknown
): value is FlowClipboardPayload {
  return (
    isRecord(value) &&
    value.type === FLOW_CLIPBOARD_TYPE &&
    value.version === FLOW_CLIPBOARD_VERSION &&
    Array.isArray(value.nodes) &&
    value.nodes.every(
      (node) =>
        isRecord(node) &&
        typeof node.id === "string" &&
        isRecord(node.position) &&
        typeof node.position.x === "number" &&
        typeof node.position.y === "number" &&
        isRecord(node.data)
    ) &&
    Array.isArray(value.edges) &&
    value.edges.every(
      (edge) =>
        isRecord(edge) &&
        typeof edge.id === "string" &&
        typeof edge.source === "string" &&
        typeof edge.target === "string"
    ) &&
    isRecord(value.histories) &&
    Object.values(value.histories).every((entry) => {
      if (!(isRecord(entry) && isRecord(entry.version))) {
        return false;
      }
      if (entry.kind === "llm") {
        const { media, audioTakes, selectedTrackId } = entry.version;
        return (
          typeof entry.version.text === "string" &&
          typeof entry.version.startedAt === "number" &&
          typeof entry.version.finishedAt === "number" &&
          (media === undefined || isMediaRef(media)) &&
          (audioTakes === undefined
            ? selectedTrackId === undefined
            : isGenerationAudioTakeSet(audioTakes) &&
              isMediaRef(media) &&
              media.kind === "audio" &&
              audioTakes.slots.some(
                (slot) =>
                  slot.status === "ready" &&
                  slot.trackId === audioTakes.primaryTrackId &&
                  slot.media.assetId === media.assetId
              ) &&
              (selectedTrackId === undefined ||
                audioTakes.slots.some(
                  (slot) =>
                    slot.status === "ready" && slot.trackId === selectedTrackId
                ))) &&
          isGenerationMeta(entry.version.gen)
        );
      }
      return (
        entry.kind === "textEditor" &&
        typeof entry.version.markdown === "string"
      );
    })
  );
}

import { isGenerationAudioTakeSet } from "@splayflo/sync";
