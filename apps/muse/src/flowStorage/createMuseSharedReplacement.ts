import { type SyncRemote, SyncRemoteError } from "@splayflo/flow";
import {
  CANVAS_REPLACEMENT_MAX_BYTES,
  CANVAS_REPLACEMENT_MAX_ROWS,
  type ExchangeMessage,
  encodeExchangeRequest,
  LIST_DOC_ID,
  parseDocId,
  parseSyncMessage,
  SYNC_REQUEST_MAX_BYTES,
} from "@splayflo/sync";
import { MUSE_GENERATION_STORE_HEADER } from "@splayflo/wire";
import {
  fetchJsonWithDeadline,
  type JsonReply,
} from "@/components/Flow/media/fetchJsonWithDeadline";
import type { bindAuthRequest } from "@/session/bindAuthRequest";
import { personHeaders } from "@/session/personHeaders";
import type { FetchFn } from "@/session/types";

type Auth = NonNullable<ReturnType<typeof bindAuthRequest>>;
type ReplacementRemote = NonNullable<SyncRemote["replaceSharedCanvas"]>;
type Result = Awaited<ReturnType<ReplacementRemote["commit"]>>;
type Status =
  | { kind: "pending"; received: ReadonlySet<number> }
  | { kind: "committed" | "cancelled" };

const ROOT = "/api/muse/agent/owner";
const DEADLINE_MS = 15_000;

function replacementPath(canvasId: string, replacementId: string): string {
  return `/canvases/${encodeURIComponent(canvasId)}/replacement/${encodeURIComponent(replacementId)}`;
}

function preflight(
  canvasId: string,
  rows: readonly ExchangeMessage[]
): "invalid_rows" | "size_limit" | null {
  if (rows.length === 0 || rows.length > CANVAS_REPLACEMENT_MAX_ROWS) {
    return "size_limit";
  }
  if (
    rows.at(-1)?.docId !== LIST_DOC_ID ||
    new Set(rows.map(({ docId }) => docId)).size !== rows.length
  ) {
    return "invalid_rows";
  }
  let total = 0;
  for (const row of rows) {
    const doc = parseDocId(row.docId);
    if (doc === null || (doc.kind !== "list" && doc.canvasId !== canvasId)) {
      return "invalid_rows";
    }
    try {
      const message = parseSyncMessage(row.message);
      if (message.type !== "update") {
        return "invalid_rows";
      }
      total += message.update.length;
    } catch {
      return "invalid_rows";
    }
    if (
      total > CANVAS_REPLACEMENT_MAX_BYTES ||
      encodeExchangeRequest([row]).length > SYNC_REQUEST_MAX_BYTES
    ) {
      return "size_limit";
    }
  }
  return null;
}

function readStatus(answer: JsonReply): Status | null {
  const value = answer.ok ? answer.payload : null;
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return null;
  }
  if (value.kind === "committed" || value.kind === "cancelled") {
    return { kind: value.kind };
  }
  if (
    value.kind === "pending" &&
    "received" in value &&
    Array.isArray(value.received)
  ) {
    const received = new Set<number>();
    for (const ordinal of value.received) {
      if (
        typeof ordinal !== "number" ||
        !Number.isSafeInteger(ordinal) ||
        ordinal < 0
      ) {
        return null;
      }
      received.add(ordinal);
    }
    return { kind: "pending", received };
  }
  return null;
}

function readRefusal(answer: JsonReply): Exclude<Result, "committed"> | null {
  if (answer.ok && answer.status === 413) {
    return "size_limit";
  }
  if (answer.ok && (answer.status === 400 || answer.status === 422)) {
    return "invalid_rows";
  }
  const value = answer.ok ? answer.payload : null;
  if (typeof value !== "object" || value === null || !("code" in value)) {
    return null;
  }
  const code = value.code;
  return code === "canvas_shared" ||
    code === "replacement_pending" ||
    code === "baseline_mismatch" ||
    code === "stale_replacement" ||
    code === "generation-active" ||
    code === "invalid_rows" ||
    code === "size_limit" ||
    code === "request_reused" ||
    code === "incomplete_replacement"
    ? code
    : null;
}

