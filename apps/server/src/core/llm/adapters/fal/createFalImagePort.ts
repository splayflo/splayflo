import {
  MAX_STORED_MEDIA_BYTES,
  SEGMENT_IMAGE_INVALID_RESULT,
  SEGMENT_IMAGE_NO_MATCH,
} from "@splayflo/wire";
import type { RemoteImagePort } from "@/core/llm/imageJobs/types";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { buildFalInput } from "./buildFalInput";
import { cancelFalRequest } from "./cancelFalRequest";
import { decodeFalOperationResult } from "./decodeFalOperationResult";
import { findFalModel } from "./findFalModel";
import { pickFalMediaUrl } from "./pickFalMediaUrl";
import { readFalJobStatus } from "./readFalJobStatus";
import { readFalMaskCandidates } from "./readFalMaskCandidates";
import { readFalMedia } from "./readFalMedia";
import { readFalResult } from "./readFalResult";
import { submitFalRequest } from "./submitFalRequest";
import type { FalClientDeps } from "./types";

/**
 * fal's queue as a job host: the queue URL is the upstream id, each status
 * check is one read, and the result is read only once fal says it is ready.
 */
export function createFalImagePort(deps: FalClientDeps): RemoteImagePort {
  return {
    kind: "remote",

    async submit(input, signal) {
      if (input.kind === "contract") {
        const encoded = input.accepted.encoded;
        if (encoded.kind !== "fal-json") {
          return {
            ok: false,
            certainty: "rejected",
            error: "Wrong contract codec",
          };
        }
        const submitted = await submitFalRequest(
          deps,
          encoded.endpointId,
          encoded.body,
          signal
        );
        return submitted.ok
          ? {
              ok: true,
              upstreamJobId: submitted.responseUrl,
              ...(submitted.requestId === undefined
                ? {}
                : { hostRequestId: submitted.requestId }),
            }
          : {
              ok: false,
              certainty: submitted.certainty,
              error: submitted.error,
              ...(submitted.status === undefined
                ? {}
                : { status: submitted.status }),
            };
      }
      const entry = findFalModel(input.model);
      if (entry === undefined || entry.outputModality !== "image") {
        return {
          ok: false,
          certainty: "rejected",
          error: `Model "${input.model}" is not a curated fal model`,
        };
      }
      const settings = input.settings ?? {};
      const built = buildFalInput(entry, {
        prompt: input.prompt,
        images: input.images ?? [],
        settings: {
          aspectRatio: settings.aspectRatio,
          imageSize: settings.imageSize,
          outputFormat: settings.outputFormat,
          seed: settings.seed,
        },
      });
      if (!built.ok) {
        return { ok: false, certainty: "rejected", error: built.error };
      }
      const submitted = await submitFalRequest(
        deps,
        built.endpoint.id,
        built.input,
        signal
      );
      return submitted.ok
        ? {
            ok: true,
            upstreamJobId: submitted.responseUrl,
            ...(submitted.requestId === undefined
              ? {}
              : { hostRequestId: submitted.requestId }),
          }
        : {
            ok: false,
            certainty: submitted.certainty,
            ...(submitted.status === undefined
              ? {}
              : { status: submitted.status }),
            error: submitted.error,
          };
    },

    status(upstreamJobId, signal) {
      return readFalJobStatus(deps, upstreamJobId, signal);
    },

    async result(upstreamJobId, signal, output, _settings, _endpoint, policy) {
      const result = await readFalResult(deps, upstreamJobId, signal, policy);
      if (!result.ok) {
        return result;
      }
      if (policy === "segment-image") {
        const masks = result.output.masks;
        if (!Array.isArray(masks) || masks.length !== 1) {
          return {
            ok: false,
            code: "failed",
            error:
              Array.isArray(masks) && masks.length === 0
                ? SEGMENT_IMAGE_NO_MATCH
                : SEGMENT_IMAGE_INVALID_RESULT,
          };
        }
      }
      const url =
        output === undefined
          ? pickFalMediaUrl(result.output, "image")
          : decodeFalOperationResult(result.output, output);
      if (url === undefined) {
        if (policy === "segment-image") {
          return {
            ok: false,
            code: "failed",
            error: SEGMENT_IMAGE_INVALID_RESULT,
          };
        }
        if (
          Array.isArray(result.output.masks) &&
          result.output.masks.length === 0
        ) {
          return {
            ok: false,
            code: "failed",
            error: "fal completed segmentation without a matching mask",
          };
        }
        return { ok: false, code: "missing", error: "fal returned no image" };
      }
      const media = await readFalMedia(
        deps.fetchFn,
        url,
        signal,
        policy === "segment-image"
          ? MAX_STORED_MEDIA_BYTES
          : MAX_GENERATED_MEDIA_BYTES
      );
      if (!media.ok) {
        if (
          policy === "segment-image" &&
          (media.invalid || !url.startsWith("https://"))
        ) {
          return {
            ok: false,
            code: "failed",
            error: SEGMENT_IMAGE_INVALID_RESULT,
          };
        }
        if (media.invalid) {
          return { ok: false, code: "failed", error: media.error };
        }
        return {
          ok: false,
          code: url.startsWith("https://") ? "retryable" : "missing",
          error: media.error,
        };
      }
      const { bytes } = media;
      return {
        ok: true,
        stream: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        mediaType: media.mediaType,
        contentLength: bytes.byteLength,
      };
    },

    candidates(upstreamJobId, signal, output, _guidance, policy) {
      return readFalMaskCandidates(deps, upstreamJobId, output, signal, policy);
    },

    async cancel(upstreamJobId, signal) {
      const status = await cancelFalRequest(deps, upstreamJobId, signal);
      return { accepted: status !== null && status >= 200 && status < 300 };
    },
  };
}
