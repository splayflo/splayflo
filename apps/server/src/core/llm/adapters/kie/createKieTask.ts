import type { RemoteImageSubmitResult } from "@/core/llm/imageJobs/types";
import type { CatalogFetch } from "@/core/llm/types";
import { KIE_CREATE_TIMEOUT_MS, KIE_CREATE_URL } from "./constants";
import { readKieEnvelope } from "./readKieEnvelope";
import {
  isSunoAudioEndpoint,
  type SunoAudioEndpoint,
} from "./sunoAudioOrigins";

const REFUSAL_MESSAGES = {
  401: "Kie.ai rejected authentication. Check the server's KIE_API_KEY",
  402: "The Kie.ai account has insufficient credits",
  422: "Kie.ai rejected the image request parameters",
  429: "Kie.ai declined the image request because of its rate limit",
};

// Exact createTask response enums in the reviewed Music and Sounds schemas.
const SUNO_REFUSALS: Readonly<Record<SunoAudioEndpoint, readonly number[]>> = {
  "ai-music-api/generate": [404, 409, 451, 455],
  "ai-music-api/sounds": [404, 433, 455],
};

function documentedRefusal(
  code: unknown
): code is keyof typeof REFUSAL_MESSAGES {
  return code === 401 || code === 402 || code === 422 || code === 429;
}

export async function createKieTask(
  fetchFn: CatalogFetch,
  apiKey: string,
  body: string,
  signal: AbortSignal,
  operation: "image" | "video" | SunoAudioEndpoint = "image"
): Promise<RemoteImageSubmitResult> {
  const suno = isSunoAudioEndpoint(operation);
  const subject = suno
    ? operation === "ai-music-api/generate"
      ? "Suno Music"
      : "Suno Sounds"
    : operation;
  if (signal.aborted) {
    return {
      ok: false,
      certainty: "rejected",
      error: `Kie.ai ${subject} submission was canceled before sending`,
    };
  }

  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(KIE_CREATE_TIMEOUT_MS),
  ]);
  try {
    const response = await fetchFn(KIE_CREATE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body,
      redirect: "error",
      signal: deadline,
    });
    if (
      response.redirected ||
      (response.status >= 300 && response.status < 400)
    ) {
      response.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        certainty: "unknown",
        error: "Kie.ai redirected the task submission",
      };
    }

    const { code, data, success, unrecognizedTaskData } = await readKieEnvelope(
      response,
      deadline
    );
    const taskId = data?.taskId;
    if (
      response.ok &&
      code === 200 &&
      success !== false &&
      (!suno ||
        (!unrecognizedTaskData &&
          (success === undefined || success === true) &&
          (data?.model === undefined || data.model === operation))) &&
      typeof taskId === "string" &&
      taskId.trim() !== ""
    ) {
      return { ok: true, upstreamJobId: taskId, hostRequestId: taskId };
    }

    // A refusal alongside an id could still represent an accepted task.
    const carriesId = taskId !== undefined && taskId !== null && taskId !== "";
    const conflictingRefusal = suno
      ? unrecognizedTaskData ||
        (data !== undefined && Object.keys(data).length > 0) ||
        (success !== undefined && success !== false)
      : carriesId || success === true;
    const confirmedByEnvelope = suno
      ? typeof code === "number" &&
        (documentedRefusal(code) || SUNO_REFUSALS[operation].includes(code)) &&
        (response.status === 200 || code === response.status)
      : documentedRefusal(code) && (response.ok || code === response.status);
    const httpRefusal =
      code === undefined &&
      (response.status === 401 ||
        response.status === 402 ||
        response.status === 429);
    if (!conflictingRefusal && (confirmedByEnvelope || httpRefusal)) {
      const refusal = typeof code === "number" ? code : response.status;
      return {
        ok: false,
        certainty: "rejected",
        status: refusal,
        error: documentedRefusal(refusal)
          ? REFUSAL_MESSAGES[refusal].replace(
              "image request",
              `${subject} request`
            )
          : `Kie.ai refused the ${subject} request`,
      };
    }
    return {
      ok: false,
      certainty: "unknown",
      status: response.status,
      error: `Kie.ai did not confirm whether it accepted the ${subject} request`,
    };
  } catch {
    return {
      ok: false,
      certainty: "unknown",
      error: `Kie.ai ${subject} submission was interrupted before confirmation`,
    };
  }
}
