import type {
  ProviderVideoStatusResult,
  RemoteVideoPort,
} from "@/core/llm/video/types";

/**
 * One upstream status read, bounded. A provider call that never answers would
 * hold the browser's status request open, and each of its retries would pile
 * another hung call behind it. When the bound runs out the call is aborted and
 * the answer is `retryable`: a slow provider is not a failed job.
 */
export async function readUpstreamStatus(
  port: RemoteVideoPort,
  upstreamJobId: string,
  timeoutMs: number,
  model?: string
): Promise<ProviderVideoStatusResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<ProviderVideoStatusResult>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({
        ok: false,
        code: "retryable",
        error: `The provider's status check did not answer within ${timeoutMs} ms`,
      });
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      model === undefined
        ? port.status(upstreamJobId, controller.signal)
        : port.status(upstreamJobId, controller.signal, model),
      timedOut,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
