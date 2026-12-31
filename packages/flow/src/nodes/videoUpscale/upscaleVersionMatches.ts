import type { SubmissionManifest } from "@splayflo/wire";
import type { GenerationMeta } from "@/llmHistory/types";

const canonical = (settings: SubmissionManifest["settings"]): string =>
  settings
    .map((setting) => `${setting.key}=${String(setting.value)}`)
    .sort()
    .join("&");

/** Whether a version was rendered from these settings and this source. */
export function upscaleVersionMatches(
  gen: GenerationMeta,
  settings: SubmissionManifest["settings"],
  sourceAssetId: string,
  modelRef: string
): boolean {
  if (gen.operationSettings === undefined || gen.inputAssetIds === undefined) {
    return false;
  }
  return (
    gen.modelRef === modelRef &&
    canonical(gen.operationSettings) === canonical(settings) &&
    gen.inputAssetIds.length === 1 &&
    gen.inputAssetIds[0] === sourceAssetId
  );
}
