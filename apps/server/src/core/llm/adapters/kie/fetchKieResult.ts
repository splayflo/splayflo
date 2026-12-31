import type { CatalogFetch } from "@/core/llm/types";
import type { ProviderVideoStreamResult } from "@/core/llm/video/types";
import { approvedKieResultUrl } from "./allowedKieUrl";
import { KIE_RESULT_MAX_REDIRECTS, KIE_RESULT_ORIGIN } from "./constants";

function isRedirect(status: number): boolean {
  return (
    status === 301 ||
    status === 302 ||
    status === 303 ||
    status === 307 ||
    status === 308
  );
}

/** Fetch without credentials and recheck the exact origin at every redirect. */
export async function fetchKieResult(
  fetchFn: CatalogFetch,
  initialUrl: URL,
  signal: AbortSignal,
  modality: "image" | "video" | "audio",
  allowedOrigins: readonly string[] = [KIE_RESULT_ORIGIN]
): Promise<
  | { ok: true; response: Response }
  | Exclude<ProviderVideoStreamResult, { ok: true }>
> {
  let url = approvedKieResultUrl(initialUrl.href, allowedOrigins);
  if (!url) {
    return {
      ok: false,
      code: "failed",
      error: `Kie.ai returned an unverified ${modality} origin`,
    };
  }
  for (let redirects = 0; ; redirects += 1) {
    signal.throwIfAborted();
    // The media CDN gets a plain GET, even if a trusted origin redirects.
    const response = await fetchFn(url, {
      method: "GET",
      redirect: "manual",
      signal,
    });
    if (response.redirected) {
      response.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        code: "failed",
        error: `Kie.ai returned an unverified ${modality} redirect`,
      };
    }
    if (isRedirect(response.status)) {
      response.body?.cancel().catch(() => undefined);
      const next = approvedKieResultUrl(
        response.headers.get("Location"),
        allowedOrigins,
        url
      );
      if (next === undefined || redirects >= KIE_RESULT_MAX_REDIRECTS) {
        return {
          ok: false,
          code: "failed",
          error: `Kie.ai returned an unverified ${modality} redirect`,
        };
      }
      url = next;
      continue;
    }
    if (!response.ok) {
      response.body?.cancel().catch(() => undefined);
      if (response.status === 404 || response.status === 410) {
        return {
          ok: false,
          code: "missing",
          error: "The Kie.ai result is no longer available",
        };
      }
      if (modality === "audio" && response.status === 403) {
        return {
          ok: false,
          code: "retryable",
          error: "The Kie.ai final audio link may have expired",
        };
      }
      if (
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500
      ) {
        return {
          ok: false,
          code: "retryable",
          error: `The Kie.ai ${modality} download is temporarily unavailable`,
        };
      }
      return {
        ok: false,
        code: "failed",
        error: `The Kie.ai ${modality} download was refused`,
      };
    }

    return { ok: true, response };
  }
}
