import {
  type GenerationCommandRemote,
  type GenerationCommandSession,
  isRecord,
  type MediaRemote,
  MediaRemoteError,
  type StorageTimers,
  type SyncedFlowStorage,
  SyncRemoteError,
  sha256Blob,
} from "@splayflo/flow";
import { WORLD_HEADER } from "@splayflo/sync";
import {
  decodeGenerationAck,
  encodeJobKey,
  GENERATION_OUTBOX_CAPABILITY,
  GENERATION_OUTBOX_HEADER,
  GENERATION_PATH,
  type GenerationAck,
  type GenerationCapability,
  type GenerationDiagnostic,
  isGenerationDiagnostic,
  MEDIA_MISSING_MAX_HASHES,
  MODEL3D_CREATION_REVISION,
  MODEL3D_REVISION_HEADER,
  MUSE_PROTOCOL_HEADER,
  SUNO_AUDIO_CAPABILITY,
  SUNO_AUDIO_HEADER,
} from "@splayflo/wire";
import { API_BASE } from "@/components/Flow/apiBase";
import {
  fetchJsonWithDeadline,
  type JsonReply,
} from "@/components/Flow/media/fetchJsonWithDeadline";
import {
  bindAuthRequest,
  type RequestAuthentication,
} from "@/session/bindAuthRequest";
import { personHeaders } from "@/session/personHeaders";
import type { FetchFn } from "@/session/types";
import {
  hasGenerationFields,
  isGenerationActionReceipt,
  isGenerationAttentionPage,
  isGenerationTextSnapshot,
} from "./generationResourceReplies";

type ReadBatch = NonNullable<GenerationCommandRemote["read"]>;
type SendCommand = GenerationCommandRemote["send"];
type PrepareCommand = NonNullable<GenerationCommandRemote["prepare"]>;
type RequestScope = Omit<Parameters<ReadBatch>[0], "batchId"> & {
  model3dCreationRevision?: typeof MODEL3D_CREATION_REVISION;
};
type Failure = Exclude<Awaited<ReturnType<SendCommand>>, { kind: "reply" }>;
type Block = Extract<Failure, { kind: "blocked" }>["diagnostic"];
type Reply<Value> =
  | {
      kind: "reply";
      value: Value;
      diagnostic?: GenerationDiagnostic;
      sunoAudio?: true;
    }
  | Failure;
type Access = {
  protocol: 0 | 1;
  signal: AbortSignal;
  outboxCapability?: GenerationCapability["minimumOutboxCapability"];
  sunoRead?: true;
};

const REPLY_MS = 15_000;
const TARGET_SYNC_MS = 10_000;
const batchPath = (id: string) => `${GENERATION_PATH}/${encodeJobKey(id)}`;

function refusal(reply: JsonReply): Block | null {
  if (!reply.ok) {
    return null;
  }
  if (reply.status === 426) {
    return "upgrade_required";
  }
  if (reply.status === 409 && isRecord(reply.payload)) {
    const { code } = reply.payload;
    if (code === "world_mismatch" || code === "store_reset") {
      return code;
    }
  }
  return null;
}

function readAck(
  payload: unknown,
  status: number,
  request: Parameters<SendCommand>[0] | Parameters<ReadBatch>[0]
): GenerationAck | null {
  const ack = decodeGenerationAck(payload);
  if (ack === null || ack.batchId !== request.batchId) {
    return null;
  }
  if (!("operation" in request)) {
    return status === 200 && ack.status === "existing" ? ack : null;
  }
  switch (ack.status) {
    case "accepted":
      return request.operation === "submit" && status === 202 ? ack : null;
    case "existing":
    case "prevented":
      return status === 200 ? ack : null;
    case "refused":
      return status === 400 ||
        status === 403 ||
        status === 409 ||
        status === 422
        ? ack
        : null;
    default:
      return null;
  }
}

