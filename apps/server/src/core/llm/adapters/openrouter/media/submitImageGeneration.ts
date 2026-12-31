import { readOpenRouterUsageCost } from "@/core/llm/cost/readOpenRouterUsageCost";
import { withCost } from "@/core/llm/cost/withCost";
import type { HostCost } from "@/core/llm/types";
import { isArray, isRecord } from "@/types/typeguards";
import { requireEnv } from "@/utils/requireEnv";
import type { FetchFn } from "./submitVideoGeneration";
import { webpDataUrlToPng } from "./webpDataUrlToPng";

const IMAGE_GENERATION_URL = "https://openrouter.ai/api/v1/images";
/**
 * `certainty` says whether a call may have happened: `rejected` when the
 * request never left this process or OpenRouter refused it with a 4xx;
 * `unknown` for a 5xx, a network error or a malformed 200.
 */
export type ImageSubmitResult =
  | { ok: true; b64_json: string; media_type?: string; cost?: HostCost }
  | {
      ok: false;
      certainty: "rejected" | "unknown";
      status?: number;
      error: string;
      /** A 200 that carried no usable image keeps the cost it reported. */
      cost?: HostCost;
    };

export type ImageGenerationOptions = {
  aspectRatio?: string;
  resolution?: string;
  quality?: string;
  outputFormat?: string;
  seed?: number;
};

function errorMessage(payload: unknown, status: number): string {
  if (isRecord(payload) && typeof payload.error === "string") {
    return payload.error;
  }
  if (
    isRecord(payload) &&
    isRecord(payload.error) &&
    typeof payload.error.message === "string"
  ) {
    return payload.error.message;
  }
  return `OpenRouter image submission failed (${status})`;
}

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "OpenRouter image submission failed";
}

export async function submitImageGeneration(
  model: string,
  prompt: string,
  images: readonly string[] | undefined,
  options?: ImageGenerationOptions,
  fetchFn: FetchFn = fetch,
  signal?: AbortSignal,
  accepted?: Extract<
    import("@/core/llm/contracts/types").EncodedOperation,
    { kind: "openrouter-image-json" }
  >
): Promise<ImageSubmitResult> {
  let request: RequestInit;
  try {
    const body: Record<string, unknown> = accepted
      ? structuredClone(accepted.body)
      : { model, prompt, n: 1 };
    if (!accepted && images !== undefined && images.length > 0) {
      const urls = await Promise.all(images.map(webpDataUrlToPng));
      body.input_references = urls.map((url) => ({
        type: "image_url",
        image_url: { url },
      }));
    }
    if (options?.aspectRatio !== undefined) {
      body.aspect_ratio = options.aspectRatio;
    }
    if (options?.resolution !== undefined) {
      body.resolution = options.resolution;
    }
    if (options?.quality !== undefined) {
      body.quality = options.quality;
    }
    if (options?.outputFormat !== undefined) {
      body.output_format = options.outputFormat;
    }
    if (options?.seed !== undefined) {
      body.seed = options.seed;
    }
    request = {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("OPENROUTER_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      ...(signal === undefined ? {} : { signal }),
    };
  } catch (error) {
    // The request was never sent.
    return { ok: false, certainty: "rejected", error: messageOf(error) };
  }

  let response: Response;
  try {
    response = await fetchFn(IMAGE_GENERATION_URL, request);
  } catch (error) {
    return { ok: false, certainty: "unknown", error: messageOf(error) };
  }
  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    return {
      ok: false,
      certainty:
        response.status >= 400 && response.status < 500
          ? "rejected"
          : "unknown",
      status: response.status,
      error: errorMessage(payload, response.status),
    };
  }
  // OpenRouter returns `usage.cost` "when available"; a 200 that carried no
  // usable image may still have billed it.
  const cost = withCost(readOpenRouterUsageCost(payload));
  if (
    !(isRecord(payload) && isArray(payload.data)) ||
    payload.data.length !== 1
  ) {
    return {
      ok: false,
      certainty: "unknown",
      error: "OpenRouter must return exactly one image",
      ...cost,
    };
  }
  const item = payload.data[0];
  if (!isRecord(item) || typeof item.b64_json !== "string") {
    return {
      ok: false,
      certainty: "unknown",
      error: "OpenRouter returned malformed image data",
      ...cost,
    };
  }
  return {
    ok: true,
    b64_json: item.b64_json,
    ...(typeof item.media_type === "string"
      ? { media_type: item.media_type }
      : {}),
    ...cost,
  };
}
