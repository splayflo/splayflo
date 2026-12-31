import { readOpenRouterUsageCost } from "@/core/llm/cost/readOpenRouterUsageCost";
import { withCost } from "@/core/llm/cost/withCost";
import type { CatalogFetch } from "@/core/llm/types";
import type {
  ProviderDispatchFailure,
  ProviderVideoStatusResult,
  ProviderVideoStreamResult,
  RemoteVideoPort,
} from "@/core/llm/video/types";
import { isRecord } from "@/types/typeguards";
import { videoGenerationContentUrl } from "../media/videoGenerationContentUrl";
import { mapUpstreamVideoStatus } from "./mapUpstreamVideoStatus";

export type RemoteVideoPortDeps = {
  fetchFn: CatalogFetch;
  apiKey: () => string;
  baseUrl?: string;
};

const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";

/** Only these prove the request itself was refused; everything else is unknown. */
const REJECTED_SUBMIT_STATUSES: readonly number[] = [
  400, 401, 403, 404, 413, 415, 422,
];

function retryAfterMs(response: Response): number | undefined {
  const header = response.headers.get("retry-after");
  if (header === null) {
    return undefined;
  }
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
}

async function errorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (
      isRecord(body) &&
      isRecord(body.error) &&
      typeof body.error.message === "string"
    ) {
      return body.error.message;
    }
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // Fall through to the status-derived message.
  }
  return fallback;
}

export function createRemoteVideoPort(
  deps: RemoteVideoPortDeps
): RemoteVideoPort {
  const base = deps.baseUrl ?? DEFAULT_BASE_URL;
  const headers = () => ({
    Authorization: `Bearer ${deps.apiKey()}`,
    "Content-Type": "application/json",
  });

  return {
    kind: "remote",

    async submit(input, signal) {
      if (input.kind === "contract") {
        return {
          ok: false,
          certainty: "rejected",
          error: "Contract video codec is unavailable",
        };
      }
      let response: Response;
      try {
        response = await deps.fetchFn(`${base}/videos`, {
          method: "POST",
          headers: headers(),
          signal,
          body: JSON.stringify({
            model: input.model,
            prompt: input.prompt,
            ...(input.image === undefined ? {} : { image: input.image }),
            ...(input.settings ?? {}),
          }),
        });
      } catch (cause) {
        // A thrown fetch never proves the request did not arrive.
        return {
          ok: false,
          certainty: "unknown",
          error:
            cause instanceof Error ? cause.message : "Video submission failed",
        } satisfies ProviderDispatchFailure;
      }

      if (!response.ok) {
        const message = await errorMessage(
          response,
          `Video submission failed (${response.status})`
        );
        return {
          ok: false,
          certainty: REJECTED_SUBMIT_STATUSES.includes(response.status)
            ? "rejected"
            : "unknown",
          status: response.status,
          error: message,
        } satisfies ProviderDispatchFailure;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return {
          ok: false,
          certainty: "unknown",
          error:
            "The provider accepted the job but returned an unreadable body",
        };
      }
      if (!(isRecord(payload) && typeof payload.id === "string")) {
        // Accepted with an id we cannot read: a job may exist and be billing.
        return {
          ok: false,
          certainty: "unknown",
          error: "The provider returned no usable job id",
        };
      }
      // The generation id is both the job to poll and the host's id for it.
      return { ok: true, upstreamJobId: payload.id, hostRequestId: payload.id };
    },

    async status(upstreamJobId, signal) {
      let response: Response;
      try {
        response = await deps.fetchFn(
          `${base}/videos/${encodeURIComponent(upstreamJobId)}`,
          {
            headers: headers(),
            signal,
          }
        );
      } catch (cause) {
        // Includes abort: the job is untouched, so the poll is retryable.
        return {
          ok: false,
          code: "retryable",
          error:
            cause instanceof Error ? cause.message : "Unable to poll the job",
        } satisfies ProviderVideoStatusResult;
      }

      if (response.status === 404) {
        return {
          ok: false,
          code: "missing",
          error: "The provider has no such job",
        };
      }
      if (!response.ok) {
        const ms = retryAfterMs(response);
        return {
          ok: false,
          code: "retryable",
          error: await errorMessage(
            response,
            `Poll failed (${response.status})`
          ),
          ...(ms === undefined ? {} : { retryAfterMs: ms }),
        };
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return {
          ok: false,
          code: "retryable",
          error: "Unreadable status body",
        };
      }
      const raw =
        isRecord(payload) && typeof payload.status === "string"
          ? payload.status
          : "";
      const mapped = mapUpstreamVideoStatus(raw);
      if (mapped === null) {
        return {
          ok: false,
          code: "retryable",
          error: `Unrecognized provider status: ${raw || "(none)"}`,
        };
      }
      const error =
        isRecord(payload) && typeof payload.error === "string"
          ? payload.error
          : undefined;
      return {
        ok: true,
        status: mapped,
        ...(error === undefined ? {} : { error }),
        // OpenRouter reports `usage.cost` on the poll that says the job is done.
        ...withCost(readOpenRouterUsageCost(payload)),
      };
    },

    async result(upstreamJobId, signal) {
      let response: Response;
      try {
        response = await deps.fetchFn(
          videoGenerationContentUrl(upstreamJobId),
          {
            headers: { Authorization: `Bearer ${deps.apiKey()}` },
            signal,
          }
        );
      } catch (cause) {
        return {
          ok: false,
          code: "retryable",
          error:
            cause instanceof Error
              ? cause.message
              : "Unable to fetch the result",
        } satisfies ProviderVideoStreamResult;
      }

      if (response.status === 404 || response.status === 410) {
        // Verified loss: only this may set artifactStatus = missing.
        return {
          ok: false,
          code: "missing",
          error: "The provider no longer holds the artifact",
        };
      }
      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          code: "blocked",
          error: "The provider refused the credentials",
        };
      }
      if (!(response.ok && response.body)) {
        const ms = retryAfterMs(response);
        return {
          ok: false,
          code: "retryable",
          error: await errorMessage(
            response,
            `Result failed (${response.status})`
          ),
          ...(ms === undefined ? {} : { retryAfterMs: ms }),
        };
      }

      const declared = Number(response.headers.get("content-length"));
      return {
        ok: true,
        stream: response.body,
        // A missing or non-video type is stored verbatim, never guessed to be MP4.
        mediaType:
          response.headers.get("content-type") ?? "application/octet-stream",
        ...(Number.isFinite(declared) && declared > 0
          ? { contentLength: declared }
          : {}),
      };
    },
  };
}
