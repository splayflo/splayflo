import type { RemoteVideoPort } from "@/core/llm/video/types";
import { cancelFalRequest } from "./cancelFalRequest";
import { decodeFalAudioOutput } from "./decodeFalAudioOutput";
import { readFalJobStatus } from "./readFalJobStatus";
import { readFalResult } from "./readFalResult";
import { submitFalRequest } from "./submitFalRequest";
import type { FalClientDeps } from "./types";

/**
 * fal's audio jobs: a queued job like a video's, whose result is one audio
 * file read from the reviewed singular audio.url output.
 * Contract inputs only: audio has no legacy body.
 */
export function createFalAudioPort(deps: FalClientDeps): RemoteVideoPort {
  return {
    kind: "remote",

    async submit(input, signal) {
      if (input.kind !== "contract") {
        return {
          ok: false,
          certainty: "rejected",
          error: "An audio job takes a contract submission only",
        };
      }
      const encoded = input.accepted.encoded;
      if (
        encoded.kind !== "fal-json" ||
        input.accepted.contract.output.datatype !== "audio"
      ) {
        return {
          ok: false,
          certainty: "rejected",
          error: "Wrong audio contract codec",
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
            ...(submitted.requestId
              ? { hostRequestId: submitted.requestId }
              : {}),
          }
        : {
            ok: false,
            certainty: submitted.certainty,
            error: submitted.error,
            ...(submitted.status ? { status: submitted.status } : {}),
          };
    },

    status(upstreamJobId, signal) {
      return readFalJobStatus(deps, upstreamJobId, signal);
    },

    async result(upstreamJobId, signal, output, _settings) {
      const decoder = output?.decoder;
      if (
        output?.datatype !== "audio" ||
        decoder === undefined ||
        decoder.id !== "audio-url" ||
        decoder.version !== 1 ||
        decoder.field !== "audio"
      ) {
        return {
          ok: false,
          code: "failed",
          error: "This job carries no audio decoder",
        };
      }
      const result = await readFalResult(deps, upstreamJobId, signal);
      if (!result.ok) {
        return result;
      }
      return decodeFalAudioOutput({
        output: result.output,
        decoder,
        fetchFn: deps.fetchFn,
        signal,
      });
    },

    async cancel(upstreamJobId, signal) {
      const status = await cancelFalRequest(deps, upstreamJobId, signal);
      return { accepted: status !== null && status >= 200 && status < 300 };
    },
  };
}
