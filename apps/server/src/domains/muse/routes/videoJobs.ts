import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { unwrapSchema } from "@elysiajs/openapi/openapi";
import type { ContractRegistry } from "@splayflo/models";
import {
  MESHY_T25_MODEL,
  MESHY_T25_OPERATION,
} from "@splayflo/models/contracts/models/fal/meshyT25";
import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import {
  decodeJobKey,
  encodeJobKey,
  type GenerationCapability,
  MOCK_ONLY_CODE,
  MODEL3D_CREATION_REVISION,
  MODEL3D_REVISION_HEADER,
  modalityOfJobId,
  model3dDiagnosticMessage,
} from "@splayflo/wire";
import { Elysia, t } from "elysia";
import { ROUTES } from "@/constants/routes";
import { LLM_MOCK_HEADER, MOCK_ONLY_MESSAGE } from "@/constants/server";
import { HTTP_STATUS } from "@/constants/status";
import { checkAccess } from "@/core/auth/checkAccess";
import { requirePerson } from "@/core/auth/requestPerson";
import { catalogGrant } from "@/core/llm/contracts/catalogGrant";
import { inspectSubmissionFiles } from "@/core/llm/contracts/inspectSubmissionFiles";
import { translateV1ImageSubmit } from "@/core/llm/contracts/legacy/translateV1ImageSubmit";
import { translateV1VideoSubmit } from "@/core/llm/contracts/legacy/translateV1VideoSubmit";
import { readSubmissionForm } from "@/core/llm/contracts/readSubmissionForm";
import { SubmissionManifestSchema } from "@/core/llm/contracts/submissionSchema";
import { defaultHostId } from "@/core/llm/provider";
import { logEvent } from "@/core/logEvent";
import { appFromOrigin } from "@/core/usage/appFromOrigin";
import { requiresMuseMutationUpgrade } from "@/domains/muse/generation/requiresMuseMutationUpgrade";
import { AcceptedProvenanceSchema } from "@/domains/muse/store/acceptedSchema";
import { isRecord } from "@/types/typeguards";
import type { JobSubmitInput, VideoJobService } from "../service/types";
import { observeStreamEnd } from "./observeStreamEnd";
import { toHttpCancel } from "./toHttpCancel";
import { toHttpResult } from "./toHttpResult";
import { toHttpStatus } from "./toHttpStatus";
import { toHttpSubmit } from "./toHttpSubmit";

/**
 * The trajectory's schema is its shape only. Its bounds are checked by
 * `cameraTrajectoryIssue` in the handler, which answers with the structured
 * `rejected` body the client reads.
 */
const CameraKeyframeSchema = t.Object({
  time: t.Number(),
  azimuth: t.Number(),
  elevation: t.Number(),
  distance: t.Number(),
});

/** A `vj_` submit's scalar fields. */
const VideoFieldsSchema = t.Object({
  model: t.String(),
  prompt: t.String(),
  cameraTrajectory: t.Optional(t.Array(CameraKeyframeSchema)),
  duration: t.Optional(t.Integer({ minimum: 1 })),
  resolution: t.Optional(t.String()),
  aspectRatio: t.Optional(t.String()),
  generateAudio: t.Optional(t.Boolean()),
  promptExpansionMode: t.Optional(t.String()),
  seed: t.Optional(t.Integer({ minimum: 0 })),
  mock: t.Optional(t.Boolean()),
});

/** An `ij_` submit's scalar fields. */
const ImageFieldsSchema = t.Object({
  model: t.String(),
  prompt: t.String(),
  aspectRatio: t.Optional(t.String()),
  imageSize: t.Optional(t.String()),
  quality: t.Optional(t.String()),
  outputFormat: t.Optional(t.String()),
  seed: t.Optional(t.Integer({ minimum: 0 })),
  mock: t.Optional(t.Boolean()),
});

const SubmitReplySchema = t.Object({
  jobId: t.String(),
  accepted: t.Optional(AcceptedProvenanceSchema),
});
const StatusReplySchema = t.Object({
  status: t.String(),
  error: t.Optional(t.String()),
  warnings: t.Optional(
    t.Array(t.Object({ feature: t.String(), details: t.Optional(t.String()) }))
  ),
  accepted: t.Optional(AcceptedProvenanceSchema),
  saving: t.Optional(t.Literal(true)),
});
const MultipartSchema = t.Union([
  t.Object({
    fields: t.Union([ImageFieldsSchema, VideoFieldsSchema]),
    image: t.Optional(t.File()),
    images: t.Optional(t.Files()),
  }),
  t.Object({ fields: SubmissionManifestSchema, files: t.Optional(t.Files()) }),
]);

