import type { PromptRecoveryTarget } from "@splayflo/flow";
import { MUSE_GENERATION_STORE_HEADER } from "@splayflo/wire";
import { API_BASE } from "@/components/Flow/apiBase";
import { fetchJsonWithDeadline } from "@/components/Flow/media/fetchJsonWithDeadline";
import {
  bindAuthRequest,
  type RequestAuthentication,
} from "@/session/bindAuthRequest";
import { personHeaders } from "@/session/personHeaders";
import type { PromptRecoveryChoice } from "./promptRecovery/promptRecoveryTypes";
import {
  readPromptChanges,
  readPromptResolution,
} from "./promptRecovery/readPromptRecoveryReply";
import {
  readActivity,
  readActivityEntry,
  readCanvasAccess,
  readConnectionRevoke,
  readGrantDecision,
  readUndo,
} from "./readAgentOwnerReply";
import type {
  AgentActivityCursor,
  AgentCard,
  AgentGrantRequest,
  AgentOutcome,
} from "./types";

const ROOT = "/api/muse/agent/owner";
const DEADLINE_MS = 15_000;

export function createAgentOwnerApi({
  personId,
  storeId,
  session,
  fetchFn = (url, init) => fetch(url, init),
  base = API_BASE,
}: {
  personId: string;
  storeId: string | null;
  session: RequestAuthentication;
  fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
  base?: string;
}) {
  const request = async <T>(
    path: string,
    read: (payload: unknown) => T | null,
    options: { signal?: AbortSignal; body?: unknown; sameOrigin?: boolean } = {}
  ): Promise<AgentOutcome<T>> => {
    if (storeId === null) {
      return { kind: "refused", code: "sync_unavailable" };
    }
    const auth = bindAuthRequest(
      session,
      options.signal ?? new AbortController().signal,
      personId
    );
    if (auth === null || auth.signal.aborted) {
      return { kind: "refused", code: "sign_in" };
    }
    const reply = await fetchJsonWithDeadline({
      fetchFn,
      url: `${base}${ROOT}${path}`,
      init: {
        cache: "no-store",
        credentials: "include",
        ...(options.sameOrigin
          ? {
              mode: "same-origin",
              redirect: "error",
              referrerPolicy: "strict-origin",
            }
          : {}),
        headers: {
          ...personHeaders(personId),
          [MUSE_GENERATION_STORE_HEADER]: storeId,
          ...(options.body === undefined
            ? {}
            : { "Content-Type": "application/json" }),
        },
        ...(options.body === undefined
          ? { method: "GET" }
          : { method: "POST", body: JSON.stringify(options.body) }),
      },
      deadlineMs: DEADLINE_MS,
      signal: auth.signal,
      unauthorizedAtHeaders: true,
    });
    if (!reply.ok) {
      return { kind: "ambiguous" };
    }
    auth.observe(reply.status);
    if (reply.status === 401) {
      return { kind: "refused", code: "sign_in" };
    }
    const payload = reply.payload;
    if (auth.signal.aborted || reply.status >= 500) {
      return { kind: "ambiguous" };
    }
    if (
      typeof payload === "object" &&
      payload !== null &&
      "code" in payload &&
      typeof payload.code === "string" &&
      (reply.status >= 400 || ("kind" in payload && payload.kind === "refused"))
    ) {
      return {
        kind: "refused",
        code: payload.code,
        ...("nodeId" in payload && typeof payload.nodeId === "string"
          ? { nodeId: payload.nodeId }
          : {}),
      };
    }
    if (reply.status === 404) {
      return { kind: "refused", code: "unavailable" };
    }
    if (reply.status === 400 || reply.status === 422) {
      return { kind: "refused", code: "invalid_request" };
    }
    const value = reply.status === 200 ? read(payload) : null;
    return value === null ? { kind: "ambiguous" } : { kind: "ok", value };
  };
  const canvas = (id: string) => `/canvases/${encodeURIComponent(id)}`;
  const connection = (id: string) => `/connections/${encodeURIComponent(id)}`;

  return {
    canvas: (id: string, signal?: AbortSignal) =>
      request(
        canvas(id),
        (payload) => {
          const access = readCanvasAccess(payload);
          return access?.canvasId === id && access.storeId === storeId
            ? access
            : null;
        },
        { signal }
      ),
    setGrant: (canvasId: string, body: AgentGrantRequest) =>
      request(`${canvas(canvasId)}/grants`, readGrantDecision, { body }),
    grantDecision: (canvasId: string, requestId: string) =>
      request(
        `${canvas(canvasId)}/management/${encodeURIComponent(requestId)}`,
        readGrantDecision
      ),
    enableLibrary: (connectionId: string) =>
      request(
        `${connection(connectionId)}/library`,
        (value) =>
          typeof value === "object" &&
          value !== null &&
          "kind" in value &&
          value.kind === "library_enabled"
            ? true
            : null,
        { body: { libraryAccess: true }, sameOrigin: true }
      ),
    renameConnection: (connectionId: string, label: string) =>
      request(
        `${connection(connectionId)}/rename`,
        (value) =>
          typeof value === "object" &&
          value !== null &&
          "id" in value &&
          value.id === connectionId &&
          "label" in value &&
          value.label === label
            ? { id: value.id, label: value.label }
            : null,
        { body: { label }, sameOrigin: true }
      ),
    revokeConnection: (connectionId: string, requestId: string) =>
      request(`${connection(connectionId)}/revoke`, readConnectionRevoke, {
        body: { requestId },
      }),
    connectionDecision: (connectionId: string, requestId: string) =>
      request(
        `${connection(connectionId)}/management/${encodeURIComponent(requestId)}`,
        readConnectionRevoke
      ),
    activity: (
      canvasId: string,
      signal?: AbortSignal,
      before?: AgentActivityCursor
    ) => {
      const query =
        before === undefined
          ? ""
          : `?${new URLSearchParams({
              beforeAt: String(before.at),
              beforeChangeId: before.changeId,
            })}`;
      return request(`${canvas(canvasId)}/activity${query}`, readActivity, {
        signal,
      });
    },
    activityEntry: (canvasId: string, changeId: string, signal?: AbortSignal) =>
      request(
        `${canvas(canvasId)}/activity/${encodeURIComponent(changeId)}`,
        (payload) => {
          const entry = readActivityEntry(payload);
          return entry?.changeId === changeId ? entry : null;
        },
        { signal }
      ),
    promptChanges: (
      canvasId: string,
      target: PromptRecoveryTarget,
      signal: AbortSignal
    ) => {
      const { id, incarnation } = target.node;
      const query = new URLSearchParams({
        nodeId: id,
        field: target.field,
        client: String(incarnation.client),
        clock: String(incarnation.clock),
      });
      return request(
        `${canvas(canvasId)}/prompt-changes?${query}`,
        readPromptChanges,
        { signal }
      );
    },
    resolvePrompt: (
      canvasId: string,
      choice: PromptRecoveryChoice,
      signal: AbortSignal
    ) =>
      request(`${canvas(canvasId)}/prompt-recovery`, readPromptResolution, {
        body: choice,
        signal,
      }),
    undo: (
      canvasId: string,
      changeId: string,
      removing: readonly AgentCard[]
    ) =>
      request(
        `${canvas(canvasId)}/activity/${encodeURIComponent(changeId)}/undo`,
        readUndo,
        { body: { removing } }
      ),
  };
}

export type AgentOwnerApi = ReturnType<typeof createAgentOwnerApi>;
