import { isRecord } from "@/types/typeguards";

function urlOf(value: unknown): string | undefined {
  return isRecord(value) && typeof value.url === "string"
    ? value.url
    : undefined;
}

export function pickFalMediaUrl(
  output: Record<string, unknown>,
  modality: "image" | "video"
): string | undefined {
  if (modality === "video") {
    return urlOf(output.video);
  }
  if (Array.isArray(output.images)) {
    return urlOf(output.images[0]);
  }
  return urlOf(output.image);
}
