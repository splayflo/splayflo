import { MAX_IMPORTED_TEXT_BYTES } from "@/textFiles/constants";
import { isTextFile } from "@/textFiles/isTextFile";
import { MAX_IMPORTED_MEDIA_BYTES, SUPPORTED_MEDIA_MIMES } from "./constants";
import { getImportedMediaMime } from "./getImportedMediaMime";
import { isModelFile } from "./isModelFile";
import type { ScreenedMedia } from "./types";

/**
 * Splits dropped, picked or pasted files into what we will import and what we
 * will explain away.
 *
 * Both checks read properties off the File object: nothing is read, nothing is
 * async, and an archive never reaches node creation. A renamed archive does get
 * through — the browser reports the mime from the extension alone — and fails
 * later at decode, in its own node's error state. That is the right place for
 * it; these are the user's own files, not hostile input.
 *
 * Text files pass only when the caller can place them (`acceptText`), and
 * against their own, much lower ceiling. Model files (GLB, FBX) pass the same
 * way (`acceptModel`), by type or extension, since a browser often reports
 * none for them; their bytes are read when they are stored.
 */
export function screenMediaFiles(
  files: readonly File[],
  {
    acceptText = false,
    acceptModel = false,
  }: { acceptText?: boolean; acceptModel?: boolean } = {}
): ScreenedMedia {
  const accepted: File[] = [];
  const kinds: ScreenedMedia["kinds"] = [];
  const rejected: ScreenedMedia["rejected"] = [];

  for (const file of files) {
    if (acceptText && isTextFile(file)) {
      if (file.size > MAX_IMPORTED_TEXT_BYTES) {
        rejected.push({ name: file.name, reason: "text-too-large" });
      } else {
        accepted.push(file);
        kinds.push("text");
      }
      continue;
    }
    if (acceptModel && isModelFile(file)) {
      if (file.size > MAX_IMPORTED_MEDIA_BYTES) {
        rejected.push({ name: file.name, reason: "too-large" });
      } else {
        accepted.push(file);
        kinds.push("model");
      }
      continue;
    }
    const mime = getImportedMediaMime(file);
    if (mime === "" || !SUPPORTED_MEDIA_MIMES.includes(mime)) {
      rejected.push({ name: file.name, reason: "unsupported-type" });
      continue;
    }
    if (file.size > MAX_IMPORTED_MEDIA_BYTES) {
      rejected.push({ name: file.name, reason: "too-large" });
      continue;
    }
    accepted.push(file);
    kinds.push("media");
  }

  return { accepted, kinds, rejected };
}
