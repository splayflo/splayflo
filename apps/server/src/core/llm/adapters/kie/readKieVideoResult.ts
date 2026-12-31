import type { OutputContract } from "@splayflo/models";
import type { ProviderVideoStreamResult } from "@/core/llm/video/types";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { MATERIALIZATION_DEADLINE_MS } from "@/domains/muse/store/constants";
import { readMp4DisplayDimensions } from "@/utils/readMp4DisplayDimensions";
import { sniffMediaMime } from "@/utils/sniffMediaMime";
import { fetchKieResult } from "./fetchKieResult";
import { kieResultUrl } from "./kieResultUrl";
import { readKieBody } from "./readKieBody";
import { readKieTask } from "./readKieTask";
import type { KieClientDeps } from "./types";

export async function readKieVideoResult(
  deps: KieClientDeps,
  taskId: string,
  signal: AbortSignal,
  output?: OutputContract
): Promise<ProviderVideoStreamResult> {
  if (
    output?.datatype !== "video" ||
    output.decoder.id !== "video-url" ||
    output.decoder.version !== 1
  ) {
    return {
      ok: false,
      code: "failed",
      error: "The saved Kie.ai video decoder is missing or invalid",
    };
  }
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(MATERIALIZATION_DEADLINE_MS),
  ]);
  const task = await readKieTask(deps, taskId, deadline, "video");
  if (!task.ok) {
    return task;
  }
  if (task.status === "failed") {
    return { ok: false, code: "failed", error: task.error };
  }
  if (task.status !== "ready") {
    return {
      ok: false,
      code: "retryable",
      error: "The Kie.ai video is still being generated",
    };
  }
  const url = kieResultUrl(task.resultJson);
  if (!url) {
    return {
      ok: false,
      code: "failed",
      error: "Kie.ai did not return one usable video URL",
    };
  }
  try {
    const download = await fetchKieResult(deps.fetchFn, url, deadline, "video");
    if (!download.ok) {
      return download;
    }
    if (download.response.status === 206) {
      download.response.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        code: "retryable",
        error: "Kie.ai returned a partial video download",
      };
    }
    const bytes = await readKieBody(
      download.response,
      MAX_GENERATED_MEDIA_BYTES,
      deadline
    );
    if (!bytes) {
      return {
        ok: false,
        code: "failed",
        error: "The Kie.ai video exceeds the server's media size limit",
      };
    }
    if (
      sniffMediaMime(bytes) !== "video/mp4" ||
      !readMp4DisplayDimensions(bytes)
    ) {
      return {
        ok: false,
        code: "failed",
        error: "Kie.ai did not return a complete MP4 video",
      };
    }
    return {
      ok: true,
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(bytes);
          controller.close();
        },
      }),
      mediaType: "video/mp4",
      contentLength: bytes.byteLength,
    };
  } catch {
    return {
      ok: false,
      code: "retryable",
      error: "The Kie.ai video download was interrupted",
    };
  }
}
