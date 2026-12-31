import type { MediaKind, MediaRef } from "@/assets/types";
import {
  type DecodedMedia,
  validateDecodedMedia,
} from "@/media/validateDecodedMedia";

type BuildMediaRefArgs = {
  assetId: string;
  blob: Blob;
  kind: MediaKind;
  decoded: DecodedMedia;
  name: string;
};

export function buildMediaRef({
  assetId,
  blob,
  kind,
  decoded,
  name,
}: BuildMediaRefArgs): MediaRef | undefined {
  if (!validateDecodedMedia(kind, decoded).ok) {
    return undefined;
  }
  const base = { assetId, mime: blob.type, size: blob.size, name };
  if (kind === "image") {
    const { width, height } = decoded;
    return width === undefined || height === undefined
      ? undefined
      : { ...base, kind, width, height };
  }
  if (kind === "model") {
    return { ...base, kind };
  }
  if (kind === "audio") {
    const { durationMs } = decoded;
    return durationMs === undefined ? undefined : { ...base, kind, durationMs };
  }
  const { width, height, durationMs } = decoded;
  return width === undefined || height === undefined || durationMs === undefined
    ? undefined
    : { ...base, kind, width, height, durationMs };
}
