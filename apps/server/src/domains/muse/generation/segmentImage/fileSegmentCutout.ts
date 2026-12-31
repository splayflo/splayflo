import { isDeepStrictEqual } from "node:util";
import { isSegmentCutoutMedia, type SegmentCutoutMedia } from "@splayflo/sync";
import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";
import { withGenerationInputPins } from "@/domains/muse/generation/readGenerationInputs";
import { readGenerationMediaBytes } from "@/domains/muse/generation/readGenerationMediaBytes";
import { isMediaHash } from "@/domains/muse/media/isMediaHash";
import type { GenerationMediaStore } from "@/domains/muse/media/types";
import { isRecord } from "@/types/typeguards/isRecord";
import { sniffImageMime } from "@/utils/sniffImageMime";
import { createSegmentCutout } from "./createSegmentCutout";
import { SEGMENT_MAX_PIXELS } from "./segmentRaster";

type Result =
  | { ok: true; media: SegmentCutoutMedia }
  | { ok: false; invalid?: true };

export async function fileSegmentCutout({
  media,
  personId,
  recipe,
  maskHash,
  expected,
}: {
  media: GenerationMediaStore;
  personId: string;
  recipe: unknown;
  maskHash: string;
  expected?: SegmentCutoutMedia;
}): Promise<Result> {
  const sourceHash =
    isRecord(recipe) && isRecord(recipe.assets)
      ? recipe.assets["0"]
      : undefined;
  if (typeof sourceHash !== "string" || !isMediaHash(sourceHash)) {
    return { ok: false };
  }
  try {
    const owned = await withGenerationInputPins(
      media,
      personId,
      [
        { hash: sourceHash, role: "input" },
        { hash: maskHash, role: "output" },
      ],
      (files) => ({ source: files.get(sourceHash), mask: files.get(maskHash) })
    );
    if (!(owned.ok && owned.value.source && owned.value.mask)) {
      return { ok: false };
    }
    const source = await readGenerationMediaBytes(
      Bun.file(owned.value.source.path)
    );
    if (
      !source.ok ||
      new Bun.CryptoHasher("sha256").update(source.bytes).digest("hex") !==
        sourceHash
    ) {
      return { ok: false };
    }
    const mask = await readGenerationMediaBytes(
      Bun.file(owned.value.mask.path)
    );
    if (
      !mask.ok ||
      new Bun.CryptoHasher("sha256").update(mask.bytes).digest("hex") !==
        maskHash
    ) {
      return { ok: false };
    }
    let cutout: Awaited<ReturnType<typeof createSegmentCutout>>;
    try {
      cutout = await createSegmentCutout(source.bytes, mask.bytes);
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ERR_IMAGE_ENCODE_FAILED"
      ) {
        return { ok: false };
      }
      return { ok: false, invalid: true };
    }
    const { bytes, width, height } = cutout;
    const assetId = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
    const descriptor: SegmentCutoutMedia = {
      kind: "image",
      mime: "image/webp",
      name: "SAM 3 Cutout.webp",
      size: bytes.byteLength,
      assetId,
      width,
      height,
    };
    if (
      !isSegmentCutoutMedia(descriptor) ||
      descriptor.size > MAX_STORED_MEDIA_BYTES ||
      sniffImageMime(bytes) !== "image/webp" ||
      (expected && !isDeepStrictEqual(descriptor, expected))
    ) {
      return { ok: false };
    }
    const decoded = await new Bun.Image(bytes, {
      maxPixels: SEGMENT_MAX_PIXELS,
      autoOrient: false,
    }).metadata();
    if (decoded.width !== width || decoded.height !== height) {
      return { ok: false };
    }
    const filed = await media.put(
      personId,
      assetId,
      new Blob([bytes]).stream()
    );
    return filed.ok ? { ok: true, media: descriptor } : { ok: false };
  } catch {
    return { ok: false };
  }
}
