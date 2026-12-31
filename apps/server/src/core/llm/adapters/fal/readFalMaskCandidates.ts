import type { OutputContract } from "@splayflo/models";
import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";
import type { MaskCandidateSet } from "@/core/llm/video/types";
import { isRecord } from "@/types/typeguards";
import { FAL_MASK_MAX_BYTES } from "./constants";
import { readFalMedia } from "./readFalMedia";
import { readFalResult } from "./readFalResult";
import type { FalClientDeps } from "./types";

/** Reads an existing request and every mask; never submits or selects by score. */
export async function readFalMaskCandidates(
  deps: FalClientDeps,
  upstreamJobId: string,
  output: OutputContract,
  signal: AbortSignal,
  policy?: "segment-image"
): Promise<MaskCandidateSet> {
  if (output.decoder.id !== "mask-candidates" || !output.decoder.field) {
    return {
      ok: false,
      code: "failed",
      error: "No reviewed mask collection decoder",
    };
  }
  const result = await readFalResult(deps, upstreamJobId, signal, policy);
  if (!result.ok) {
    return result;
  }
  const masks = result.output[output.decoder.field];
  if (
    !Array.isArray(masks) ||
    masks.length > (policy === "segment-image" ? 1 : 32)
  ) {
    return {
      ok: false,
      code: "failed",
      error: "Invalid mask candidate collection",
    };
  }
  const scores = result.output.scores;
  const boxes = result.output.boxes;
  const items: Extract<MaskCandidateSet, { ok: true }>["items"][number][] = [];
  for (const [index, mask] of masks.entries()) {
    if (!isRecord(mask) || typeof mask.url !== "string") {
      return {
        ok: false,
        code: "failed",
        error: "Mask candidate has no image URL",
      };
    }
    const media = await readFalMedia(
      deps.fetchFn,
      mask.url,
      signal,
      policy === "segment-image" ? MAX_STORED_MEDIA_BYTES : FAL_MASK_MAX_BYTES
    );
    if (!media.ok) {
      return {
        ok: false,
        code: media.invalid ? "failed" : "retryable",
        error: media.error,
      };
    }
    const score: unknown = Array.isArray(scores) ? scores[index] : undefined;
    const box: unknown = Array.isArray(boxes) ? boxes[index] : undefined;
    const validBox = Array.isArray(box)
      ? box.filter(
          (n: unknown): n is number =>
            typeof n === "number" && Number.isFinite(n)
        )
      : [];
    items.push({
      index,
      bytes: media.bytes,
      mediaType: media.mediaType,
      ...(typeof score === "number" && Number.isFinite(score) ? { score } : {}),
      ...(Array.isArray(box) && box.length === 4 && validBox.length === 4
        ? { box: validBox }
        : {}),
    });
  }
  return { ok: true, items };
}
