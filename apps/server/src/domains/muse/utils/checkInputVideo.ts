import type { CheckedVideo } from "@/core/llm/contracts/types";
import { isCompleteMp4 } from "@/utils/isCompleteMp4";
import { readMp4DisplayDimensions } from "@/utils/readMp4DisplayDimensions";
import { readMp4DurationMs } from "@/utils/readMp4DurationMs";
import { MAX_INPUT_VIDEO_BYTES } from "../constants";

export type InputVideoCheck =
  | { ok: true; video: CheckedVideo }
  | {
      ok: false;
      reason:
        | "unsupported_media_type"
        | "payload_too_large"
        | "invalid_request";
      error: string;
    };

/**
 * Whether an uploaded Source video can be used. Its bytes decide: an MP4 has
 * `ftyp` at byte 4. The upload's own type is never read, and nothing decodes.
 */
export async function checkInputVideo(upload: Blob): Promise<InputVideoCheck> {
  if (upload.size > MAX_INPUT_VIDEO_BYTES) {
    return {
      ok: false,
      reason: "payload_too_large",
      error: "Input video is too large",
    };
  }
  const data = new Uint8Array(await upload.arrayBuffer());
  if (String.fromCharCode(...data.subarray(4, 8)) !== "ftyp") {
    return {
      ok: false,
      reason: "unsupported_media_type",
      error: "Input video is not an MP4 file",
    };
  }
  if (!isCompleteMp4(data)) {
    return {
      ok: false,
      reason: "invalid_request",
      error: "Input video is truncated or not a complete MP4 file",
    };
  }
  const digest = await crypto.subtle.digest("SHA-256", data);
  return {
    ok: true,
    video: {
      data,
      sha256: `sha256:${Buffer.from(digest).toString("hex")}`,
      mime: "video/mp4",
      bytes: data.byteLength,
      durationMs: readMp4DurationMs(data),
      ...readMp4DisplayDimensions(data),
    },
  };
}
