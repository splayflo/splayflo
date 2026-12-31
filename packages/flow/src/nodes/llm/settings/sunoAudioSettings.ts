import { SUNO_MUSIC_MODEL_REF } from "@splayflo/models/contracts/models/kie/sunoAudio";
import type {
  ResolvedSetting,
  RoutingIssue,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import { settingValueInDomain } from "@splayflo/models/contracts/validation/settingValueInDomain";
import type { LlmModalitySettings } from "@/nodes/llm/types";

/** Project only the authored settings active for this operation. Routing adds defaults. */
export function sunoAudioSettings(
  modelRef: string,
  settings: LlmModalitySettings
): ResolvedSetting[] {
  const music = settings.sunoMusic ?? {};
  const active =
    modelRef === SUNO_MUSIC_MODEL_REF
      ? {
          title: music.title,
          instrumental: music.instrumental,
          lyrics: music.instrumental === false ? music.lyrics : undefined,
          duration: music.duration,
        }
      : { loop: settings.sunoSounds?.loop };
  return Object.entries(active).flatMap(([key, value]) =>
    value === undefined ? [] : [{ key, value, origin: "explicit" }]
  );
}

export function sunoMusicIssues(
  settings: LlmModalitySettings,
  operation: RoutingOperation | undefined
): RoutingIssue[] {
  const music = settings.sunoMusic ?? {};
  const fields = [
    { key: "title", value: music.title, label: "Title" },
    ...(music.instrumental === false
      ? [{ key: "lyrics", value: music.lyrics, label: "Lyrics" }]
      : []),
  ];
  return fields.flatMap(({ key, value, label }) => {
    const domain = operation?.settings[key];
    if (value?.trim() && domain && settingValueInDomain(value, domain)) {
      return [];
    }
    return [
      {
        code: "setting_invalid",
        inputKeys: [],
        message:
          domain?.maximumLength === undefined
            ? `${label} is required.`
            : `${label} must contain 1–${domain.maximumLength} characters.`,
      },
    ];
  });
}
