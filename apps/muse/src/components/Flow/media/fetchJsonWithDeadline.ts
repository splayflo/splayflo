import {
  GENERATION_DIAGNOSTIC_HEADER,
  SUNO_AUDIO_CAPABILITY,
  SUNO_AUDIO_HEADER,
} from "@splayflo/wire";

/** A whole reply, or why none arrived. `payload` is undefined for a non-JSON body. */
export type JsonReply =
  | {
      ok: true;
      status: number;
      payload: unknown;
      retryAfter: string | null;
      generationDiagnostic?: string;
      sunoAudio?: true;
    }
  | { ok: false; error: string };

type FetchJsonWithDeadlineArgs = {
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>;
  url: string;
  init?: RequestInit;
  /** The whole reply, body included, must arrive within this. */
  deadlineMs: number;
  signal?: AbortSignal;
  /** Return a protected request's 401 without waiting for its body. */
  unauthorizedAtHeaders?: boolean;
};

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return;
  }
}

/**
 * Fetches a short JSON reply that must arrive whole within `deadlineMs`. A
 * request that runs out, fails on the network, or is stopped answers
 * `{ ok: false }`, never a hang.
 */
export async function fetchJsonWithDeadline({
  fetchFn,
  url,
  init,
  deadlineMs,
  signal,
  unauthorizedAtHeaders = false,
}: FetchJsonWithDeadlineArgs): Promise<JsonReply> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  const giveUp = new Promise<JsonReply>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ ok: false, error: `No reply within ${deadlineMs / 1000} s` });
    }, deadlineMs);
    onAbort = () => {
      controller.abort();
      resolve({ ok: false, error: "Stopped" });
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });

  const request = (async (): Promise<JsonReply> => {
    try {
      const response = await fetchFn(url, {
        ...init,
        signal: controller.signal,
      });
      const { status } = response;
      const retryAfter = response.headers.get("Retry-After");
      if (unauthorizedAtHeaders && status === 401) {
        controller.abort();
        return { ok: true, status, payload: undefined, retryAfter };
      }
      const generationDiagnostic = response.headers.get(
        GENERATION_DIAGNOSTIC_HEADER
      );
      return {
        ok: true,
        status,
        ...(generationDiagnostic ? { generationDiagnostic } : {}),
        ...(response.headers.get(SUNO_AUDIO_HEADER) === SUNO_AUDIO_CAPABILITY
          ? { sunoAudio: true }
          : {}),
        payload: parseJson(await response.text()),
        retryAfter,
      };
    } catch (cause) {
      return {
        ok: false,
        error: cause instanceof Error ? cause.message : "Network error",
      };
    }
  })();

  try {
    return await Promise.race([request, giveUp]);
  } finally {
    clearTimeout(timer);
    if (onAbort !== undefined) {
      signal?.removeEventListener("abort", onAbort);
    }
  }
}
