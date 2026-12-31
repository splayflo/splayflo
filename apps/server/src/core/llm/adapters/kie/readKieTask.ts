import type { ProviderVideoStatusResult } from "@/core/llm/video/types";
import { UPSTREAM_STATUS_TIMEOUT_MS } from "@/domains/muse/store/constants";
import { KIE_LOOKUP_URL } from "./constants";
import { readKieEnvelope } from "./readKieEnvelope";
import type { KieClientDeps } from "./types";

type KieTaskResult =
  | Exclude<ProviderVideoStatusResult, { ok: true }>
  | { ok: true; status: "pending" | "running" }
  | { ok: true; status: "failed"; error: string }
  | { ok: true; status: "ready"; resultJson: unknown; response?: unknown };

function retryLookup(response: Response): KieTaskResult {
  const value = response.headers.get("Retry-After")?.trim() ?? "";
  const seconds = /^\d+$/.test(value) ? Number(value) : undefined;
  const date = /^[A-Za-z]/.test(value) ? Date.parse(value) : Number.NaN;
  const retryAfterMs =
    seconds === undefined ? date - Date.now() : seconds * 1000;
  return {
    ok: false,
    code: "retryable",
    error: "Kie.ai did not confirm the task status",
    ...(Number.isFinite(retryAfterMs)
      ? { retryAfterMs: Math.max(0, retryAfterMs) }
      : {}),
  };
}

export async function readKieTask(
  deps: KieClientDeps,
  taskId: string,
  signal: AbortSignal,
  modality: "image" | "video" | "audio" = "image",
  expectedModel?: string
): Promise<KieTaskResult> {
  const apiKey = deps.apiKey();
  if (!apiKey) {
    return {
      ok: false,
      code: "retryable",
      error:
        "Kie.ai is not configured. Set KIE_API_KEY to continue checking the task",
    };
  }

  const url = new URL(KIE_LOOKUP_URL);
  url.searchParams.set("taskId", taskId);
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(UPSTREAM_STATUS_TIMEOUT_MS),
  ]);
  try {
    deadline.throwIfAborted();
    const response = await deps.fetchFn(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
      redirect: "error",
      signal: deadline,
    });
    if (!response.ok || response.redirected) {
      response.body?.cancel().catch(() => undefined);
      return retryLookup(response);
    }
    const { code, data, success } = await readKieEnvelope(response, deadline);
    if (
      code !== 200 ||
      success === false ||
      data === undefined ||
      data.taskId !== taskId ||
      (expectedModel !== undefined &&
        data.model !== undefined &&
        data.model !== expectedModel)
    ) {
      return retryLookup(response);
    }

    switch (data.state) {
      case "waiting":
      case "queuing":
        return { ok: true, status: "pending" };
      case "generating":
        return { ok: true, status: "running" };
      case "success":
        return {
          ok: true,
          status: "ready",
          resultJson: data.resultJson,
          ...(modality === "audio" ? { response: data.response } : {}),
        };
      case "fail":
        return {
          ok: true,
          status: "failed",
          error: `Kie.ai could not generate the ${modality}`,
        };
      default:
        return retryLookup(response);
    }
  } catch {
    return {
      ok: false,
      code: "retryable",
      error: "Kie.ai task lookup was interrupted",
    };
  }
}
