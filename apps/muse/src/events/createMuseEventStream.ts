import {
  isRecord,
  type JobChangeMark,
  type JobConnectionState,
  nextPollDelayMs,
  type SyncStreamEvent,
} from "@splayflo/flow";
import type { AgentActivityEvent } from "@splayflo/wire";
import { isGenerationId } from "@/components/Flow/generation/generationResourceReplies";
import { createIdleWatch } from "@/components/Flow/llm/createIdleWatch";
import { STREAM_IDLE_MS } from "@/components/Flow/media/constants";
import { personHeaders } from "@/session/personHeaders";
import type { AuthAttempt } from "@/session/types";
import { readAgentActivityEvent } from "./readAgentActivityEvent";
import { readGenerationEvent } from "./readGenerationEvent";
import { readServerSentEvents } from "./readServerSentEvents";
import { readSyncEvent } from "./readSyncEvent";
import type {
  MuseEventStream,
  MuseEventStreamDeps,
  MuseGenerationOpen,
  MuseGenerationStreamEvent,
} from "./types";

type Waiter = {
  jobId: string;
  mark: JobChangeMark;
  wake: () => void;
  onConnection?: (state: JobConnectionState) => void;
};

type OpenEvent = Extract<SyncStreamEvent, { type: "open" }>;

/** One `listen` call: an entry of its own, so one function listening twice is two listeners. */
type Listening = { listener: (event: SyncStreamEvent) => void };
type ListeningActivity = { listener: (event: AgentActivityEvent) => void };