/** The response message for an unreadable or invalid body. */
const INVALID_BODY = "Invalid request body";

type SubmitRefusal = {
  ok: false;
  status: number;
  body: {
    code: "rejected";
    reason: "invalid_request" | "payload_too_large" | "unsupported_media_type";
    error: string;
  };
};

type PreparedSubmit = { ok: true; input: JobSubmitInput } | SubmitRefusal;

type VideoJobsRouteDeps = {
  service: VideoJobService;
  standaloneOrigin?: string;
  generation?: GenerationCapability;
  linkedForOwner?: (personId: string, runId: string) => boolean;
  defaultHost?: typeof defaultHostId;
  /** Tests inject a registry; the default is the served catalog grant. */
  registryFor?: () => Promise<ContractRegistry>;
};

async function grantedRegistry(): Promise<ContractRegistry> {
  return (await catalogGrant()).registry;
}

function decodeOrBadRequest(
  jobKey: string,
  set: { status?: number | string }
): string | null {
  const jobId = decodeJobKey(jobKey);
  if (jobId === null) {
    set.status = HTTP_STATUS.BAD_REQUEST;
  }
  return jobId;
}

function applyRetryAfter(
  set: { headers?: Record<string, unknown> },
  retryAfter: number | undefined
): void {
  if (retryAfter !== undefined) {
    set.headers = Object.assign(set.headers ?? {}, {
      "Retry-After": String(retryAfter),
    });
  }
}

function statusForInspection(reason: string): number {
  if (reason === "payload_too_large") {
    return HTTP_STATUS.PAYLOAD_TOO_LARGE;
  }
  return reason === "unsupported_media_type"
    ? HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE
    : HTTP_STATUS.BAD_REQUEST;
}

function invalidRequest(error: string): SubmitRefusal {
  return {
    ok: false,
    status: HTTP_STATUS.BAD_REQUEST,
    body: { code: "rejected", reason: "invalid_request", error },
  };
}

