import type { MediaKind } from "@/assets/types";

export type DecodedMedia = {
  width?: number;
  height?: number;
  durationMs?: number;
};

export type ValidationResult = { ok: true } | { ok: false; error: string };

function isPositiveFinite(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function validateDecodedMedia(
  kind: MediaKind,
  decoded: DecodedMedia
): ValidationResult {
  const needsDimensions = kind === "image" || kind === "video";
  const needsDuration = kind === "audio" || kind === "video";

  if (
    needsDimensions &&
    !(isPositiveFinite(decoded.width) && isPositiveFinite(decoded.height))
  ) {
    return { ok: false, error: "Decoded media has invalid dimensions" };
  }
  if (needsDuration && !isPositiveFinite(decoded.durationMs)) {
    return { ok: false, error: "Decoded media has invalid duration" };
  }
  return { ok: true };
}