/** A fixed API address. Every operation rechecks the captured owner/open before and after I/O. */
export function createMuseGenerationAdapter(deps: {
  idle: () => Promise<{ failed: boolean }>;
  sendCanvas: (canvasId: string, deadlineMs: number) => Promise<boolean>;
  confirmTarget: SyncedFlowStorage["generation"]["confirmTarget"];
  timers: StorageTimers;
  readLocalMedia: (hash: string) => Promise<Blob | undefined>;
  readProtectedInput?: (input: {
    world: string;
    hash: string;
    command: Parameters<PrepareCommand>[0]["command"];
  }) => Promise<Blob | undefined>;
  mediaFor: (
    personId: string,
    world: string
  ) => Pick<MediaRemote, "missing" | "upload">;
  authentication?: () => RequestAuthentication;
  accessFor: (
    scope: GenerationCommandSession,
    write: boolean,
    sunoRecovery?: true
  ) => Access | null;
  onBlocked: (
    scope: GenerationCommandSession,
    diagnostic: Block,
    verification?: AbortSignal
  ) => void;
  fetchFn?: FetchFn;
}) {
  const fetchFn: FetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const retry = (diagnostic: string): Failure => ({
    kind: "retry",
    diagnostic,
  });

  async function json<Value>(
    request: RequestScope,
    path: string,
    method: "GET" | "PUT" | "DELETE" | "POST",
    read: (data: unknown, status: number) => Value | null,
    body?: unknown,
    observe = false,
    sunoRecovery?: true
  ): Promise<Reply<Value>> {
    const { session } = request;
    const write = !observe;
    const access = deps.accessFor(session, write, sunoRecovery);
    if (access === null || access.signal.aborted || request.signal.aborted) {
      return retry("scope_unavailable");
    }
    const { protocol, outboxCapability, sunoRead } = access;
    const auth = bindAuthRequest(
      deps.authentication?.(),
      AbortSignal.any([request.signal, access.signal]),
      session.personId
    );
    if (auth === null || auth.signal.aborted) {
      return retry("scope_unavailable");
    }
    const { signal } = auth;
    const response = await fetchJsonWithDeadline({
      fetchFn,
      url: `${API_BASE}${path}`,
      init: {
        method,
        credentials: "include",
        headers: {
          ...personHeaders(session.personId),
          [WORLD_HEADER]: session.world,
          [MUSE_PROTOCOL_HEADER]: String(protocol),
          ...(method !== "GET" && outboxCapability !== undefined
            ? {
                [GENERATION_OUTBOX_HEADER]: outboxCapability,
                [SUNO_AUDIO_HEADER]: SUNO_AUDIO_CAPABILITY,
              }
            : {}),
          ...(method === "GET" && sunoRead
            ? { [SUNO_AUDIO_HEADER]: SUNO_AUDIO_CAPABILITY }
            : {}),
          ...(method === "PUT" &&
          request.model3dCreationRevision === MODEL3D_CREATION_REVISION
            ? {
                [MODEL3D_REVISION_HEADER]: String(
                  request.model3dCreationRevision
                ),
              }
            : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      signal,
      deadlineMs: REPLY_MS,
      unauthorizedAtHeaders: deps.authentication !== undefined,
    });
    const current = deps.accessFor(session, write, sunoRecovery);
    if (
      signal.aborted ||
      current?.signal !== access.signal ||
      current.protocol !== protocol ||
      current.outboxCapability !== outboxCapability ||
      current.sunoRead !== sunoRead
    ) {
      return retry("scope_unavailable");
    }
    if (response.ok && response.status === 401) {
      auth.observe(response.status);
      if (observe) {
        deps.onBlocked(session, "authentication");
      }
      return { kind: "blocked", diagnostic: "authentication" };
    }
    const diagnostic = refusal(response);
    if (diagnostic !== null) {
      if (observe) {
        deps.onBlocked(session, diagnostic);
      }
      return { kind: "blocked", diagnostic };
    }
    if (!response.ok) {
      return retry("transport_error");
    }
    const value = read(response.payload, response.status);
    return value === null
      ? retry(
          response.status === 200 ? "invalid_reply" : `http_${response.status}`
        )
      : {
          kind: "reply",
          value,
          ...(sunoRead && response.sunoAudio ? { sunoAudio: true } : {}),
          ...(method === "GET" &&
          isGenerationDiagnostic(response.generationDiagnostic)
            ? { diagnostic: response.generationDiagnostic }
            : {}),
        };
  }

  const read = async (
    request: Parameters<ReadBatch>[0],
    observe: boolean
  ): Promise<Reply<GenerationAck> | { kind: "missing" }> => {
    const result = await json<GenerationAck | "missing">(
      request,
      batchPath(request.batchId),
      "GET",
      (data, status) =>
        status === 404 &&
        hasGenerationFields(data, ["code"]) &&
        data.code === "missing"
          ? "missing"
          : readAck(data, status, request),
      undefined,
      observe
    );
    if (result.kind !== "reply") {
      return result;
    }
    return result.value === "missing"
      ? { kind: "missing" }
      : { ...result, value: result.value };
  };

  function withinBarrier<T>(
    caller: AbortSignal,
    run: (signal: AbortSignal) => Promise<T>
  ): Promise<T | undefined> {
    const deadline = new AbortController();
    const stop = deps.timers.start(() => deadline.abort(), TARGET_SYNC_MS);
    const signal = AbortSignal.any([caller, deadline.signal]);
    let abort: () => void = () => undefined;
    const ended = new Promise<undefined>((resolve) => {
      abort = () => resolve(undefined);
      signal.addEventListener("abort", abort, { once: true });
    });
    return Promise.race([
      ended,
      signal.aborted ? undefined : run(signal),
    ]).finally(() => {
      stop();
      signal.removeEventListener("abort", abort);
    });
  }

  const send = (
    request: Parameters<SendCommand>[0],
    sunoRecovery?: true
  ): ReturnType<SendCommand> => {
    const path = batchPath(request.batchId);
    if (request.operation === "action") {
      const { commandId, runId, action } = request.body;
      return json(
        request,
        `${path}/actions`,
        "POST",
        (data, status) =>
          status === 200 &&
          isGenerationActionReceipt(data) &&
          data.batchId === request.batchId &&
          data.commandId === commandId &&
          data.runId === runId &&
          data.action === action
            ? data
            : null,
        request.body,
        false,
        sunoRecovery
      );
    }
    return json(
      request,
      path,
      request.operation === "submit" ? "PUT" : "DELETE",
      (data, status) => readAck(data, status, request),
      request.body,
      false,
      sunoRecovery
    );
  };

  const prepare: PrepareCommand = async ({
    session,
    signal: caller,
    command,
  }) => {
    const access = deps.accessFor(session, true);
    if (
      access === null ||
      access.signal.aborted ||
      caller.aborted ||
      command.personId !== session.personId ||
      command.world !== session.world
    ) {
      return retry("scope_unavailable");
    }
    const signal = AbortSignal.any([caller, access.signal]);
    const current = () => {
      const fresh = deps.accessFor(session, true);
      return (
        !signal.aborted &&
        fresh?.signal === access.signal &&
        fresh.protocol === access.protocol &&
        fresh.outboxCapability === access.outboxCapability
      );
    };
    try {
      const saved = await withinBarrier(
        signal,
        async () => !(await deps.idle()).failed
      );
      if (!(saved && current())) {
        return retry("target_not_saved");
      }
      const target = await withinBarrier(signal, async (targetSignal) => {
        if (
          !(await deps.sendCanvas(command.intent.canvasId, TARGET_SYNC_MS)) ||
          targetSignal.aborted ||
          !current()
        ) {
          return "unavailable";
        }
        return await deps.confirmTarget(command.intent, targetSignal);
      });
      if (target !== "current" || !current()) {
        return retry(
          current() &&
            access.outboxCapability === GENERATION_OUTBOX_CAPABILITY &&
            (target === "gone" ||
              (target === "missing" && command.firstAttempt !== null))
            ? "target_gone"
            : "target_not_synced"
        );
      }
      const media = deps.mediaFor(session.personId, session.world);
      for (
        let index = 0;
        index < command.assetIds.length;
        index += MEDIA_MISSING_MAX_HASHES
      ) {
        const hashes = command.assetIds.slice(
          index,
          index + MEDIA_MISSING_MAX_HASHES
        );
        const missing = await media.missing(hashes, signal);
        if (!current() || missing.some((hash) => !hashes.includes(hash))) {
          return retry("inputs_unavailable");
        }
        for (const hash of new Set(missing)) {
          const blob =
            access.outboxCapability === GENERATION_OUTBOX_CAPABILITY
              ? await deps.readProtectedInput?.({
                  world: session.world,
                  hash,
                  command,
                })
              : await deps.readLocalMedia(hash);
          if (!current()) {
            return retry("scope_unavailable");
          }
          if (blob === undefined) {
            return retry("input_not_saved");
          }
          const verified = (await sha256Blob(blob)) === hash;
          if (!current()) {
            return retry("scope_unavailable");
          }
          if (!verified) {
            return retry("input_not_saved");
          }
          if (
            (await media.upload(hash, blob, signal)) !== "stored" ||
            !current()
          ) {
            return retry("input_upload_failed");
          }
        }
      }
      return { kind: "ready" };
    } catch (error) {
      if (!current()) {
        return retry("scope_unavailable");
      }
      if (
        (error instanceof MediaRemoteError ||
          error instanceof SyncRemoteError) &&
        error.kind === "signed-out"
      ) {
        return { kind: "blocked", diagnostic: "authentication" };
      }
      if (error instanceof SyncRemoteError && error.kind === "world-mismatch") {
        return { kind: "blocked", diagnostic: "world_mismatch" };
      }
      return retry("prerequisites_unavailable");
    }
  };

  return {
    remote: {
      read: (request) => read(request, false),
      send: (request) => send(request),
      prepare,
      onParked: deps.onBlocked,
    } satisfies GenerationCommandRemote,
    read: (request: Parameters<ReadBatch>[0]) => read(request, true),
    sendSunoRecovery: (
      request: Exclude<Parameters<SendCommand>[0], { operation: "submit" }>
    ) => send(request, true),
    attention: (request: RequestScope & { after?: string; limit?: number }) => {
      const query = new URLSearchParams({ state: "attention" });
      if (request.after !== undefined) {
        query.set("after", request.after);
      }
      if (request.limit !== undefined) {
        query.set("limit", String(request.limit));
      }
      return json(
        request,
        `${GENERATION_PATH}?${query}`,
        "GET",
        (data, status) =>
          status === 200 && isGenerationAttentionPage(data) ? data : null,
        undefined,
        true
      );
    },
    text: (request: Parameters<ReadBatch>[0] & { runId: string }) =>
      json(
        request,
        `${batchPath(request.batchId)}/runs/${encodeJobKey(request.runId)}/text`,
        "GET",
        (data, status) =>
          status === 200 &&
          isGenerationTextSnapshot(data) &&
          data.batchId === request.batchId &&
          data.runId === request.runId
            ? data
            : null,
        undefined,
        true
      ),
  };
}
