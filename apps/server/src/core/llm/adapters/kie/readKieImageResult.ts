import type { OutputContract } from "@splayflo/models";
import type { CatalogFetch } from "@/core/llm/types";
import type { ProviderVideoStreamResult } from "@/core/llm/video/types";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { MATERIALIZATION_DEADLINE_MS } from "@/domains/muse/store/constants";
import { sniffImageMime } from "@/utils/sniffImageMime";
import { fetchKieResult } from "./fetchKieResult";
import { kieResultUrl } from "./kieResultUrl";
import { readKieBody } from "./readKieBody";
import { readKieTask } from "./readKieTask";
import type { KieClientDeps } from "./types";

const PNG_END = Buffer.from("0000000049454e44ae426082", "hex");
const JPEG_END = Buffer.from("ffd9", "hex");

async function decodeImageMime(bytes: Uint8Array): Promise<string | undefined> {
  const mime = sniffImageMime(bytes);
  if (mime !== "image/png" && mime !== "image/jpeg") {
    return undefined;
  }
  // Some decoders recover all pixels even when the end marker is missing.
  const end = mime === "image/png" ? PNG_END : JPEG_END;
  if (
    !end.every(
      (byte, index) => byte === bytes[bytes.length - end.length + index]
    )
  ) {
    return undefined;
  }
  try {
    const image = new Bun.Image(bytes, { autoOrient: false });
    const { width, height } = await image.metadata();
    if (width <= 0 || height <= 0) {
      return undefined;
    }
    // Force a full pixel decode without retaining a second full-sized image.
    await image.resize(1, 1).png().toBuffer();
    return mime;
  } catch {
    return undefined;
  }
}

async function downloadKieImage(
  fetchFn: CatalogFetch,
  initialUrl: URL,
  signal: AbortSignal
): Promise<ProviderVideoStreamResult> {
  try {
    const download = await fetchKieResult(fetchFn, initialUrl, signal, "image");
    if (!download.ok) {
      return download;
    }
    const bytes = await readKieBody(
      download.response,
      MAX_GENERATED_MEDIA_BYTES,
      signal
    );
    if (bytes === undefined) {
      return {
        ok: false,
        code: "failed",
        error: "The Kie.ai image exceeds the server's media size limit",
      };
    }
    const mediaType = await decodeImageMime(bytes);
    signal.throwIfAborted();
    if (mediaType === undefined) {
      return {
        ok: false,
        code: "failed",
        error: "Kie.ai did not return a complete PNG or JPEG image",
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
      mediaType,
      contentLength: bytes.byteLength,
    };
  } catch {
    return {
      ok: false,
      code: "retryable",
      error: "The Kie.ai image download was interrupted",
    };
  }
}

export async function readKieImageResult(
  deps: KieClientDeps,
  taskId: string,
  signal: AbortSignal,
  output?: OutputContract
): Promise<ProviderVideoStreamResult> {
  if (
    !(
      output?.datatype === "image" &&
      output.decoder?.id === "kie-image-url" &&
      output.decoder.version === 1
    )
  ) {
    return {
      ok: false,
      code: "failed",
      error: "The saved Kie.ai image decoder is missing or invalid",
    };
  }

  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(MATERIALIZATION_DEADLINE_MS),
  ]);
  const task = await readKieTask(deps, taskId, deadline);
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
      error: "The Kie.ai image is still being generated",
    };
  }
  const url = kieResultUrl(task.resultJson);
  if (url === undefined) {
    return {
      ok: false,
      code: "failed",
      error: "Kie.ai did not return one usable image URL",
    };
  }
  return downloadKieImage(deps.fetchFn, url, deadline);
}
