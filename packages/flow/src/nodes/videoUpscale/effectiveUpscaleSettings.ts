import type { SettingDomain } from "@splayflo/models/contracts/types";
import { DEFAULT_TARGET_RESOLUTION } from "./constants";
import type { EffectiveUpscaleSettings, VideoUpscaleSettings } from "./types";

/**
 * Fills each unchosen setting with fal's default, read from the contract
 * (the resolution's from the node's constant). A domain with no default
 * leaves "" or NaN, which the setting check refuses visibly.
 */
export function effectiveUpscaleSettings(
  settings: VideoUpscaleSettings,
  domains: Readonly<Record<string, SettingDomain>>
): EffectiveUpscaleSettings {
  const fallback = (key: string) => {
    const domain = domains[key];
    return domain?.default.kind === "value" ? domain.default.value : undefined;
  };
  const text = (key: string, chosen: string | undefined): string => {
    if (chosen !== undefined) {
      return chosen;
    }
    const value = fallback(key);
    return typeof value === "string" ? value : "";
  };
  const number = (key: string, chosen: number | undefined): number => {
    if (chosen !== undefined) {
      return chosen;
    }
    const value = fallback(key);
    return typeof value === "number" ? value : Number.NaN;
  };
  return {
    sizeMode: settings.sizeMode ?? "resolution",
    targetResolution: settings.targetResolution ?? DEFAULT_TARGET_RESOLUTION,
    scaleRatio: settings.scaleRatio,
    targetFps: number("targetFps", settings.targetFps),
    enhancementTier: text("enhancementTier", settings.enhancementTier),
    enhancementPreset: text("enhancementPreset", settings.enhancementPreset),
    fidelity: text("fidelity", settings.fidelity),
    bitDepth: number("bitDepth", settings.bitDepth),
  };
}