/** Reconciles missing replies with the same operation before retrying any row. */
export function createMuseSharedReplacement(deps: {
  base: string;
  fetchFn: FetchFn;
  personId: () => string | null;
  authenticate: (personId: string | null, signal: AbortSignal) => Auth;
}): ReplacementRemote {
  const sender = (storeId: string, signal: AbortSignal) => {
    const personId = deps.personId();
    const auth = deps.authenticate(personId, signal);
    return async (
      path: string,
      method: "GET" | "POST",
      body?: string | ArrayBuffer
    ) => {
      const answer = await fetchJsonWithDeadline({
        fetchFn: deps.fetchFn,
        url: `${deps.base}${ROOT}${path}`,
        deadlineMs: DEADLINE_MS,
        signal: auth.signal,
        unauthorizedAtHeaders: true,
        init: {
          method,
          credentials: "include",
          headers: {
            ...personHeaders(personId),
            [MUSE_GENERATION_STORE_HEADER]: storeId,
            ...(body === undefined
              ? {}
              : {
                  "content-type":
                    typeof body === "string"
                      ? "application/json"
                      : "application/octet-stream",
                }),
          },
          body,
        },
      });
      if (answer.ok) {
        auth.observe(answer.status);
      }
      return answer;
    };
  };
  const ambiguous = () =>
    new SyncRemoteError(
      "failed",
      "The replacement outcome is still unconfirmed. Retry the same import to check it."
    );
  return {
    async refusal({ storeId }, canvasId, signal) {
      const reply = await sender(storeId, signal)(
        `/canvases/${encodeURIComponent(canvasId)}`,
        "GET"
      );
      if (
        reply.ok &&
        reply.status === 200 &&
        typeof reply.payload === "object" &&
        reply.payload !== null &&
        "grants" in reply.payload &&
        Array.isArray(reply.payload.grants) &&
        reply.payload.grants.length > 0
      ) {
        return "shared";
      }
      return null;
    },
    async available({ storeId }, signal, recovery) {
      const reply = await sender(storeId, signal)(
        "/replacement-capability",
        "GET"
      );
      if (reply.ok && reply.status === 404) {
        return false;
      }
      if (
        reply.ok &&
        reply.status === 200 &&
        typeof reply.payload === "object" &&
        reply.payload !== null &&
        "protocol" in reply.payload &&
        reply.payload.protocol === 1
      ) {
        return (
          !recovery ||
          ("recovery" in reply.payload && reply.payload.recovery === true)
        );
      }
      throw new SyncRemoteError(
        "failed",
        "Could not check the server's canvas replacement protocol"
      );
    },
    preflight,
    async cancel({ storeId }, canvasId, replacementId, signal) {
      const send = sender(storeId, signal);
      const path = replacementPath(canvasId, replacementId);
      let state = readStatus(await send(`${path}/cancel`, "POST"));
      if (state === null || state.kind === "pending") {
        state = readStatus(await send(path, "GET"));
      }
      if (state?.kind === "cancelled" || state?.kind === "committed") {
        return state.kind;
      }
      throw ambiguous();
    },
    async commit(input, signal) {
      const invalid = preflight(input.canvasId, input.rows);
      if (invalid !== null) {
        return invalid;
      }
      const send = sender(input.storeId, signal);
      const path = replacementPath(input.canvasId, input.replacementId);
      const reconcile = async (reply: JsonReply) => {
        const answer = readStatus(reply) ?? readRefusal(reply);
        if (answer !== null) {
          return answer;
        }
        return readStatus(await send(path, "GET"));
      };
      const started = await reconcile(
        await send(
          `${path}/begin`,
          "POST",
          JSON.stringify({
            expectedRows: input.rows.length,
            baseManifest: input.baseManifest,
            recoveryManifest: input.recoveryManifest,
          })
        )
      );
      if (started === null) {
        throw ambiguous();
      }
      if (typeof started === "string") {
        return started;
      }
      if (started.kind !== "pending") {
        return started.kind === "committed" ? "committed" : "stale_replacement";
      }
      for (let first = 0; first < input.rows.length; ) {
        if (started.received.has(first)) {
          first += 1;
          continue;
        }
        let last = first + 1;
        let bytes = encodeExchangeRequest(input.rows.slice(first, last));
        while (
          last < input.rows.length &&
          last - first < 24 &&
          !started.received.has(last)
        ) {
          const next = encodeExchangeRequest(input.rows.slice(first, last + 1));
          if (next.length > SYNC_REQUEST_MAX_BYTES) {
            break;
          }
          last += 1;
          bytes = next;
        }
        const staged = await reconcile(
          await send(
            `${path}/stage/${first}`,
            "POST",
            Uint8Array.from(bytes).buffer
          )
        );
        if (typeof staged === "string") {
          return staged;
        }
        if (staged?.kind === "committed") {
          return "committed";
        }
        if (staged?.kind === "cancelled") {
          return "stale_replacement";
        }
        if (staged?.kind !== "pending" || !staged.received.has(last - 1)) {
          throw ambiguous();
        }
        first = last;
      }
      const finished = await reconcile(await send(`${path}/commit`, "POST"));
      if (typeof finished === "string") {
        return finished;
      }
      if (finished?.kind === "committed") {
        return "committed";
      }
      if (finished?.kind === "cancelled") {
        return "stale_replacement";
      }
      throw ambiguous();
    },
  };
}
