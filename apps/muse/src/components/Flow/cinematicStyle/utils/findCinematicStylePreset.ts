import type { CinematicStylePreset } from "@splayflo/uikit";
import { CINEMATIC_STYLE_PRESETS } from "../constants";

export function findCinematicStylePreset(
  presetId: string | null,
  presets: readonly CinematicStylePreset[] = CINEMATIC_STYLE_PRESETS
): CinematicStylePreset | undefined {
  return presetId === null
    ? undefined
    : presets.find((preset) => preset.id === presetId);
}
