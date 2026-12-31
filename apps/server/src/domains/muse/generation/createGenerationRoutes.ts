import { WORLD_HEADER } from "@splayflo/sync";
import {
  decodeGenerationAction,
  decodeGenerationPut,
  decodeGenerationStop,
  decodeJobKey,
  encodeJobKey,
  GENERATION_DIAGNOSTIC_HEADER,
  GENERATION_OPERATION_IDS,
  GENERATION_OUTBOX_HEADER,
  GENERATION_PATH,
  GENERATION_PROTOCOL,
  type GenerationDiagnostic,
  isGenerationUuid,
  MAX_REQUEST_BODY_BYTES,
  MODEL3D_REVISION_HEADER,
  MUSE_PROTOCOL_HEADER,
  SUNO_AUDIO_CAPABILITY,
  SUNO_AUDIO_HEADER,
} from "@splayflo/wire";
import { Elysia } from "elysia";
import { requirePerson } from "@/core/auth/requestPerson";
import { isRecord } from "@/types/typeguards/isRecord";
import {
  acceptGenerationBatch,
  type GenerationAdmissionDeps,
  lookupGenerationBatch,
} from "./acceptGenerationBatch";
import type { TextSnapshots } from "./createTextSnapshot";
import { targetOfBatch } from "./readGenerationBatchView";
import { readGenerationTextSnapshot } from "./readGenerationTextSnapshot";
import { readSunoHistoryTarget } from "./readSunoHistoryTarget";
import {
  type GenerationActionDeps,
  runGenerationAction,
} from "./runGenerationAction";
import {
  type GenerationStopDeps,
  stopGenerationBatch,
} from "./stopGenerationBatch";
import { isSunoGenerationOutput } from "./sunoRunAudio";

export type GenerationRouteDeps = GenerationAdmissionDeps &
  GenerationStopDeps &
  GenerationActionDeps & {
    textSnapshots?: TextSnapshots;
  };

const CODED_BATCH = `${GENERATION_PATH}/:batchKey`;

function reply(
  body: unknown,
  status: number,
  diagnostic?: GenerationDiagnostic,
  sunoAudio = false
): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(diagnostic ? { [GENERATION_DIAGNOSTIC_HEADER]: diagnostic } : {}),
      ...(sunoAudio ? { [SUNO_AUDIO_HEADER]: SUNO_AUDIO_CAPABILITY } : {}),
    },
  });
}

async function readCommandBody(
  request: Request,
  maxBytes = MAX_REQUEST_BODY_BYTES
) {
  const reader = request.body?.getReader();
  if (!reader) {
    return { status: 400, value: null };
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const parts: string[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) {
        break;
      }
      size += chunk.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { status: 413, value: null };
      }
      parts.push(decoder.decode(chunk.value, { stream: true }));
    }
    parts.push(decoder.decode());
    const value: unknown = JSON.parse(parts.join(""));
    return { status: 200, value };
  } catch {
    return { status: 400, value: null };
  } finally {
    reader.releaseLock();
  }
}

/** The global gate authenticates every resource. Only a new protocol-1
 * mutation in server mode proceeds to an explicit, bounded body read. */
