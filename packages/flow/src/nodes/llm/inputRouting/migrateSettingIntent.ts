import { isRecord } from "@/utils/isRecord";
import type { SettingIntent } from "./types";

/** Historical text sampling defaults only; media settings had no attributable defaults. */
export function migrateSettingIntent(
  settings: unknown,
  saved?: unknown
): SettingIntent {
  const explicitKeys: SettingIntent["explicitKeys"] = {
    text: [],
    image: [],
    video: [],
    audio: [],
  };
  const historical: Readonly<Record<string, number>> = {
    topP: 1,
    frequencyPenalty: 0,
    presencePenalty: 0,
  };
  const prior =
    isRecord(saved) && saved.version === 1 && isRecord(saved.explicitKeys)
      ? saved.explicitKeys
      : undefined;
  for (const modality of [
    "text",
    "image",
    "video",
    "audio",
  ] satisfies readonly (keyof SettingIntent["explicitKeys"])[]) {
    const keys = prior?.[modality];
    const values =
      isRecord(settings) && isRecord(settings[modality])
        ? settings[modality]
        : {};
    explicitKeys[modality] =
      Array.isArray(keys) && keys.every((key) => typeof key === "string")
        ? [...new Set(keys)].sort()
        : Object.entries(values)
            .filter(
              ([key, value]) =>
                value !== undefined &&
                (modality !== "text" ||
                  historical[key] === undefined ||
                  historical[key] !== value)
            )
            .map(([key]) => key)
            .sort();
  }
  return { version: 1, explicitKeys };
}
