import {
  decodeExchangeReply,
  type ExchangeReply,
  encodeExchangeRequest,
  encodeSharedCanvasOrigins,
  type OfflineMark,
} from "@splayflo/sync";
import { SyncRemoteError } from "@/storage/errors";
import { planSyncRequests } from "./planSyncRequests";
import type {
  RequestReport,
  SendMessage,
  SyncRemote,
  SyncRequestPriority,
  SyncRequestQueue,
} from "./types";

/** One `send`: its parts' replies as they arrive, and how it ends. */
type PendingSend = {
  signal: AbortSignal;
  priority: SyncRequestPriority;
  /** The send's owed copies (versions spec §2): reported on each of its requests. */
  owed: boolean;
  replies: (ExchangeReply[] | undefined)[];
  answered: number;
  settled: boolean;
  resolve: (replies: ExchangeReply[]) => void;
  reject: (error: unknown) => void;
  /** Takes the send's abort listener off the caller's signal, so a long-lived signal keeps no reply alive. */
  release: () => void;
};

/** One request of a send, waiting its turn. */
type QueuedRequest = {
  send: PendingSend;
  part: number;
  messages: SendMessage[];
};

/**
 * The tab's exchange requests, one at a time (sync spec §8, "Request
 * limits"). A `send` is split by `planSyncRequests`; its requests wait in one
 * list, a loader's ahead of every normal one that has not started (and after
 * the loaders already waiting), never ahead of the one in flight. The first
 * failing request of a send rejects that send alone, and the rest of its
 * requests are skipped when their turn comes; other sends go on. A send that
 * settles takes its abort listener off the caller's signal.
 *
 * A marked request (its messages carry `offline`) reads `offlineMark()` when
 * it leaves and passes it to the remote; with no `offlineMark` the send
 * rejects and the request never leaves. Every request that left reports once
 * it settles, through `onSettled` (see `RequestReport`); a request skipped
 * because its send already failed, or whose mark could not be read, left
 * nothing and reports nothing.
 */
export function createSyncRequestQueue(options: {
  remote: SyncRemote;
  world: string;
  offlineMark?: () => OfflineMark;
  onSettled?: (report: RequestReport) => void;
}): SyncRequestQueue {
  const { remote, world, offlineMark, onSettled } = options;
  const neverAborted = new AbortController().signal;
  const waiting: QueuedRequest[] = [];
  let running = false;

  function fail(send: PendingSend, error: unknown): void {
    if (send.settled) {
      return;
    }
    send.settled = true;
    send.release();
    send.reject(error);
  }

  /** The mark a marked request leaves with: read now, so a mint since the plan is seen. */
  function readMark(offline: boolean): OfflineMark | undefined {
    if (!offline) {
      return undefined;
    }
    if (offlineMark === undefined) {
      throw new Error("a marked request needs the queue's offlineMark");
    }
    return offlineMark();
  }

  /** The reply of one request, decoded and checked against the messages it answers. */
  function checkedReplies(
    body: Uint8Array,
    messages: readonly SendMessage[]
  ): ExchangeReply[] {
    let replies: ExchangeReply[];
    try {
      replies = decodeExchangeReply(body);
    } catch (error) {
      throw new SyncRemoteError(
        "failed",
        error instanceof Error ? error.message : "malformed exchange reply"
      );
    }
    if (replies.length !== messages.length) {
      throw new SyncRemoteError("failed", "the reply misses a message");
    }
    if (
      replies.some((reply, index) => reply.docId !== messages[index]?.docId)
    ) {
      throw new SyncRemoteError("failed", "the reply names other documents");
    }
    return replies;
  }

  async function run(request: QueuedRequest): Promise<void> {
    const { send, part, messages } = request;
    if (send.settled) {
      return;
    }
    const offline = messages[0]?.offline === true;
    let mark: OfflineMark | undefined;
    try {
      mark = readMark(offline);
    } catch (error) {
      fail(send, error);
      return;
    }
    let replies: ExchangeReply[] | null = null;
    let failure: unknown;
    let status: number | null;
    try {
      const origins = encodeSharedCanvasOrigins(messages);
      const body = await remote.exchange(
        world,
        encodeExchangeRequest(messages),
        send.signal,
        mark,
        ...(origins === undefined ? [] : [origins])
      );
      replies = checkedReplies(body, messages);
      status = 200;
    } catch (error) {
      failure = error;
      status = error instanceof SyncRemoteError ? error.status : null;
    }
    if (replies === null) {
      fail(send, failure);
    } else if (!send.settled) {
      send.replies[part] = replies;
      send.answered++;
      if (send.answered === send.replies.length) {
        send.settled = true;
        send.release();
        send.resolve(send.replies.flatMap((answered) => answered ?? []));
      }
    }
    // The send is settled before this runs. An observer that throws is logged and ignored, so the queue goes on to its next request.
    try {
      onSettled?.({
        docIds: [...new Set(messages.map((message) => message.docId))],
        offline,
        reconnectId: mark?.reconnectId ?? null,
        status,
        owed: send.owed,
      });
    } catch (error) {
      console.warn("flow: the request queue's onSettled threw", error);
    }
  }

  async function pump(): Promise<void> {
    if (running) {
      return;
    }
    running = true;
    try {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        await run(next);
      }
    } finally {
      running = false;
    }
  }

  function send(
    messages: readonly SendMessage[],
    sendOptions: { priority: SyncRequestPriority; owed?: boolean },
    signal?: AbortSignal
  ): Promise<ExchangeReply[]> {
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    const plan = planSyncRequests(messages);
    if (plan.length === 0) {
      return Promise.resolve([]);
    }
    return new Promise<ExchangeReply[]>((resolve, reject) => {
      const pending: PendingSend = {
        signal: signal ?? neverAborted,
        priority: sendOptions.priority,
        owed: sendOptions.owed === true,
        replies: plan.map(() => undefined),
        answered: 0,
        settled: false,
        resolve,
        reject,
        release: () => undefined,
      };
      if (signal !== undefined) {
        const onAbort = () => {
          fail(pending, signal.reason);
        };
        signal.addEventListener("abort", onAbort, { once: true });
        pending.release = () => {
          signal.removeEventListener("abort", onAbort);
        };
      }
      const requests = plan.map(
        (group, part) =>
          ({ send: pending, part, messages: group }) satisfies QueuedRequest
      );
      let at = waiting.length;
      if (sendOptions.priority === "loader") {
        at =
          waiting.findLastIndex((entry) => entry.send.priority === "loader") +
          1;
      }
      waiting.splice(at, 0, ...requests);
      pump();
    });
  }

  return { send };
}
