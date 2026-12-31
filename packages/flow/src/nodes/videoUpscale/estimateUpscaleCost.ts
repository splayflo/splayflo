import {
  PRICED_BASE_FPS,
  PRICED_DOUBLE_FPS,
  PRO_TIER,
  RESOLUTION_LABELS,
  UPSCALE_60_FPS_MULTIPLIER,
  UPSCALE_PRO_MULTIPLIER,
  UPSCALE_USD_PER_SECOND_AT_30_FPS,
} from "./constants";
import type { EffectiveUpscaleSettings, UpscaleCostEstimate } from "./types";

/** fal's published price for a render, or why there is none. Never estimated past it. */
export function estimateUpscaleCost(
  durationMs: number,
  settings: EffectiveUpscaleSettings
): UpscaleCostEstimate {
  if (settings.sizeMode === "scale") {
    return { kind: "unpublished", reason: "fal publishes no price for Scale." };
  }
  const rate = UPSCALE_USD_PER_SECOND_AT_30_FPS[settings.targetResolution];
  if (rate === undefined) {
    const label =
      Object.entries(RESOLUTION_LABELS).find(
        ([key]) => key === settings.targetResolution
      )?.[1] ?? settings.targetResolution;
    return {
      kind: "unpublished",
      reason: `fal publishes no price for ${label}.`,
    };
  }
  if (
    settings.targetFps !== PRICED_BASE_FPS &&
    settings.targetFps !== PRICED_DOUBLE_FPS
  ) {
    return {
      kind: "unpublished",
      reason: `fal publishes no price at ${settings.targetFps} fps.`,
    };
  }
  const fpsFactor =
    settings.targetFps === PRICED_DOUBLE_FPS ? UPSCALE_60_FPS_MULTIPLIER : 1;
  const tierFactor =
    settings.enhancementTier === PRO_TIER ? UPSCALE_PRO_MULTIPLIER : 1;
  return {
    kind: "price",
    usd: (durationMs / 1000) * rate * fpsFactor * tierFactor,
  };
}
