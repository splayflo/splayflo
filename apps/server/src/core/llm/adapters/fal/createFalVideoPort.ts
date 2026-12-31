import type { RemoteVideoPort } from "@/core/llm/video/types";
import { buildFalInput } from "./buildFalInput";
import { cancelFalRequest } from "./cancelFalRequest";
import { fetchFalMedia } from "./fetchFalMedia";
import { findFalModel } from "./findFalModel";
import { pickFalMediaUrl } from "./pickFalMediaUrl";
import { readFalJobStatus } from "./readFalJobStatus";
import { readFalResult } from "./readFalResult";
import { submitFalRequest } from "./submitFalRequest";
import type { FalClientDeps } from "./types";
import { uploadToFalStorage } from "./uploadToFalStorage";

export function createFalVideoPort(deps: FalClientDeps): RemoteVideoPort {
  return {
    kind: "remote",

    async submit(input, signal) {
      if (input.kind === "contract") {
        const encoded = input.accepted.encoded;
        if (
          encoded.kind !== "fal-json" ||
          input.accepted.contract.output.datatype !== "video"
        ) {
          return {
            ok: false,
            certainty: "rejected",
            error: "Wrong video contract codec",
          };
        }
        const body = { ...encoded.body };
        for (const upload of encoded.uploads ?? []) {
          const stored = await uploadToFalStorage(
            deps,
            {
              data: upload.video.data,
              mime: upload.video.mime,
              name: `${upload.video.sha256.slice("sha256:".length, "sha256:".length + 16)}.mp4`,
            },
            signal
          );
          if (!stored.ok) {
            return {
              ok: false,
              certainty: "rejected",
              error: stored.error,
              ...(stored.status === undefined ? {} : { status: stored.status }),
            };
          }
          const previous = body[upload.field];
          body[upload.field] = upload.append
            ? [...(Array.isArray(previous) ? previous : []), stored.fileUrl]
            : stored.fileUrl;
        }
        const submitted = await submitFalRequest(
          deps,
          encoded.endpointId,
          body,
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
      }
      const entry = findFalModel(input.model);
      if (entry === undefined || entry.outputModality !== "video") {
        return {
          ok: false,
          certainty: "rejected",
          error: `Model "${input.model}" is not a curated fal model`,
        };
      }
      const built = buildFalInput(entry, {
        prompt: input.prompt,
        images: input.image === undefined ? [] : [input.image],
        ...(input.cameraTrajectory === undefined
          ? {}
          : { cameraTrajectory: input.cameraTrajectory }),
        settings: input.settings ?? {},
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

    async result(upstreamJobId, signal) {
      const result = await readFalResult(deps, upstreamJobId, signal);
      if (!result.ok) {
        return result;
      }
      const url = pickFalMediaUrl(result.output, "video");
      if (url === undefined || !url.startsWith("https://")) {
        return {
          ok: false,
          code: "missing",
          error: "fal returned no video URL",
        };
      }
      const download = await fetchFalMedia(deps.fetchFn, url, signal);
      if (!download.ok) {
        return download;
      }
      const { response } = download;
      if (response.status === 404 || response.status === 410) {
        return {
          ok: false,
          code: "missing",
          error: "fal no longer holds the video",
        };
      }
      if (!(response.ok && response.body)) {
        return {
          ok: false,
          code: "retryable",
          error: `fal video download failed (${response.status})`,
        };
      }
      const declared = Number(response.headers.get("content-length"));
      return {
        ok: true,
        stream: response.body,
        mediaType:
          response.headers.get("content-type") ?? "application/octet-stream",
        ...(Number.isFinite(declared) && declared > 0
          ? { contentLength: declared }
          : {}),
      };
    },

    async cancel(upstreamJobId, signal) {
      const status = await cancelFalRequest(deps, upstreamJobId, signal);
      return { accepted: status !== null && status >= 200 && status < 300 };
    },
  };
}
