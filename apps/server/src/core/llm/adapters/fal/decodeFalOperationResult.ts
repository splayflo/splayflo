import type { OutputContract } from "@splayflo/models";
import { isRecord } from "@/types/typeguards";
export function decodeFalOperationResult(
  value: unknown,
  output: OutputContract
): string | undefined {
  if (
    !(
      output.decoder.id === "single-image-url" ||
      output.decoder.id === "mask-candidates"
    ) ||
    output.decoder.version !== 1 ||
    !output.decoder.field ||
    !isRecord(value)
  ) {
    return undefined;
  }
  const field = value[output.decoder.field];
  const image =
    Array.isArray(field) &&
    (field.length === 1 || output.decoder.id === "mask-candidates")
      ? field[0]
      : field;
  if (
    !isRecord(image) ||
    typeof image.url !== "string" ||
    !(image.url.startsWith("https://") || image.url.startsWith("data:image/"))
  ) {
    return undefined;
  }
  return image.url;
}
