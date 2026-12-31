import type { GenerationDraft } from "@/llmHistory/types";
import { replacementFormat } from "./replacementFormat";

/** Recover the format promise from this run's persisted Replace request, including after reload. */
export function replacementResultMime(
  gen: GenerationDraft | undefined
): string | undefined {
  const request = gen?.request;
  if (
    !request?.manifest.inputs.some((input) => input.inputKey === "replace:0")
  ) {
    return undefined;
  }
  const format = request.manifest.settings.find(
    (setting) => setting.key === "outputFormat"
  )?.value;
  // Old Replace runs made no format promise and remain readable.
  if (typeof format !== "string") {
    return undefined;
  }
  return `image/${replacementFormat(`image/${format}`)}`;
}
