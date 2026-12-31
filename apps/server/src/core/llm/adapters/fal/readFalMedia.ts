import type { CatalogFetch } from "@/core/llm/types";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { readBoundedResponse } from "@/utils/readBoundedResponse";
import { FAL_MEDIA_TOO_LARGE } from "./constants";
import { fetchFalMedia } from "./fetchFalMedia";

const TOO_LARGE = {
  ok: false,
  invalid: true,
  error: FAL_MEDIA_TOO_LARGE,
} satisfies { ok: false; invalid: true; error: string };
const INVALID_URI = {
  ok: false,
  invalid: true,
  error: "fal returned an unreadable data URI",
} satisfies { ok: false; invalid: true; error: string };

export async function readFalMedia(
  fetchFn: CatalogFetch,
  url: string,
  signal: AbortSignal,
  maxBytes = MAX_GENERATED_MEDIA_BYTES
): Promise<
  | { ok: true; bytes: Uint8Array; mediaType: string }
  | { ok: false; error: string; invalid?: true }
> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    return TOO_LARGE;
  }
  if (signal.aborted) {
    return { ok: false, error: "fal media download canceled" };
  }
  if (url.startsWith("data:")) {
    const comma = url.indexOf(",");
    const meta = url.slice(5, comma);
    if (comma < 0 || !meta.endsWith(";base64")) {
      return INVALID_URI;
    }
    const length = url.length - comma - 1;
    const padding = url.endsWith("==") ? 2 : url.endsWith("=") ? 1 : 0;
    if (
      length > Math.ceil(maxBytes / 3) * 4 ||
      Math.floor(((length - padding) * 3) / 4) > maxBytes
    ) {
      return TOO_LARGE;
    }
    try {
      const bytes = Uint8Array.fromBase64(url.slice(comma + 1));
      return bytes.byteLength > maxBytes
        ? TOO_LARGE
        : { ok: true, bytes, mediaType: meta.slice(0, meta.indexOf(";")) };
    } catch {
      return INVALID_URI;
    }
  }
  const download = await fetchFalMedia(fetchFn, url, signal, maxBytes);
  if (!download.ok) {
    return download.code === "failed"
      ? { ok: false, invalid: true, error: download.error }
      : { ok: false, error: download.error };
  }
  const { response } = download;
  if (!response.ok) {
    return {
      ok: false,
      error: `fal media download failed (${response.status})`,
    };
  }
  try {
    const bytes = await readBoundedResponse(response, maxBytes, signal);
    return bytes === undefined
      ? TOO_LARGE
      : {
          ok: true,
          bytes,
          mediaType:
            response.headers.get("content-type") ?? "application/octet-stream",
        };
  } catch {
    return { ok: false, error: "fal media download interrupted" };
  }
}
