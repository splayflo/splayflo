import type { ImageTransitionSettings } from "@/components/NodeUI/presets/ImageTransition/ImageTransition.types";
import { IMAGE_TRANSITION_PRESETS } from "@/components/NodeUI/presets/ImageTransition/presets";

/** Toggle a group of ordinary values; no hidden renderer mode is introduced. */
export function toggleImageTransitionPreset(
  settings: ImageTransitionSettings,
  id: string,
  enabled: boolean,
  remembered?: ImageTransitionSettings
): ImageTransitionSettings {
  const preset = IMAGE_TRANSITION_PRESETS.find((item) => item.id === id);
  if (!preset) {
    return settings;
  }
  const patch = enabled
    ? remembered
      ? Object.fromEntries(
          Object.entries(preset.disabledSettings).map(([field, value]) => [
            field,
            Reflect.get(remembered, field) ?? value,
          ])
        )
      : preset.settings
    : preset.disabledSettings;
  return { ...settings, ...patch, connection: true, style: "dive" };
}
