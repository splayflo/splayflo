import type { SettingDomain } from "@splayflo/models/contracts/types";
import {
  PRO_ONLY_BIT_DEPTHS,
  PRO_TIER,
  UPSCALE_MESSAGES,
  UPSCALE_SETTING_NAMES,
} from "./constants";
import { maxScaleRatio } from "./maxScaleRatio";
import type { EffectiveUpscaleSettings } from "./types";

/**
 * The first reason these settings cannot be sent, or null. Every rule is
 * fal's; nothing here changes a value, it only refuses it.
 */
export function checkUpscaleSettings(
  settings: EffectiveUpscaleSettings,
  source: { width: number; height: number } | null,
  domains: Readonly<Record<string, SettingDomain>>
): string | null {
  const offered: [keyof typeof UPSCALE_SETTING_NAMES, string | number][] = [
    ["enhancementTier", settings.enhancementTier],
    ["enhancementPreset", settings.enhancementPreset],
    ["fidelity", settings.fidelity],
    ["bitDepth", settings.bitDepth],
  ];
  if (settings.sizeMode === "resolution") {
    offered.unshift(["targetResolution", settings.targetResolution]);
  }
  for (const [key, value] of offered) {
    const values = domains[key]?.values;
    if (values === undefined || !values.includes(value)) {
      return `${UPSCALE_SETTING_NAMES[key]} ${String(value)} is not offered.`;
    }
  }
  const fps = domains.targetFps;
  const fpsMin = fps?.minimum ?? Number.NaN;
  const fpsMax = fps?.maximum ?? Number.NaN;
  if (
    !Number.isFinite(settings.targetFps) ||
    settings.targetFps < fpsMin ||
    settings.targetFps > fpsMax
  ) {
    return `Frame rate must be between ${fpsMin} and ${fpsMax} fps.`;
  }
  if (
    PRO_ONLY_BIT_DEPTHS.includes(settings.bitDepth) &&
    settings.enhancementTier !== PRO_TIER
  ) {
    return `${settings.bitDepth}-bit needs the Pro tier.`;
  }
  if (settings.sizeMode === "scale") {
    const ratio = domains.scaleRatio;
    const ratioMin = ratio?.minimum ?? Number.NaN;
    const ratioMax = ratio?.maximum ?? Number.NaN;
    const allowed =
      source === null || source.width <= 0 || source.height <= 0
        ? null
        : maxScaleRatio(source.width, source.height, ratioMax);
    if (allowed !== null && allowed < ratioMin) {
      return UPSCALE_MESSAGES.tooLargeToScale;
    }
    if (settings.scaleRatio === undefined) {
      return UPSCALE_MESSAGES.enterRatio;
    }
    if (
      !Number.isFinite(settings.scaleRatio) ||
      settings.scaleRatio < ratioMin ||
      settings.scaleRatio > ratioMax
    ) {
      return `Scale must be between ×${ratioMin} and ×${ratioMax}.`;
    }
    if (allowed !== null && settings.scaleRatio > allowed) {
      return `×${settings.scaleRatio} would pass 4K for this video; it allows up to ×${Math.floor(allowed * 100) / 100}.`;
    }
  }
  return null;
}
