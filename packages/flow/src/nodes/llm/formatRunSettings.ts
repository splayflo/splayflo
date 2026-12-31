import type { GenerationDraft } from "@/llmHistory/types";

function joinSet(parts: readonly (string | undefined)[]): string | undefined {
  const set = parts.filter((part): part is string => part !== undefined);
  return set.length === 0 ? undefined : set.join(" · ");
}

function labeled(label: string, value: number | undefined): string | undefined {
  return value === undefined ? undefined : `${label} ${value}`;
}

/**
 * The run's settings in a fixed order per modality, unset keys skipped.
 * Operation settings are named by `settingLabels` where it has the key, and
 * by the key itself otherwise.
 */
export function formatRunSettings(
  gen: GenerationDraft,
  settingLabels?: Readonly<Record<string, string>>
): string | undefined {
  if (gen.operationSettings !== undefined) {
    return joinSet(
      gen.operationSettings.map(
        (setting) =>
          `${settingLabels?.[setting.key] ?? setting.key} ${String(setting.value)}`
      )
    );
  }
  if (gen.modality === "image") {
    const {
      aspectRatio,
      imageSize,
      imageResolution,
      quality,
      outputFormat,
      expandPrompt,
      seed,
    } = gen.settings;
    return joinSet([
      aspectRatio,
      imageSize,
      imageResolution,
      quality,
      outputFormat,
      expandPrompt === undefined
        ? undefined
        : `prompt expansion ${expandPrompt ? "on" : "off"}`,
      labeled("seed", seed),
    ]);
  }
  if (gen.modality === "video") {
    const {
      duration,
      resolution,
      aspectRatio,
      generateAudio,
      promptExpansionMode,
      seed,
    } = gen.settings;
    let audio: string | undefined;
    if (generateAudio === undefined) {
      audio = undefined;
    } else if (generateAudio) {
      audio = "audio";
    } else {
      audio = "no audio";
    }
    return joinSet([
      duration === undefined ? undefined : `${duration} s`,
      resolution,
      aspectRatio,
      audio,
      promptExpansionMode === undefined
        ? undefined
        : `prompt expansion ${promptExpansionMode}`,
      labeled("seed", seed),
    ]);
  }
  if (gen.modality === "audio") {
    return joinSet([
      gen.settings.duration === undefined
        ? "Auto duration"
        : `${gen.settings.duration} s`,
      gen.settings.loop ? "Seamless loop" : undefined,
      labeled("influence", gen.settings.promptInfluence),
    ]);
  }
  const { temperature, topP, frequencyPenalty, presencePenalty } = gen.settings;
  return joinSet([
    labeled("temp", temperature),
    labeled("top-p", topP),
    labeled("freq", frequencyPenalty),
    labeled("pres", presencePenalty),
  ]);
}
