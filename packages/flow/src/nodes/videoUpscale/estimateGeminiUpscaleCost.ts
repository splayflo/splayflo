import { GEMINI_UPSCALE_USD_PER_OUTPUT_SECOND } from "@splayflo/models/contracts/models/fal/geminiOmniFlash12Variants";
import type { UpscaleCostEstimate, VideoMediaRef } from "./types";

/** fal quotes named resolution pairs. A nonstandard size has no published rate. */
export function estimateGeminiUpscaleCost(
  source: VideoMediaRef,
  resolution: string
): UpscaleCostEstimate {
  const shortEdge = Math.min(source.width, source.height);
  const rate =
    GEMINI_UPSCALE_USD_PER_OUTPUT_SECOND[`${shortEdge}p-to-${resolution}`];
  if (rate === undefined) {
    return {
      kind: "unpublished",
      reason: "fal publishes no price for this source and target resolution.",
    };
  }
  return { kind: "price", usd: (source.durationMs / 1000) * rate };
}