export function createVideoJobsRoute(deps: VideoJobsRouteDeps) {
  return new Elysia()
    .onError(({ code, set }) => {
      if (code === "VALIDATION") {
        set.status = HTTP_STATUS.BAD_REQUEST;
        return { error: INVALID_BODY };
      }
    })
    .put(
      ROUTES.MUSE.JOB,
      async ({ params, set, request }) => {
        const person = requirePerson(request);
        if (requiresMuseMutationUpgrade(deps.generation, request)) {
          set.status = 426;
          return { code: "client_upgrade_required" };
        }
        const jobId = decodeOrBadRequest(params.jobKey, set);
        if (jobId === null) {
          return { error: "Invalid job key" };
        }
        const modality = modalityOfJobId(jobId);
        if (modality === null) {
          set.status = HTTP_STATUS.BAD_REQUEST;
          return { error: "PUT requires a client-minted job id" };
        }
        const known = await deps.service.observeKnownSubmit?.(jobId, person);
        if (known !== undefined) {
          const http = toHttpSubmit(known);
          set.status = http.status;
          return http.body;
        }
        if (
          modality === "model" &&
          request.headers.get(MODEL3D_REVISION_HEADER) !==
            String(MODEL3D_CREATION_REVISION)
        ) {
          const registry = await (deps.registryFor ?? grantedRegistry)();
          if (
            registry.lookup(MESHY_T25_MODEL, MESHY_T25_OPERATION)?.approval
              .state === "approved"
          ) {
            const replay = await deps.service.observeKnownSubmit?.(
              jobId,
              person
            );
            const refused =
              replay === undefined
                ? invalidRequest(
                    model3dDiagnosticMessage("model3d_client_update")
                  )
                : toHttpSubmit(replay);
            set.status = refused.status;
            return refused.body;
          }
        }
        const form = await readSubmissionForm(request);
        if (!form.ok) {
          if (person.mockOnly) {
            set.status = HTTP_STATUS.FORBIDDEN;
            return { code: MOCK_ONLY_CODE, error: MOCK_ONLY_MESSAGE };
          }
          set.status = HTTP_STATUS.BAD_REQUEST;
          return { code: "rejected", reason: form.reason, error: form.error };
        }
        const mock =
          form.version === 2
            ? form.manifest.mock
            : isRecord(form.fields) && form.fields.mock === true;
        if (!checkAccess(person, { kind: "generate", mock })) {
          set.status = HTTP_STATUS.FORBIDDEN;
          return { code: MOCK_ONLY_CODE, error: MOCK_ONLY_MESSAGE };
        }
        let prepared: PreparedSubmit;
        if (
          form.version === 1 &&
          (modality === "model" || modality === "audio")
        ) {
          // A model job has no v1 body: its contract is the only way to ask.
          set.status = HTTP_STATUS.BAD_REQUEST;
          return {
            code: "rejected",
            reason: "legacy_input_unrepresentable",
            error: "A 3D model job takes a contract submission only",
          };
        }
        if (form.version === 1) {
          const registry = await (deps.registryFor ?? grantedRegistry)();
          const incompatibleFiles =
            modality === "image"
              ? form.image !== undefined
              : (form.images?.length ?? 0) > 0;
          const files =
            modality === "image"
              ? (form.images ?? [])
              : form.image
                ? [form.image]
                : [];
          const inspected = await inspectSubmissionFiles(
            {
              inputs: files.map((_, fileIndex) => ({
                kind: "image",
                inputKey: `legacy:${fileIndex}`,
                role: modality === "image" ? "references" : "firstFrame",
                fileIndex,
              })),
            },
            files
          );
          if (!inspected.ok) {
            set.status = statusForInspection(inspected.reason);
            return {
              code: "rejected",
              reason: inspected.reason,
              error: inspected.error,
            };
          }
          const translated =
            modality === "image"
              ? translateV1ImageSubmit({
                  fields: form.fields,
                  files,
                  registry,
                  checkedFiles: inspected.files,
                  defaultHost: (deps.defaultHost ?? defaultHostId)(),
                })
              : translateV1VideoSubmit({
                  fields: form.fields,
                  files,
                  registry,
                  checkedFiles: inspected.files,
                  defaultHost: (deps.defaultHost ?? defaultHostId)(),
                });
          if (incompatibleFiles || !translated.ok) {
            set.status = HTTP_STATUS.BAD_REQUEST;
            return {
              code: "rejected",
              reason: "legacy_input_unrepresentable",
              error: incompatibleFiles
                ? "Legacy files cannot express these roles"
                : translated.ok
                  ? "Legacy inputs cannot be represented"
                  : translated.error,
            };
          }
          prepared = {
            ok: true,
            input: {
              version: 2,
              modality,
              model: translated.manifest.modelRef,
              mock,
              manifest: translated.manifest,
              files: inspected.files,
            },
          };
        } else {
          if (isSunoAudioModelRef(form.manifest.modelRef)) {
            set.status = HTTP_STATUS.BAD_REQUEST;
            return invalidRequest("Suno audio requires server-owned generation")
              .body;
          }
          if (form.manifest.outputModality !== modality) {
            set.status = HTTP_STATUS.BAD_REQUEST;
            return invalidRequest("Output modality does not match job id").body;
          }
          const inspected = await inspectSubmissionFiles(
            form.manifest,
            form.files
          );
          prepared = inspected.ok
            ? {
                ok: true,
                input: {
                  version: 2,
                  modality,
                  model: form.manifest.modelRef,
                  mock: form.manifest.mock,
                  manifest: form.manifest,
                  files: inspected.files,
                  videos: inspected.videos,
                },
              }
            : {
                ok: false,
                status: statusForInspection(inspected.reason),
                body: {
                  code: "rejected",
                  reason: inspected.reason,
                  error: inspected.error,
                },
              };
        }
        if (!prepared.ok) {
          set.status = prepared.status;
          return prepared.body;
        }
        const outcome = await deps.service.submit(jobId, prepared.input, {
          person,
          app: appFromOrigin(
            request.headers.get("origin"),
            deps.standaloneOrigin
          ),
        });
        const http = toHttpSubmit(outcome);
        set.status = http.status;
        applyRetryAfter(set, http.retryAfter);
        if (prepared.input.mock === true && outcome.ok) {
          set.headers = Object.assign(set.headers ?? {}, {
            [LLM_MOCK_HEADER]: "1",
          });
        }
        return http.body;
      },
      {
        parse: "none",
        detail: {
          operationId: "musePutJob",
          responses: {
            "200": {
              description: "Existing job",
              content: {
                "application/json": { schema: unwrapSchema(SubmitReplySchema) },
              },
            },
            "202": {
              description: "Claimed job",
              content: {
                "application/json": { schema: unwrapSchema(SubmitReplySchema) },
              },
            },
          },
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: unwrapSchema(MultipartSchema),
                encoding: { fields: { contentType: "application/json" } },
              },
            },
          },
        },
      }
    )
    .get(
      ROUTES.MUSE.JOB,
      async ({ params, set, request }) => {
        const person = requirePerson(request);
        const jobId = decodeOrBadRequest(params.jobKey, set);
        if (jobId === null) {
          return { error: "Invalid job key" };
        }
        const outcome = await deps.service.status(jobId, person);
        const http = toHttpStatus(outcome);
        set.status = http.status;
        applyRetryAfter(set, http.retryAfter);
        return http.body;
      },
      {
        detail: {
          operationId: "museGetJob",
          responses: {
            "200": {
              description: "Stored job status",
              content: {
                "application/json": { schema: unwrapSchema(StatusReplySchema) },
              },
            },
          },
        },
      }
    )
    .get(
      ROUTES.MUSE.JOB_CANDIDATES,
      async ({ params, set, request, server }) => {
        const person = requirePerson(request);
        const jobId = decodeOrBadRequest(params.jobKey, set);
        if (jobId === null) {
          return { error: "Invalid job key" };
        }
        set.headers["cache-control"] = "no-store";
        server?.timeout(request, 0);
        if (!deps.service.maskCandidates) {
          set.status = 404;
          return { error: "No mask collection" };
        }
        const result = await deps.service.maskCandidates(jobId, person);
        if (!result.ok) {
          set.status =
            result.code === "missing"
              ? 404
              : result.code === "not_ready"
                ? 409
                : result.code === "unsupported"
                  ? 422
                  : 503;
          return result;
        }
        return {
          ...result.candidates,
          items: result.candidates.items.map((item) => ({
            ...item,
            url: ROUTES.MUSE.MEDIA_FILE.replace(":hash", item.hash),
          })),
        };
      },
      { detail: { operationId: "museGetMaskCandidates" } }
    )
    .get(
      ROUTES.MUSE.JOB_RESULT,
      async ({ params, query, set, request }) => {
        const person = requirePerson(request);
        const jobId = decodeOrBadRequest(params.jobKey, set);
        if (jobId === null) {
          return { error: "Invalid job key" };
        }
        const retry = query.retry === "1" || query.retry === "true";
        const outcome = await deps.service.result(jobId, { retry, person });
        const http = toHttpResult(outcome);
        set.status = http.status;
        if (http.kind === "blob") {
          const headers = {
            "Content-Type": http.mediaType,
            "Content-Length": String(http.byteLength),
            ...(http.mock ? { [LLM_MOCK_HEADER]: "1" } : {}),
          };
          set.headers = Object.assign(set.headers ?? {}, headers);
          // The request line is written when these headers go out; this
          // line says whether the body reached the client.
          const startedAt = performance.now();
          const body = observeStreamEnd(
            Readable.toWeb(createReadStream(http.path)),
            ({ bytes, outcome }) => {
              logEvent(
                outcome === "completed"
                  ? "INFO"
                  : outcome === "cancelled"
                    ? "WARNING"
                    : "ERROR",
                `result ${outcome} ${jobId}`,
                {
                  bytes,
                  totalBytes: http.byteLength,
                  durationMs: Math.round(performance.now() - startedAt),
                }
              );
            }
          );
          return new Response(body, { status: http.status, headers });
        }
        applyRetryAfter(set, http.retryAfter);
        return http.body;
      },
      {
        query: t.Object({
          retry: t.Optional(t.String()),
        }),
        detail: { operationId: "museGetJobResult" },
      }
    )
    .delete(
      ROUTES.MUSE.JOB,
      async ({ params, set, request }) => {
        const person = requirePerson(request);
        if (requiresMuseMutationUpgrade(deps.generation, request)) {
          set.status = 426;
          return { code: "client_upgrade_required" };
        }
        const jobId = decodeOrBadRequest(params.jobKey, set);
        if (jobId === null) {
          return { error: "Invalid job key" };
        }
        if (deps.linkedForOwner?.(person.id, jobId)) {
          set.status = 409;
          return { code: "generation_stop_required" };
        }
        const outcome = await deps.service.cancel(jobId, person);
        const http = toHttpCancel(outcome);
        set.status = http.status;
        applyRetryAfter(set, http.retryAfter);
        return http.body;
      },
      { detail: { operationId: "museDeleteJob" } }
    );
}

export { encodeJobKey };