function abortError(): DOMException {
  return new DOMException("The wait was stopped.", "AbortError");
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** The job a `job` event names; null for an event with no data or bad data. */
function readJobId(data: string): string | null {
  try {
    const value: unknown = JSON.parse(data);
    return isRecord(value) && typeof value.jobId === "string"
      ? value.jobId
      : null;
  } catch {
    return null;
  }
}

/**
 * This tab's one event stream (sync spec §12, row 19): the job rings the
 * generative adapter's runs wait on, and the sync events the sync remote
 * listens to. Building it reads and opens nothing; its first `listen`, mark
 * or wait starts it, and it connects once the session is signed in, then
 * stays open while the page lives: `open` on a mark or a wait changes
 * nothing. Silence for 30 s, an ended body or a network error means a dead
 * line: every connection that ends sends `lost`, the drop and each failed
 * reconnect attempt alike, and it reconnects with the backoff. Every new
 * `open` wakes every wait, which then re-reads its job (the catch-up), and
 * reaches the sync listeners as the open's world and store id.
 */
export function createMuseEventStream(
  deps: MuseEventStreamDeps
): MuseEventStream {
  const idleMs = deps.idleMs ?? STREAM_IDLE_MS;
  const backoffMs = deps.backoffMs ?? nextPollDelayMs;
  const life = deps.signal ?? new AbortController().signal;
  // Called bare, never as `deps.fetchFn(…)`: the browser's own `fetch` throws
  // "Illegal invocation" when `this` is anything but the window.
  const { fetchFn } = deps;
  const counts = new Map<string, number>();
  let opens = 0;
  const waiters = new Set<Waiter>();
  let started = false;
  let connection: JobConnectionState = "ok";
  // Whether this streak of failed connects has been reported; an `open`
  // ends the streak.
  let failureReported = false;
  const listening = new Set<Listening>();
  const activityListeners = new Set<ListeningActivity>();
  /** Sync events not yet handed over, in order, each with the listeners it is for. */
  const deliveries: { event: SyncStreamEvent; to: Listening[] }[] = [];
  let draining = false;
  /** The open of the connection that is up, for a listener that joins it; null while none is. */
  let currentOpen: OpenEvent | null = null;
  let currentConnection: AbortController | null = null;
  const generationListeners = new Set<
    (event: MuseGenerationStreamEvent) => void
  >();
  let generationOpen: {
    scope: MuseGenerationOpen;
    close: AbortController;
  } | null = null;

  const deliverGeneration = (
    event: MuseGenerationStreamEvent,
    to = [...generationListeners]
  ) => {
    if (to.length === 0) {
      return;
    }
    queueMicrotask(() => {
      if (
        event.type !== "lost" &&
        (generationOpen?.scope !== event.scope ||
          event.scope.signal.aborted ||
          deps.session.tabPersonId() !== event.scope.personId)
      ) {
        return;
      }
      for (const listener of to) {
        if (generationListeners.has(listener)) {
          try {
            listener(event);
          } catch {
            console.warn("muse: a generation event listener threw");
          }
        }
      }
    });
  };

  const invalidateGeneration = () => {
    const previous = generationOpen;
    generationOpen = null;
    if (previous !== null) {
      previous.close.abort();
      deliverGeneration({ type: "lost", scope: previous.scope });
    }
  };

  const drain = (): void => {
    for (
      let next = deliveries.shift();
      next !== undefined;
      next = deliveries.shift()
    ) {
      for (const entry of next.to) {
        if (!listening.has(entry)) {
          continue;
        }
        try {
          entry.listener(next.event);
        } catch (error) {
          console.warn("muse: a sync event listener threw", error);
        }
      }
    }
    draining = false;
  };

  /**
   * Hands `event` to the listeners `to` names (every listener now, by
   * default) in a later turn, in the order events were handed over: a
   * listener never runs inside the call that caused its event.
   */
  const deliver = (
    event: SyncStreamEvent,
    to: Listening[] = [...listening]
  ): void => {
    if (to.length === 0) {
      return;
    }
    deliveries.push({ event, to });
    if (!draining) {
      draining = true;
      queueMicrotask(drain);
    }
  };

  /**
   * A connect or read that threw. Every one counts as a dead stream and is
   * retried, so without this a programming error (such as calling the
   * browser's fetch with the wrong `this`) left a run on "Reconnecting…"
   * with nothing in the console. Once per streak, not on every retry. An
   * answer such as a restart's 503 is not thrown and is not reported.
   */
  const reportFailure = (cause: unknown): void => {
    if (failureReported) {
      return;
    }
    failureReported = true;
    console.warn("muse: event stream failed; reconnecting", cause);
  };

  const markOf = (jobId: string): JobChangeMark => ({
    job: counts.get(jobId) ?? 0,
    opens,
  });

  const wake = (): void => {
    for (const waiter of [...waiters]) {
      if (
        (counts.get(waiter.jobId) ?? 0) > waiter.mark.job ||
        opens > waiter.mark.opens
      ) {
        waiters.delete(waiter);
        waiter.wake();
      }
    }
  };

  const setConnection = (state: JobConnectionState): void => {
    if (connection === state) {
      return;
    }
    connection = state;
    for (const waiter of waiters) {
      waiter.onConnection?.(state);
    }
  };

  async function connectOnce(
    attempt?: AuthAttempt
  ): Promise<"opened" | "dead" | "signed-out"> {
    const idle = createIdleWatch(idleMs);
    // Ends this connection however the attempt ends, so a refusal's or a
    // wrong answer's body is never left open beside the next connection.
    const drop = new AbortController();
    currentConnection = drop;
    const personId = deps.session.tabPersonId();
    const connectionSignal = AbortSignal.any([
      life,
      idle.signal,
      drop.signal,
      ...(attempt ? [attempt.signal] : []),
    ]);
    let opened = false;
    let storeId: string | null = null;
    try {
      const response = await fetchFn(deps.url, {
        credentials: "include",
        headers: personHeaders(personId),
        // The stream's end and silence both end a stuck read by aborting
        // the request, which fails the body under the reader.
        signal: connectionSignal,
      });
      if (response.status === 401) {
        if (attempt !== undefined) {
          deps.session.reportAuthLoss?.(attempt);
        }
        return "signed-out";
      }
      if (attempt?.signal.aborted) {
        return "dead";
      }
      const type = response.headers.get("Content-Type") ?? "";
      if (
        !response.ok ||
        response.body === null ||
        !type.startsWith("text/event-stream")
      ) {
        return "dead";
      }
      // Through the idle watch, so keep-alive comments restart the countdown
      // although the reader dispatches nothing for them.
      for await (const event of readServerSentEvents(
        idle.watch(response.body)
      )) {
        if (event.event === "job") {
          const jobId = readJobId(event.data);
          if (jobId !== null) {
            counts.set(jobId, (counts.get(jobId) ?? 0) + 1);
            wake();
          }
          continue;
        }
        if (event.event === "open") {
          invalidateGeneration();
          storeId = null;
          opened = true;
          failureReported = false;
          opens += 1;
          setConnection("ok");
          wake();
        }
        const activity = readAgentActivityEvent(event);
        if (activity !== null) {
          if (activity === "malformed") {
            console.warn("muse: a malformed agent Activity event was skipped");
          } else if (personId !== null && activity.storeId === storeId) {
            const to = [...activityListeners];
            queueMicrotask(() => {
              if (
                connectionSignal.aborted ||
                deps.session.tabPersonId() !== personId ||
                activity.storeId !== storeId
              ) {
                return;
              }
              for (const entry of to) {
                if (activityListeners.has(entry)) {
                  try {
                    entry.listener(activity);
                  } catch {
                    console.warn("muse: an agent Activity listener threw");
                  }
                }
              }
            });
          }
          continue;
        }
        const generation = readGenerationEvent(event);
        if (generation !== null) {
          const scope = generationOpen?.scope;
          if (generation !== "malformed" && scope?.generation !== undefined) {
            deliverGeneration({ ...generation, scope });
          }
          continue;
        }
        const sync = readSyncEvent(event);
        if (sync === "malformed") {
          console.warn("muse: a malformed sync event was skipped", event.event);
        } else if (sync !== null) {
          if (sync.type === "open") {
            currentOpen = sync;
            storeId = sync.storeId;
          }
          deliver(sync);
          if (
            sync.type === "open" &&
            personId !== null &&
            (isGenerationId(sync.storeId) || sync.unsupportedGeneration)
          ) {
            const close = new AbortController();
            const scope = {
              ...sync,
              personId,
              signal: AbortSignal.any([
                life,
                idle.signal,
                drop.signal,
                close.signal,
              ]),
            };
            generationOpen = { scope, close };
            deliverGeneration({ type: "open", scope });
          }
        }
      }
      // The body ended. Safari reports a dropped chunked response this way
      // (WebKit bug 265331), so an end is never normal.
      return opened ? "opened" : "dead";
    } catch (cause) {
      // The stream's end and a connect that got no headers before the
      // silence deadline both abort the request: an AbortError is not a
      // failure to report.
      if (
        !(
          life.aborted ||
          drop.signal.aborted ||
          (cause instanceof Error && cause.name === "AbortError")
        )
      ) {
        reportFailure(cause);
      }
      return opened ? "opened" : "dead";
    } finally {
      currentConnection = null;
      invalidateGeneration();
      idle.stop();
      drop.abort();
    }
  }

  async function run(): Promise<void> {
    await deps.session.whenSignedIn();
    let attempt = 0;
    while (!life.aborted) {
      const authority = deps.session.captureAuthAttempt?.();
      if (authority === null) {
        await deps.session.waitForSignIn(life, null);
        continue;
      }
      const outcome = await connectOnce(authority);
      if (life.aborted) {
        return;
      }
      currentOpen = null;
      deliver({ type: "lost" });
      setConnection("reconnecting");
      if (outcome === "signed-out") {
        await deps.session.waitForSignIn(life, authority);
        attempt = 0;
        continue;
      }
      if (outcome === "opened") {
        attempt = 0;
      }
      await sleep(backoffMs(attempt), life);
      attempt += 1;
    }
  }

  const start = (): void => {
    if (started) {
      return;
    }
    started = true;
    // Rejects only once the stream's signal ended a wait.
    run().catch(() => undefined);
  };

  return {
    changeMark(jobId) {
      start();
      return markOf(jobId);
    },
    waitForChange(jobId, mark, options) {
      start();
      if (options.signal.aborted) {
        return Promise.reject(abortError());
      }
      return new Promise<void>((resolve, reject) => {
        const waiter: Waiter = {
          jobId,
          mark,
          wake: () => {
            options.signal.removeEventListener("abort", onAbort);
            resolve();
          },
          ...(options.onConnection === undefined
            ? {}
            : { onConnection: options.onConnection }),
        };
        const onAbort = (): void => {
          waiters.delete(waiter);
          reject(abortError());
        };
        options.signal.addEventListener("abort", onAbort, { once: true });
        waiters.add(waiter);
        if (connection === "reconnecting") {
          options.onConnection?.("reconnecting");
        }
        wake();
      });
    },
    listen(listener) {
      const entry: Listening = { listener };
      listening.add(entry);
      if (currentOpen !== null) {
        deliver(currentOpen, [entry]);
      }
      start();
      return () => {
        listening.delete(entry);
      };
    },
    listenGeneration(listener) {
      generationListeners.add(listener);
      if (generationOpen !== null) {
        deliverGeneration({ type: "open", scope: generationOpen.scope }, [
          listener,
        ]);
      }
      start();
      return () => {
        generationListeners.delete(listener);
      };
    },
    listenAgentActivity(listener) {
      const entry: ListeningActivity = { listener };
      activityListeners.add(entry);
      start();
      return () => {
        activityListeners.delete(entry);
      };
    },
    reconnect() {
      currentOpen = null;
      invalidateGeneration();
      currentConnection?.abort();
    },
  };
}
