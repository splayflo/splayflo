import type { FlowLlmHistoryVersion } from "@/llmHistory/types";
import { CAPTURE_POSITION_SETTING } from "./constants";

export function captureVersionOptions(
  versions: readonly FlowLlmHistoryVersion[]
) {
  return versions.map((entry) => {
    const position = entry.gen.operationSettings?.find(
      (setting) => setting.key === CAPTURE_POSITION_SETTING
    )?.value;
    return {
      id: entry.id,
      displayId: entry.number,
      timestamp:
        typeof position === "number" && Number.isFinite(position)
          ? `${position.toFixed(3)} s in video`
          : new Date(entry.finishedAt).toLocaleString(),
    };
  });
}