export function createGenerationRoutes(deps?: GenerationRouteDeps) {
  const ownerFor = (request: Request) => ({
    personId: requirePerson(request).id,
    world: deps?.sync.world ?? "",
  });
  const worldMatches = (request: Request) =>
    request.headers.get(WORLD_HEADER) === deps?.sync.world;
  const worldMismatch = () =>
    reply({ code: "world_mismatch", world: deps?.sync.world }, 409);
  const missing = () => reply({ code: "missing" }, 404);
  const readsSuno = (request: Request) =>
    request.headers.get(SUNO_AUDIO_HEADER) === SUNO_AUDIO_CAPABILITY;
  const mutationMatches = (request: Request) => {
    const minimum = deps?.sync.generation?.minimumOutboxCapability;
    return (
      request.headers.get(MUSE_PROTOCOL_HEADER) ===
        String(GENERATION_PROTOCOL) &&
      (minimum === undefined ||
        request.headers.get(GENERATION_OUTBOX_HEADER) === minimum)
    );
  };
  const upgrade = () => reply({ code: "client_upgrade_required" }, 426);

  return new Elysia({ name: "muse-generation-routes" })
    .put(
      CODED_BATCH,
      async ({ request, params }) => {
        if (!deps) {
          return missing();
        }
        if (!worldMatches(request)) {
          return worldMismatch();
        }
        if (!mutationMatches(request)) {
          return upgrade();
        }
        const batchId = decodeJobKey(params.batchKey);
        if (!isGenerationUuid(batchId)) {
          return reply({ code: "invalid_request" }, 400);
        }
        const owner = ownerFor(request);
        const known = lookupGenerationBatch(deps, owner, batchId);
        if (known) {
          return reply(known.body, known.status, known.diagnostic);
        }
        if (deps.sync.generation?.mode !== "server") {
          return reply({ code: "client_upgrade_required" }, 426);
        }
        const body = await readCommandBody(request);
        const replay = lookupGenerationBatch(deps, owner, batchId);
        if (replay) {
          return reply(replay.body, replay.status, replay.diagnostic);
        }
        if (body.status !== 200) {
          return reply(
            {
              code:
                body.status === 413 ? "payload_too_large" : "invalid_request",
            },
            body.status
          );
        }
        if (
          isRecord(body.value) &&
          isGenerationUuid(body.value.firstAttemptStoreId) &&
          body.value.firstAttemptStoreId !== deps.sync.storeId
        ) {
          return reply({ code: "store_reset" }, 409);
        }
        const command = decodeGenerationPut(body.value);
        if (!command || command.batchId !== batchId) {
          return reply({ code: "invalid_request" }, 400);
        }
        const accepted = await acceptGenerationBatch(
          deps,
          owner,
          command,
          request.headers.get(MODEL3D_REVISION_HEADER),
          request.headers.get(SUNO_AUDIO_HEADER)
        );
        return reply(accepted.body, accepted.status, accepted.diagnostic);
      },
      {
        parse: "none",
        detail: { operationId: GENERATION_OPERATION_IDS.submit },
      }
    )
    .delete(
      CODED_BATCH,
      async ({ request, params }) => {
        if (!deps) {
          return missing();
        }
        if (!worldMatches(request)) {
          return worldMismatch();
        }
        if (!mutationMatches(request)) {
          return upgrade();
        }
        const batchId = decodeJobKey(params.batchKey);
        if (!isGenerationUuid(batchId)) {
          return reply({ code: "invalid_request" }, 400);
        }
        const owner = ownerFor(request);
        if (deps.sync.generation?.mode !== "server") {
          const known = deps.store.getBatch(owner, batchId);
          if (
            readsSuno(request) &&
            known?.status === "accepted" &&
            known.protocol === GENERATION_PROTOCOL &&
            deps.store
              .listRuns(owner, batchId)
              .some((run) => isSunoGenerationOutput(run.outputDecoder))
          ) {
            const stopped = stopGenerationBatch(deps, owner, batchId, null);
            return stopped ? reply(stopped, 200) : missing();
          }
          if (
            known?.status === "accepted" &&
            known.stopRequestedAt === null &&
            known.phase !== "finalized"
          ) {
            return upgrade();
          }
          const observation = lookupGenerationBatch(deps, owner, batchId);
          return observation
            ? reply(observation.body, observation.status)
            : upgrade();
        }
        if (deps.store.hasBatch(batchId)) {
          const stopped = stopGenerationBatch(deps, owner, batchId, null);
          return stopped ? reply(stopped, 200) : missing();
        }
        const body = await readCommandBody(request, 4096);
        const proposal = decodeGenerationStop(body.value);
        if (!(proposal || deps.store.hasBatch(batchId))) {
          return reply(
            {
              code:
                body.status === 413 ? "payload_too_large" : "invalid_request",
            },
            body.status === 413 ? 413 : 400
          );
        }
        const stopped = stopGenerationBatch(deps, owner, batchId, proposal);
        return stopped ? reply(stopped, 200) : missing();
      },
      { parse: "none", detail: { operationId: GENERATION_OPERATION_IDS.stop } }
    )
    .post(
      `${CODED_BATCH}/actions`,
      async ({ request, params }) => {
        if (!deps) {
          return missing();
        }
        if (!worldMatches(request)) {
          return worldMismatch();
        }
        if (!mutationMatches(request)) {
          return upgrade();
        }
        const batchId = decodeJobKey(params.batchKey);
        if (!isGenerationUuid(batchId)) {
          return reply({ code: "invalid_request" }, 400);
        }
        const owner = ownerFor(request);
        const batch = deps.store.getBatch(owner, batchId);
        if (!batch) {
          return missing();
        }
        const body = await readCommandBody(request, 4096);
        const command = decodeGenerationAction(body.value);
        if (!command) {
          return reply(
            {
              code:
                body.status === 413 ? "payload_too_large" : "invalid_request",
            },
            body.status === 413 ? 413 : 400
          );
        }
        if (deps.sync.generation?.mode !== "server") {
          const run = deps.store.getRun(owner, command.runId);
          if (
            !readsSuno(request) ||
            batch.status !== "accepted" ||
            batch.protocol !== GENERATION_PROTOCOL ||
            run?.batchId !== batchId ||
            !(
              isSunoGenerationOutput(run.outputDecoder) ||
              run.diagnostic === "suno_result_expired"
            )
          ) {
            const stored = deps.store.readAction(owner, {
              ...command,
              batchId,
            });
            return stored ? reply(stored, 200) : upgrade();
          }
        }
        const receipt = runGenerationAction(deps, owner, batchId, command);
        return receipt ? reply(receipt, 200) : missing();
      },
      {
        parse: "none",
        detail: { operationId: GENERATION_OPERATION_IDS.action },
      }
    )
    .get(
      CODED_BATCH,
      ({ request, params }) => {
        if (!deps) {
          return missing();
        }
        if (!worldMatches(request)) {
          return worldMismatch();
        }
        const batchId = decodeJobKey(params.batchKey);
        if (!isGenerationUuid(batchId)) {
          return missing();
        }
        const owner = ownerFor(request);
        const known = lookupGenerationBatch(deps, owner, batchId);
        return known
          ? reply(
              known.body,
              known.status,
              known.diagnostic,
              readsSuno(request) &&
                deps.store
                  .listRuns(owner, batchId)
                  .some(
                    (run) =>
                      isSunoGenerationOutput(run.outputDecoder) ||
                      run.diagnostic === "suno_result_expired"
                  )
            )
          : missing();
      },
      { detail: { operationId: GENERATION_OPERATION_IDS.read } }
    )
    .get(
      `${CODED_BATCH}/runs/:runKey/text`,
      ({ request, params }) => {
        if (!deps?.textSnapshots) {
          return missing();
        }
        if (!worldMatches(request)) {
          return worldMismatch();
        }
        const batchId = decodeJobKey(params.batchKey);
        const runId = decodeJobKey(params.runKey);
        if (!(isGenerationUuid(batchId) && runId)) {
          return missing();
        }
        const snapshot = readGenerationTextSnapshot(
          deps.store,
          deps.textSnapshots,
          ownerFor(request),
          batchId,
          runId
        );
        return snapshot ? reply(snapshot, 200) : missing();
      },
      { detail: { operationId: GENERATION_OPERATION_IDS.text } }
    )
    .get(
      GENERATION_PATH,
      ({ request }) => {
        if (!deps) {
          return missing();
        }
        if (!worldMatches(request)) {
          return worldMismatch();
        }
        const query = new URL(request.url).searchParams;
        const cursor = query.get("after");
        const after = cursor === null ? null : decodeJobKey(cursor);
        const limit = Number(query.get("limit") ?? 50);
        if (
          query.get("state") !== "attention" ||
          (cursor !== null && after === null) ||
          !Number.isSafeInteger(limit) ||
          limit < 1 ||
          limit > 100
        ) {
          return reply({ code: "invalid_request" }, 400);
        }
        const owner = ownerFor(request);
        const { entries, next } = deps.store.listAttention(
          owner,
          after,
          limit,
          (batchId, versionId) => {
            const batch = deps.store.getBatch(owner, batchId);
            if (!batch) {
              return "gone";
            }
            return deps.sync.core.mutateGeneration(owner.personId, (mutation) =>
              readSunoHistoryTarget(mutation, targetOfBatch(batch), versionId)
            ).value;
          },
          readsSuno(request)
        );
        return reply(
          { entries, next: next === null ? null : encodeJobKey(next) },
          200
        );
      },
      { detail: { operationId: GENERATION_OPERATION_IDS.attention } }
    );
}
