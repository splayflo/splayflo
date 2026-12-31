import { NANO_BANANA_3_MODEL } from "@splayflo/models/contracts/models/fal/nanoBanana3";
import { isRecord } from "@/utils/isRecord";
import { migrateSettingIntent } from "./migrateSettingIntent";
import type { SettingIntent } from "./types";

/** Clear the model-specific setting and its pin without rewriting other saved fields. */
export function clearNanoBananaBackground(
  data: Record<string, unknown>,
  nextModelRef: string
): { settings: Record<string, unknown>; settingIntent: SettingIntent } | null {
  if (nextModelRef === NANO_BANANA_3_MODEL) {
    return null;
  }
  const saved = isRecord(data.settings) ? data.settings : {};
  const image = isRecord(saved.image) ? saved.image : {};
  const settingIntent = migrateSettingIntent(saved, data.settingIntent);
  if (
    !(
      Object.hasOwn(image, "background") ||
      settingIntent.explicitKeys.image.includes("background")
    )
  ) {
    return null;
  }
  const { background: _background, ...rest } = image;
  return {
    settings: { ...saved, image: rest },
    settingIntent: {
      ...settingIntent,
      explicitKeys: {
        ...settingIntent.explicitKeys,
        image: settingIntent.explicitKeys.image.filter(
          (key) => key !== "background"
        ),
      },
    },
  };
}
