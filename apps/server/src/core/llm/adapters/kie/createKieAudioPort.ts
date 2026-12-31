import type {
  SunoAudioTakes,
  SunoManifestIssue,
} from "@/core/llm/video/sunoAudioTakes";
import type { RemoteVideoPort } from "@/core/llm/video/types";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { MATERIALIZATION_DEADLINE_MS } from "@/domains/muse/store/constants";
import { sniffMediaMime } from "@/utils/sniffMediaMime";
import { approvedKieResultUrl } from "./allowedKieUrl";
import { createKieTask } from "./createKieTask";
import { fetchKieResult } from "./fetchKieResult";
import { readKieBody } from "./readKieBody";
import { readKieTask } from "./readKieTask";
import { readSunoAudioTakes } from "./readSunoAudioTakes";
import { readSunoTerminalTracks } from "./readSunoTerminalTracks";
import {
  isSunoAudioEndpoint,
  SUNO_AUDIO_RESULT_ORIGINS,
  type SunoAudioOrigins,
} from "./sunoAudioOrigins";
import type { KieClientDeps } from "./types";

export function createKieAudioPort(
  deps: KieClientDeps & { resultOrigins?: SunoAudioOrigins }
): RemoteVideoPort & { audioTakes: SunoAudioTakes } {
  const origins = deps.resultOrigins ?? SUNO_AUDIO_RESULT_ORIGINS;
  return {
    kind: "remote",
    submit(input, signal) {
      const operation =
        input.kind === "contract" ? input.accepted.encoded : undefined;
      if (
        operation?.kind !== "kie-suno-audio-json" ||
        !origins[operation.endpointId]?.length
      ) {
        return Promise.resolve({
          ok: false,
          certainty: "rejected",
          error: "Kie.ai Suno audio result origins are unverified",
        });
      }
      const apiKey = deps.apiKey();
      return apiKey
        ? createKieTask(
            deps.fetchFn,
            apiKey,
            JSON.stringify({
              model: operation.endpointId,
              input: operation.input,
            }),
            signal,
            operation.endpointId
          )
        : Promise.resolve({
            ok: false,
            certainty: "rejected",
            error: "Kie.ai is not configured. Set KIE_API_KEY",
          });
    },
    async status(taskId, signal, model) {
      if (!isSunoAudioEndpoint(model)) {
        return {
          ok: false,
          code: "retryable",
          error: "The saved Kie.ai Suno operation is missing or invalid",
        };
      }
      const task = await readKieTask(deps, taskId, signal, "audio", model);
      return task.ok && task.status === "ready"
        ? { ok: true, status: "ready" }
        : task;
    },
    async result() {
      return {
        ok: false,
        code: "failed",
        error: "Suno audio requires an ordered take set",
      };
    },
    audioTakes: {
      async list(taskId, signal, output, endpointId) {
        if (
          output?.datatype !== "audio" ||
          output.decoder.id !== "kie-suno-tracks" ||
          output.decoder.version !== 1 ||
          !isSunoAudioEndpoint(endpointId)
        ) {
          return {
            ok: false,
            code: "failed",
            error: "The saved Kie.ai Suno audio decoder is missing or invalid",
          };
        }
        const task = await readKieTask(
          deps,
          taskId,
          signal,
          "audio",
          endpointId
        );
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
            error: "The Kie.ai audio is still being generated",
          };
        }
        const result = readSunoTerminalTracks(
          task.response,
          task.resultJson,
          taskId,
          endpointId
        );
        if (!result.ok) {
          return result;
        }
        const takes = readSunoAudioTakes(
          result.tracks,
          origins[endpointId] ?? []
        );
        if (takes.some(({ status }) => status === "available")) {
          return { ok: true, taskId, takes };
        }
        const issues = takes.flatMap(
          ({ position, ...take }): SunoManifestIssue[] => {
            if (
              take.status === "missing-id" ||
              take.status === "conflicting-id"
            ) {
              return [{ position, kind: take.status }];
            }
            return take.status === "unavailable" &&
              take.reason === "untrusted-final-url"
              ? [{ position, kind: take.reason }]
              : [];
          }
        );
        if (
          takes.length > 0 &&
          takes.every(
            (take) =>
              take.status === "unavailable" &&
              take.reason === "untrusted-final-url"
          )
        ) {
          return {
            ok: false,
            code: "failed",
            error: "Kie.ai returned only unverified final audio URLs",
            diagnostic: "suno_untrusted_origin",
            issues,
          };
        }
        const identityIssues = [
          { status: "missing-id", label: "missing" },
          { status: "conflicting-id", label: "conflicting" },
        ].flatMap(({ status, label }) => {
          const positions = takes
            .filter((take) => take.status === status)
            .map(({ position }) => position);
          return positions.length > 0
            ? [`${label} IDs at positions ${positions.join(", ")}`]
            : [];
        });
        return {
          ok: false,
          code: "retryable",
          ...(issues.length > 0 ? { issues } : {}),
          error:
            identityIssues.length > 0
              ? `Kie.ai returned audio tracks with ${identityIssues.join(" and ")}.`
              : "Kie.ai did not return usable terminal audio takes",
        };
      },
      async download(take, signal, endpointId, maxBytes, chargeBytes) {
        const allowed = isSunoAudioEndpoint(endpointId)
          ? (origins[endpointId] ?? [])
          : [];
        const url = approvedKieResultUrl(take.source, allowed);
        if (!url) {
          return {
            ok: false,
            code: "failed",
            error: "Kie.ai returned an unverified audio origin",
            diagnostic: "suno_untrusted_origin",
          };
        }
        const deadline = AbortSignal.any([
          signal,
          AbortSignal.timeout(MATERIALIZATION_DEADLINE_MS),
        ]);
        try {
          const limit = Math.min(
            maxBytes ?? MAX_GENERATED_MEDIA_BYTES,
            MAX_GENERATED_MEDIA_BYTES
          );
          const download = await fetchKieResult(
            deps.fetchFn,
            url,
            deadline,
            "audio",
            allowed
          );
          if (!download.ok) {
            return download;
          }
          if (download.response.status === 206) {
            download.response.body?.cancel().catch(() => undefined);
            return {
              ok: false,
              code: "retryable",
              error: "Kie.ai returned a partial audio download",
            };
          }
          const bytes = await readKieBody(
            download.response,
            limit,
            deadline,
            chargeBytes
          );
          if (!bytes) {
            return {
              ok: false,
              code: "failed",
              error: "The Kie.ai audio exceeds the server's media size limit",
              diagnostic: "suno_take_too_large",
            };
          }
          const mediaType = sniffMediaMime(bytes);
          if (mediaType !== "audio/mpeg" && mediaType !== "audio/wav") {
            return {
              ok: false,
              code: "failed",
              error: "Kie.ai did not return MP3 or WAV audio",
              diagnostic: "suno_take_invalid",
            };
          }
          return {
            ok: true,
            stream: new Blob([bytes]).stream(),
            mediaType,
            contentLength: bytes.byteLength,
          };
        } catch {
          return {
            ok: false,
            code: "retryable",
            error: "The Kie.ai audio download was interrupted",
          };
        }
      },
    },
  };
}
