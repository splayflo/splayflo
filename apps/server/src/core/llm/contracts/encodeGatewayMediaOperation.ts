import { type OperationContract, parseModelRef } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import type { ImageJobSettings } from "@/core/llm/imageJobs/types";
import type { VideoProviderInput } from "@/core/llm/video/types";
import { composeManifestPrompt } from "./composeManifestPrompt";
import type { CheckedImage, EncodedOperation } from "./types";
/** Installed SDK's finite media surface; Last/Camera and vendor-only fields refuse before dispatch. */
export function encodeGatewayMediaOperation(
  contract: OperationContract,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): EncodedOperation {
  const ref = parseModelRef(contract.modelRef),
    binding = contract.binding;
  if (
    ref?.host !== "vercel" ||
    (binding.codec !== "ai-sdk-image" && binding.codec !== "ai-sdk-video") ||
    contract.routePolicy.kind === "exact-endpoint" ||
    binding.conversions.length
  ) {
    throw new Error("Unsupported Gateway media binding");
  }
  const images: string[] = [];
  for (const input of manifest.inputs) {
    if (input.kind === "text") {
      continue;
    }
    if (
      input.kind !== "image" ||
      input.role !==
        (binding.codec === "ai-sdk-image" ? "references" : "firstFrame")
    ) {
      throw new Error("Gateway SDK cannot express this media role");
    }
    const file = files.get(input.fileIndex);
    if (!file) {
      throw new Error("Assigned image is missing");
    }
    images.push(file.dataUrl);
  }
  if (binding.codec === "ai-sdk-video" && images.length > 1) {
    throw new Error("Gateway SDK accepts one First frame");
  }
  const settings: ImageJobSettings &
    NonNullable<VideoProviderInput["settings"]> = {};
  for (const setting of manifest.settings) {
    const field = binding.settingFields[setting.key];
    if (field === "seed" && typeof setting.value === "number") {
      settings.seed = setting.value;
    } else if (
      field === "aspectRatio" &&
      typeof setting.value === "string" &&
      /^\d+:\d+$/.test(setting.value)
    ) {
      settings.aspectRatio = setting.value;
    } else if (
      binding.codec === "ai-sdk-video" &&
      field === "duration" &&
      typeof setting.value === "number"
    ) {
      settings.duration = setting.value;
    } else {
      throw new Error("Gateway SDK cannot express this setting");
    }
  }
  const request = {
    model: ref.modelId,
    prompt: composeManifestPrompt(manifest),
    settings,
  };
  return binding.codec === "ai-sdk-image"
    ? {
        kind: "sdk-image",
        request: { ...request, ...(images.length ? { images } : {}) },
      }
    : {
        kind: "sdk-video",
        request: { ...request, ...(images.length ? { image: images[0] } : {}) },
      };
}
