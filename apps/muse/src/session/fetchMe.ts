import { API_BASE } from "@/components/Flow/apiBase";
import {
  ME_REQUEST_MS,
  OFFLINE_SIGN_OUT_HEADER,
  OFFLINE_SIGN_OUT_VERSION,
} from "./constants";
import { isMeResponse } from "./isMeResponse";
import type { FetchFn, MeResult } from "./types";

type FetchMeArgs = {
  fetchFn: FetchFn;
  signal?: AbortSignal;
};

function unreachable(error: string, offlineAllowed: boolean): MeResult {
  return { kind: "unreachable", error, offlineAllowed };
}

/** Uncached identity, without the tab's person header. Classify denials at the headers. */
export async function fetchMe({
  fetchFn,
  signal,
}: FetchMeArgs): Promise<MeResult> {
  if (signal?.aborted) {
    return { kind: "canceled" };
  }
  const controller = new AbortController();
  let stop: (result: MeResult) => void = () => undefined;
  const stopped = new Promise<MeResult>((resolve) => {
    stop = resolve;
  });
  const cancel = () => {
    stop({ kind: "canceled" });
    controller.abort();
  };
  const timer = setTimeout(() => {
    stop(unreachable("The sign-in check timed out", true));
    controller.abort();
  }, ME_REQUEST_MS);
  signal?.addEventListener("abort", cancel, { once: true });

  const request = async (): Promise<MeResult> => {
    try {
      const response = await fetchFn(`${API_BASE}/api/me`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const { status } = response;
      if (status !== 200) {
        controller.abort();
        if (status === 401) {
          return { kind: "signed-out" };
        }
        if (status === 403) {
          return { kind: "access-denied" };
        }
        return unreachable(
          `Sign-in check failed (HTTP ${status})`,
          status === 502 || status === 503 || status === 504
        );
      }

      const body: unknown = await response.json();
      if (!isMeResponse(body)) {
        return unreachable("The sign-in reply is invalid", false);
      }
      return response.headers.get(OFFLINE_SIGN_OUT_HEADER) ===
        OFFLINE_SIGN_OUT_VERSION
        ? { kind: "signed-in", me: body, fencedSignOut: true }
        : { kind: "signed-in", me: body };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Network error";
      return unreachable(message, !(cause instanceof SyntaxError));
    }
  };

  try {
    return await Promise.race([request(), stopped]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
