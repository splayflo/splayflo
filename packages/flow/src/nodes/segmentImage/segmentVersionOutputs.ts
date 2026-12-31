import { isSegmentCutoutMedia } from "@splayflo/sync";
import type { FlowLlmHistoryVersion } from "@/llmHistory/types";

export function segmentVersionOutputs(version: FlowLlmHistoryVersion | null) {
  const mask = version?.media;
  const cutout = version?.gen.segmentCutout;
  return mask?.kind === "image" &&
    mask.mime === "image/png" &&
    isSegmentCutoutMedia(cutout) &&
    cutout.width === mask.width &&
    cutout.height === mask.height
    ? { media: mask, segmentCutout: cutout }
    : { media: null, segmentCutout: null };
}
