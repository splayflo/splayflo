import { isRecord } from "@/types/typeguards";
import { requireEnv } from "@/utils/requireEnv";

const VIDEO_GENERATION_URL = "https://openrouter.ai/api/v1/videos";
export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;
export type VideoSubmitResult =
  | { ok: true; jobId: string }
  | { ok: false; status?: number; error: string };

export type VideoGenerationOptions = {
  duration?: number;
  resolution?: string;
  aspectRatio?: string;
  generateAudio?: boolean;
  seed?: number;
};

function upstreamError(payload: unknown, status: number): string {
  if (isRecord(payload)) {
    if (typeof payload.error === "string") {
      return payload.error;
    }
    if (isRecord(payload.error) && typeof payload.error.message === "string") {
      return payload.error.message;
    }
    if (typeof payload.message === "string") {
      return payload.message;
    }
  }
  return `OpenRouter video submission failed (${status})`;
}

export async function submitVideoGeneration(
  model: string,
  prompt: string,
  firstFrame: string | undefined,
  options?: VideoGenerationOptions,
  fetchFn: FetchFn = fetch
): Promise<VideoSubmitResult> {
  try {
    const body: Record<string, unknown> = { model, prompt };
    if (firstFrame !== undefined) {
      body.frame_images = [
        {
          type: "image_url",
          image_url: { url: firstFrame },
          frame_type: "first_frame",
        },
      ];
    }
    if (options?.duration !== undefined) {
      body.duration = options.duration;
    }
    if (options?.resolution !== undefined) {
      body.resolution = options.resolution;
    }
    if (options?.aspectRatio !== undefined) {
      body.aspect_ratio = options.aspectRatio;
    }
    if (options?.generateAudio !== undefined) {
      body.generate_audio = options.generateAudio;
    }
    if (options?.seed !== undefined) {
      body.seed = options.seed;
    }
    const response = await fetchFn(VIDEO_GENERATION_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("OPENROUTER_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: upstreamError(payload, response.status),
      };
    }
    if (
      response.status !== 202 ||
      !isRecord(payload) ||
      typeof payload.id !== "string"
    ) {
      return {
        ok: false,
        status: response.status,
        error: "OpenRouter returned no video id",
      };
    }
    return { ok: true, jobId: payload.id };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "OpenRouter video submission failed",
    };
  }
}
