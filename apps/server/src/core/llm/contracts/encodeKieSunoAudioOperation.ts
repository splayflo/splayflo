import type { OperationContract, Scalar } from "@splayflo/models";
import { settingValueInDomain } from "@splayflo/models/contracts/validation/settingValueInDomain";
import type { SubmissionManifest } from "@splayflo/wire";
import { composeManifestPrompt } from "./composeManifestPrompt";
import type { EncodedKieSunoAudioOperation } from "./types";

/** Validate active settings and encode the exact reviewed Market request. */
export function encodeKieSunoAudioOperation(
  operation: OperationContract,
  manifest: SubmissionManifest
): EncodedKieSunoAudioOperation {
  const { binding, textPolicy, settings } = operation;
  if (
    binding.codec !== "kie-suno-audio-json" ||
    textPolicy.kind !== "prompt" ||
    manifest.outputModality !== "audio" ||
    manifest.conversation !== undefined ||
    manifest.segmentationGuidance !== undefined ||
    manifest.inputs.some((input) => input.kind !== "text")
  ) {
    throw new Error("Suno accepts only text direction and audio settings");
  }
  const direction = composeManifestPrompt(manifest);
  if (
    !direction.trim() ||
    Array.from(direction).length > (textPolicy.maxLength ?? 0)
  ) {
    throw new Error("Suno direction is missing or exceeds its character limit");
  }

  const input: Record<string, Scalar> = {
    model: binding.engine,
    [binding.roleFields.prompt]: direction,
  };
  const seen = new Set<string>();
  for (const { key, origin, value } of manifest.settings) {
    const domain = Object.hasOwn(settings, key) ? settings[key] : undefined;
    const field = Object.hasOwn(binding.settingFields, key)
      ? binding.settingFields[key]
      : undefined;
    if (
      !(field && domain) ||
      seen.has(key) ||
      !domain.allowedOrigins.includes(origin) ||
      !settingValueInDomain(value, domain) ||
      (origin === "operation-default" &&
        (domain.default.kind !== "value" || domain.default.value !== value))
    ) {
      throw new Error(`Invalid Suno setting: ${key}`);
    }
    seen.add(key);
    input[field] = value;
  }

  if (binding.endpointId === "ai-music-api/generate") {
    input.custom_mode = true;
    if (typeof input.title !== "string" || !input.title.trim()) {
      throw new Error("Suno Music requires a title");
    }
    if (typeof input.instrumental !== "boolean") {
      throw new Error("Suno Music requires the Instrumental setting");
    }
    if (
      input.instrumental
        ? input.lyrics !== undefined
        : typeof input.lyrics !== "string" || !input.lyrics.trim()
    ) {
      throw new Error(
        input.instrumental
          ? "Instrumental music omits lyrics"
          : "Vocal music requires lyrics"
      );
    }
  } else if (typeof input.sound_loop !== "boolean") {
    throw new Error("Suno Sounds requires the Seamless loop setting");
  }

  return { kind: "kie-suno-audio-json", endpointId: binding.endpointId, input };
}
