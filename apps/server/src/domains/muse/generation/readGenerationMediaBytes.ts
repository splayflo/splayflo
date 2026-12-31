import type { Blob } from "node:buffer";
import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";

export const INVALID_GENERATION_MEDIA = {
  ok: false,
  code: "result_invalid",
  retryable: false,
} satisfies { ok: false; code: "result_invalid"; retryable: false };

export const UNREADABLE_GENERATION_MEDIA = {
  ok: false,
  code: "result_unreadable",
  retryable: true,
} satisfies { ok: false; code: "result_unreadable"; retryable: true };

export type GenerationMediaMeasurementFailure =
  | typeof INVALID_GENERATION_MEDIA
  | typeof UNREADABLE_GENERATION_MEDIA;

/** Read one bounded snapshot for both hashing and metadata measurement. */
export async function readGenerationMediaBytes(
  file: Blob
): Promise<
  | { ok: true; bytes: Uint8Array<ArrayBuffer> }
  | GenerationMediaMeasurementFailure
> {
  try {
    if (file.size > MAX_STORED_MEDIA_BYTES) {
      return INVALID_GENERATION_MEDIA;
    }
    // A BunFile's size can be unknown before reading. Bound the read itself.
    const bytes = await file.slice(0, MAX_STORED_MEDIA_BYTES + 1).bytes();
    if (bytes.length > MAX_STORED_MEDIA_BYTES) {
      return INVALID_GENERATION_MEDIA;
    }
    // Bun can return an empty slice for a missing file without a read error.
    if (
      bytes.length === 0 &&
      "exists" in file &&
      typeof file.exists === "function" &&
      (await file.exists()) === false
    ) {
      return UNREADABLE_GENERATION_MEDIA;
    }
    return { ok: true, bytes };
  } catch {
    return UNREADABLE_GENERATION_MEDIA;
  }
}
