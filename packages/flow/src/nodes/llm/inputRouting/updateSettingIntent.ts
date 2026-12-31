import type { LlmModalitySettings } from "@/nodes/llm/types";
import type { SettingIntent } from "./types";

/** A change and its intent are one node patch; removing a value removes its pin. */
export function updateSettingIntent(
  intent: SettingIntent,
  previous: LlmModalitySettings,
  next: LlmModalitySettings,
  chosen?: {
    modality: keyof SettingIntent["explicitKeys"];
    keys: readonly string[];
  }
): { settings: LlmModalitySettings; settingIntent: SettingIntent } {
  const explicitKeys = { ...intent.explicitKeys };
  for (const modality of [
    "text",
    "image",
    "video",
    "audio",
  ] satisfies readonly (keyof SettingIntent["explicitKeys"])[]) {
    const before: Readonly<Record<string, unknown>> = previous[modality] ?? {};
    const after: Readonly<Record<string, unknown>> = next[modality] ?? {};
    // A replaced, empty bucket is a reset, including pins whose values
    // were discarded when the saved settings were read.
    if (
      next[modality] !== previous[modality] &&
      Object.keys(after).length === 0
    ) {
      explicitKeys[modality] = [];
      continue;
    }
    const keys = new Set(explicitKeys[modality] ?? []);
    for (const key of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      if (after[key] === undefined) {
        keys.delete(key);
      } else if (after[key] !== before[key]) {
        keys.add(key);
      }
    }
    if (chosen?.modality === modality) {
      for (const key of chosen.keys) {
        if (after[key] !== undefined) {
          keys.add(key);
        }
      }
    }
    explicitKeys[modality] = [...keys].sort();
  }
  return { settings: next, settingIntent: { version: 1, explicitKeys } };
}
