import type { SubmissionManifest } from "@splayflo/wire";
import type { CheckedImage, CheckedVideo } from "./types";

/**
 * What a submission carries, as an operation's request cap counts it: the
 * manifest as JSON plus every uploaded file. Multipart framing is not counted;
 * the browser leaves room for it below the same cap.
 */
export function submissionBytes(
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>,
  videos: ReadonlyMap<number, CheckedVideo>
): number {
  let total = new TextEncoder().encode(JSON.stringify(manifest)).byteLength;
  for (const file of files.values()) {
    total += file.bytes;
  }
  for (const video of videos.values()) {
    total += video.bytes;
  }
  return total;
}
