import type { CodecBinding, Scalar } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import { composeManifestPrompt } from "./composeManifestPrompt";
import type { CheckedImage, EncodedKieVideoOperation } from "./types";

export function encodeKieVideoOperation(
  binding: Extract<CodecBinding, { codec: "kie-video-json" }>,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): EncodedKieVideoOperation {
  const prompt = composeManifestPrompt(manifest);
  const input: Record<string, Scalar> = prompt ? { prompt } : {};
  for (const { key, value } of manifest.settings) {
    const field = binding.settingFields[key];
    if (!(field && Object.hasOwn(binding.settingFields, key))) {
      throw new Error("Unsupported Kie video setting");
    }
    input[field] = value;
  }

  const images: EncodedKieVideoOperation["images"][number][] = [];
  for (const use of manifest.inputs) {
    if (use.kind === "text") {
      continue;
    }
    const field =
      use.kind === "image" &&
      (use.role === "references" ||
        use.role === "firstFrame" ||
        use.role === "lastFrame")
        ? binding.roleFields[use.role]
        : undefined;
    if (
      use.kind !== "image" ||
      !field ||
      images.some((image) => image.field === field)
    ) {
      throw new Error("Unsupported or repeated Kie video image role");
    }
    if (field !== "image_urls" && input.resolution === "1080p") {
      throw new Error("Pinned frames require 480p or 720p on Kie.ai");
    }
    const image = files.get(use.fileIndex);
    if (!image) {
      throw new Error("Missing Kie video image");
    }
    images.push({ field, image });
  }
  return {
    kind: "kie-video-json",
    endpointId: binding.endpointId,
    input,
    images,
  };
}
