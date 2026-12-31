import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import { MODEL3D_NO_MATCH } from "@splayflo/wire";
import type { RemoteVideoPort } from "@/core/llm/video/types";
import { cancelFalRequest } from "./cancelFalRequest";
import { cancelMeshyRequest } from "./cancelMeshyRequest";
import { FAL_SAM3D_NO_MASKS } from "./constants";
import { decodeFalModelOutput } from "./decodeFalModelOutput";
import { readFalJobStatus } from "./readFalJobStatus";
import { readFalResult } from "./readFalResult";
import { submitFalRequest } from "./submitFalRequest";
import type { FalClientDeps } from "./types";

/**
 * fal's 3D model jobs: a queued job like a video's, whose result is one model
 * file picked out of fal's answer by the contract's `model-file` decoder.
 * Contract inputs only: a model has no legacy body.
 */
export function createFalModelPort(deps: FalClientDeps): RemoteVideoPort {
  return {
    kind: "remote",

    async submit(input, signal) {
      if (input.kind !== "contract") {
        return {
          ok: false,
          certainty: "rejected",
          error: "A 3D model job takes a contract submission only",
        };
      }
      const encoded = input.accepted.encoded;
      if (
        encoded.kind !== "fal-json" ||
        input.accepted.contract.output.datatype !== "model"
      ) {
        return {
          ok: false,
          certainty: "rejected",
          error: "Wrong model contract codec",
        };
      }
      const submitted = await submitFalRequest(
        deps,
        encoded.endpointId,
        encoded.body,
        signal
      );
      if (submitted.ok && encoded.endpointId === MESHY_T25_ENDPOINT) {
        const id = submitted.requestId;
        if (
          !id ||
          !/^[a-zA-Z0-9_-]+$/.test(id) ||
          submitted.responseUrl !==
            `https://queue.fal.run/meshy/t2.5/requests/${id}` ||
          submitted.statusUrl !== `${submitted.responseUrl}/status`
        ) {
          return {
            ok: false,
            certainty: "unknown",
            error: "fal returned mismatched Meshy queue identities",
          };
        }
      }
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

    async result(upstreamJobId, signal, output, settings, endpointId) {
      const decoder = output?.decoder;
      if (decoder === undefined || decoder.id !== "model-file") {
        return {
          ok: false,
          code: "failed",
          error: "This job carries no model decoder",
        };
      }
      const result = await readFalResult(deps, upstreamJobId, signal);
      if (!result.ok) {
        if (
          decoder.noMatchPath !== undefined &&
          result.code === "failed" &&
          result.error.includes(FAL_SAM3D_NO_MASKS)
        ) {
          return { ...result, error: MODEL3D_NO_MATCH };
        }
        return result;
      }
      return decodeFalModelOutput({
        output: result.output,
        decoder,
        ...(settings === undefined ? {} : { settings }),
        fetchFn: deps.fetchFn,
        endpointId,
        signal,
      });
    },

    async cancel(upstreamJobId, signal, endpointId) {
      if (endpointId === MESHY_T25_ENDPOINT) {
        const remote = await cancelMeshyRequest(deps, upstreamJobId, signal);
        return { accepted: remote === "confirmed", remote };
      }
      const status = await cancelFalRequest(deps, upstreamJobId, signal);
      return { accepted: status !== null && status >= 200 && status < 300 };
    },
  };
}
