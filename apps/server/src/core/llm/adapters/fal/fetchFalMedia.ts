import type { CatalogFetch } from "@/core/llm/types";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import {
  FAL_MEDIA_MAX_REDIRECTS,
  FAL_MEDIA_ORIGINS,
  FAL_MEDIA_TOO_LARGE,
} from "./constants";

const INVALID_DESTINATION = {
  ok: false,
  code: "failed",
  error: "fal returned an unsupported media destination",
} satisfies { ok: false; code: "failed"; error: string };

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/** Validate the first destination and each redirect before issuing a plain GET. */
export async function fetchFalMedia(
  fetchFn: CatalogFetch,
  url: string,
  signal: AbortSignal,
  maxBytes = MAX_GENERATED_MEDIA_BYTES
): Promise<
  | { ok: true; response: Response }
  | { ok: false; code: "failed" | "retryable"; error: string }
> {
  let target = URL.parse(url);
  for (let hop = 0; hop <= FAL_MEDIA_MAX_REDIRECTS; hop++) {
    if (
      !target ||
      target.protocol !== "https:" ||
      !FAL_MEDIA_ORIGINS.has(target.origin) ||
      target.username ||
      target.password
    ) {
      return INVALID_DESTINATION;
    }
    let response: Response;
    try {
      signal.throwIfAborted();
      response = await fetchFn(target.href, {
        method: "GET",
        credentials: "omit",
        redirect: "manual",
        signal,
      });
    } catch {
      return {
        ok: false,
        code: "retryable",
        error: "fal media download failed",
      };
    }
    if (signal.aborted || response.redirected || !response.ok) {
      response.body?.cancel().catch(() => undefined);
    }
    if (signal.aborted) {
      return {
        ok: false,
        code: "retryable",
        error: "fal media download canceled",
      };
    }
    if (response.redirected) {
      return INVALID_DESTINATION;
    }
    if (REDIRECTS.has(response.status)) {
      const location = response.headers.get("location")?.trim();
      if (!location) {
        return INVALID_DESTINATION;
      }
      target = URL.parse(location, target.href);
      continue;
    }
    if (
      response.ok &&
      Number(response.headers.get("content-length")) > maxBytes
    ) {
      response.body?.cancel().catch(() => undefined);
      return { ok: false, code: "failed", error: FAL_MEDIA_TOO_LARGE };
    }
    // Callers distinguish expired files from transient HTTP errors by status.
    return { ok: true, response };
  }
  return INVALID_DESTINATION;
}
