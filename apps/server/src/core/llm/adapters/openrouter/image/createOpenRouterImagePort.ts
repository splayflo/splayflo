import { submitImageGeneration } from "@/core/llm/adapters/openrouter/media/submitImageGeneration";
import type { FetchFn } from "@/core/llm/adapters/openrouter/media/submitVideoGeneration";
import { withCost } from "@/core/llm/cost/withCost";
import type { SynchronousImagePort } from "@/core/llm/imageJobs/types";
import { sniffImageMime } from "@/utils/sniffImageMime";

/** OpenRouter's image endpoint answers with the image in one call. */
export function createOpenRouterImagePort(
  fetchFn: FetchFn = fetch
): SynchronousImagePort {
  return {
    kind: "synchronous",

    async generate(input, signal) {
      const encoded =
        input.kind === "contract" ? input.accepted.encoded : undefined;
      if (
        input.kind === "contract" &&
        encoded?.kind !== "openrouter-image-json"
      ) {
        return {
          ok: false,
          certainty: "rejected",
          error: "Wrong contract image codec",
        };
      }
      const legacy = input.kind === "contract" ? undefined : input;
      const settings = legacy?.settings ?? {};
      const result = await submitImageGeneration(
        legacy?.model ?? "",
        legacy?.prompt ?? "",
        legacy?.images,
        {
          aspectRatio: settings.aspectRatio,
          resolution: settings.imageSize,
          quality: settings.quality,
          outputFormat: settings.outputFormat,
          seed: settings.seed,
        },
        fetchFn,
        signal,
        encoded?.kind === "openrouter-image-json" ? encoded : undefined
      );
      if (!result.ok) {
        return {
          ok: false,
          certainty: result.certainty,
          ...(result.status === undefined ? {} : { status: result.status }),
          error: result.error,
          ...withCost(result.cost ?? {}),
        };
      }
      const bytes = new Uint8Array(Buffer.from(result.b64_json, "base64"));
      if (bytes.byteLength === 0) {
        // A 200 that carried no image may still have been billed.
        return {
          ok: false,
          certainty: "unknown",
          error: "OpenRouter returned an empty image",
          ...withCost(result.cost ?? {}),
        };
      }
      return {
        ok: true,
        bytes,
        mediaType:
          result.media_type ??
          sniffImageMime(bytes) ??
          "application/octet-stream",
        ...withCost(result.cost ?? {}),
      };
    },
  };
}
