import { MAX_IMAGE_REQUEST_BYTES } from "@splayflo/models/contracts/imageInputLimits";
import {
  MESHY_T25_MAX_BYTES,
  MESHY_T25_MAX_PIXELS,
  MESHY_T25_MODEL,
  MESHY_T25_OPERATION,
} from "@splayflo/models/contracts/models/fal/meshyT25";
import {
  type GenerationDiagnostic,
  model3dDiagnosticMessage,
  type SubmissionManifest,
} from "@splayflo/wire";
import { checkSegmentSource } from "@/domains/muse/generation/segmentImage/checkSegmentSource";
import { checkInputImage } from "@/domains/muse/utils/checkInputImage";
import { checkInputVideo } from "@/domains/muse/utils/checkInputVideo";
import { readImageAlpha } from "./readImageAlpha";
import type { CheckedImage, CheckedVideo } from "./types";
export async function inspectSubmissionFiles(
  manifest: Pick<SubmissionManifest, "inputs"> &
    Partial<Pick<SubmissionManifest, "modelRef" | "operationId">>,
  uploads: readonly Blob[],
  { segmentImage = false }: { segmentImage?: boolean } = {}
): Promise<
  | {
      ok: true;
      files: ReadonlyMap<number, CheckedImage>;
      videos: ReadonlyMap<number, CheckedVideo>;
    }
  | {
      ok: false;
      reason:
        | "invalid_request"
        | "payload_too_large"
        | "unsupported_media_type";
      error: string;
      diagnostic?: GenerationDiagnostic;
    }
> {
  const meshy =
    manifest.modelRef === MESHY_T25_MODEL &&
    manifest.operationId === MESHY_T25_OPERATION;
  if (meshy) {
    const media = manifest.inputs.filter((input) => input.kind !== "text");
    if (
      media.length !== 1 ||
      media[0]?.kind !== "image" ||
      media[0].role !== "sourceImage"
    ) {
      return {
        ok: false,
        reason: "invalid_request",
        error: "Connect exactly one image to Picture.",
      };
    }
    const bytes =
      uploads.reduce((total, upload) => total + upload.size, 0) +
      new TextEncoder().encode(JSON.stringify(manifest)).byteLength;
    if (bytes > MAX_IMAGE_REQUEST_BYTES) {
      return {
        ok: false,
        reason: "payload_too_large",
        error: "Picture exceeds the 36 MiB raw submission limit.",
      };
    }
  }
  const imageIndexes = new Set(
    manifest.inputs.flatMap((input) =>
      input.kind === "image" ? [input.fileIndex] : []
    )
  );
  const videoIndexes = new Set(
    manifest.inputs.flatMap((input) =>
      input.kind === "video" ? [input.fileIndex] : []
    )
  );
  const used = new Set([...imageIndexes, ...videoIndexes]);
  if (
    used.size !== uploads.length ||
    [...used].some((index) => index >= uploads.length)
  ) {
    return {
      ok: false,
      reason: "invalid_request",
      error: "Every file must have an indexed use",
    };
  }
  if ([...videoIndexes].some((index) => imageIndexes.has(index))) {
    return {
      ok: false,
      reason: "invalid_request",
      error: "A file cannot be both an image and a video",
    };
  }
  const files = new Map<number, CheckedImage>();
  const videos = new Map<number, CheckedVideo>();
  for (const [index, upload] of uploads.entries()) {
    if (videoIndexes.has(index)) {
      const checkedVideo = await checkInputVideo(upload);
      if (!checkedVideo.ok) {
        return checkedVideo;
      }
      videos.set(index, checkedVideo.video);
      continue;
    }
    const checked = await checkInputImage(upload);
    if (!checked.ok) {
      return meshy && checked.reason === "unsupported_media_type"
        ? {
            ...checked,
            diagnostic: "model3d_picture_type",
            error: model3dDiagnosticMessage("model3d_picture_type"),
          }
        : checked;
    }
    if (
      meshy &&
      checked.mime !== "image/webp" &&
      upload.size > MESHY_T25_MAX_BYTES
    ) {
      return {
        ok: false,
        reason: "payload_too_large",
        diagnostic: "model3d_picture_bytes",
        error: model3dDiagnosticMessage("model3d_picture_bytes"),
      };
    }
    const bytes = new Uint8Array(await upload.arrayBuffer());
    try {
      const source = segmentImage
        ? await checkSegmentSource(bytes, checked.mime)
        : null;
      if (typeof source === "string") {
        return {
          ok: false,
          reason: "invalid_request",
          error: "Unsupported Segment Image source",
          diagnostic: source,
        };
      }
      const image =
        source?.image ?? new Bun.Image(bytes, { autoOrient: false });
      const metadata = source?.metadata ?? (await image.metadata());
      if (
        meshy &&
        (!Number.isSafeInteger(metadata.width) ||
          metadata.width <= 0 ||
          !Number.isSafeInteger(metadata.height) ||
          metadata.height <= 0 ||
          metadata.width * metadata.height > MESHY_T25_MAX_PIXELS)
      ) {
        return {
          ok: false,
          reason: "invalid_request",
          diagnostic: "model3d_picture_dimensions",
          error: model3dDiagnosticMessage("model3d_picture_dimensions"),
        };
      }
      // Metadata alone can read a truncated header; decoding proves pixels exist.
      await image.png().toBuffer();
      if (!(metadata.width > 0 && metadata.height > 0)) {
        throw new Error("No pixels");
      }
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const sha256 = `sha256:${Buffer.from(digest).toString("hex")}`;
      files.set(index, {
        dataUrl: `data:${checked.mime};base64,${Buffer.from(bytes).toString("base64")}`,
        sha256,
        mime: checked.mime,
        bytes: bytes.byteLength,
        width: metadata.width,
        height: metadata.height,
        alpha: readImageAlpha(bytes, checked.mime),
      });
    } catch (cause) {
      if (
        segmentImage &&
        cause instanceof Error &&
        "code" in cause &&
        cause.code === "ERR_IMAGE_TOO_MANY_PIXELS"
      ) {
        return {
          ok: false,
          reason: "invalid_request",
          error: "Unsupported Segment Image dimensions",
          diagnostic: "segment_image_dimensions",
        };
      }
      return {
        ok: false,
        reason: "invalid_request",
        error: meshy
          ? model3dDiagnosticMessage("model3d_picture_type")
          : "Input image pixels could not be decoded",
        ...(meshy ? { diagnostic: "model3d_picture_type" } : {}),
      };
    }
  }
  return { ok: true, files, videos };
}
