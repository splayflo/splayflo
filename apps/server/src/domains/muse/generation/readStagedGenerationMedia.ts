import { isSegmentCutoutMedia } from "@splayflo/sync";
import { type GenerationKind, MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";
import { isMediaHash } from "@/domains/muse/media/isMediaHash";
import { maskCandidatesValidator } from "@/domains/muse/service/maskCandidatesSchema";
import { isRecord } from "@/types/typeguards/isRecord";
import type { GenerationAssetPin, GenerationMediaResult } from "./types";

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** Check the persisted descriptor before it can be used for append or adoption. */
export function readStagedGenerationMedia(
  source: GenerationMediaResult,
  kind: GenerationKind | null,
  outputDecoder: unknown,
  segmentImage = false
) {
  const { descriptor } = source;
  if (
    !descriptor ||
    descriptor.kind !== kind ||
    descriptor.assetId !== source.hash ||
    !isMediaHash(source.hash) ||
    typeof descriptor.name !== "string" ||
    typeof descriptor.mime !== "string" ||
    !isPositiveInteger(descriptor.size)
  ) {
    return null;
  }
  const { mime, width, height, durationMs } = descriptor;
  if (kind === "image" || kind === "video") {
    if (!(isPositiveInteger(width) && isPositiveInteger(height))) {
      return null;
    }
  } else if (width !== undefined || height !== undefined) {
    return null;
  }
  if (kind === "audio" || kind === "video") {
    if (
      typeof durationMs !== "number" ||
      !Number.isFinite(durationMs) ||
      durationMs <= 0
    ) {
      return null;
    }
  } else if (durationMs !== undefined) {
    return null;
  }
  const kindMatchesMime =
    kind === "model"
      ? mime === "model/gltf-binary" || mime === "application/vnd.autodesk.fbx"
      : (kind === "image" || kind === "video" || kind === "audio") &&
        mime.startsWith(`${kind}/`);
  if (!kindMatchesMime) {
    return null;
  }
  const decoder = isRecord(outputDecoder) ? outputDecoder.decoder : undefined;
  const needsCandidates = isRecord(decoder) && decoder.id === "mask-candidates";
  const { candidates, segmentCutout } = source;
  if (
    (needsCandidates || candidates !== undefined) &&
    !maskCandidatesValidator.Check(candidates)
  ) {
    return null;
  }
  if (
    segmentImage
      ? !(
          kind === "image" &&
          mime === "image/png" &&
          isSegmentCutoutMedia(segmentCutout) &&
          segmentCutout.size <= MAX_STORED_MEDIA_BYTES &&
          segmentCutout.width === width &&
          segmentCutout.height === height &&
          candidates?.items.length === 1 &&
          candidates.items[0]?.hash === source.hash &&
          candidates.items[0]?.index === 0 &&
          candidates.items[0]?.width === width &&
          candidates.items[0]?.height === height
        )
      : segmentCutout !== undefined
  ) {
    return null;
  }
  const pins: GenerationAssetPin[] = [{ hash: source.hash, role: "output" }];
  if (segmentCutout) {
    pins.push({ hash: segmentCutout.assetId, role: "auxiliary" });
  }
  for (const { hash } of segmentImage ? [] : (candidates?.items ?? [])) {
    pins.push({ hash, role: "auxiliary" });
  }
  return {
    descriptor: {
      ...descriptor,
      kind,
      name: descriptor.name,
      mime,
      size: descriptor.size,
      ...(width === undefined ? {} : { width }),
      ...(height === undefined ? {} : { height }),
      ...(durationMs === undefined ? {} : { durationMs }),
    },
    pins,
    segmentCutout,
    maskCandidates:
      !segmentImage && candidates
        ? {
            version: candidates.version,
            items: candidates.items.map(({ hash, ...item }) => ({
              ...item,
              assetId: hash,
            })),
          }
        : undefined,
  };
}
