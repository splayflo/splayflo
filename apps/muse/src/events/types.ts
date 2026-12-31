import type {
  JobChangeMark,
  JobWaitOptions,
  SyncStreamEvent,
} from "@splayflo/flow";
import type { AgentActivityEvent, GenerationCapability } from "@splayflo/wire";
import type { FetchFn, SessionPort } from "@/session/types";
import type { GenerationDoorbell } from "./readGenerationEvent";

export type MuseSyncOpen = Extract<SyncStreamEvent, { type: "open" }> & {
  generation?: GenerationCapability;
  /** The server advertised a capability that this client could not verify. */
  unsupportedGeneration?: true;
};

export type MuseGenerationOpen = MuseSyncOpen & {
  personId: string;
  signal: AbortSignal;
};

export type MuseGenerationStreamEvent =
  | { type: "open" | "lost"; scope: MuseGenerationOpen }
  | (GenerationDoorbell & { scope: MuseGenerationOpen });

/** The job rings the generative adapter's runs and notices wait on. */
export type JobEventStream = {
  /** What this tab has heard about the job so far. `open` changes nothing: the stream is open whenever the tab is signed in. */
  changeMark(jobId: string, options: { open: boolean }): JobChangeMark;
  /** Resolves on a ring for the job, or a fresh stream, after `mark`; rejects on `signal`. */
  waitForChange(
    jobId: string,
    mark: JobChangeMark,
    options: JobWaitOptions
  ): Promise<void>;
};

/**
 * The tab's one event stream (sync spec §12): the job rings, and the sync
 * events the sync remote passes on.
 */
export type MuseEventStream = JobEventStream & {
  /**
   * The sync events, in order, each in a later turn than the call that
   * caused it: `open` (a listener that joins an open stream hears that open
   * first), `update`, `changed`, `deleted`, `removed`, and `lost` for every
   * connection that ends, the drop and each failed reconnect attempt alike.
   * Answers what stops listening; the stream stays open.
   */
  listen(listener: (event: SyncStreamEvent) => void): () => void;
  listenGeneration(
    listener: (event: MuseGenerationStreamEvent) => void
  ): () => void;
  /** Committed owner Activity changes on the current signed-in stream. */
  listenAgentActivity(
    listener: (event: AgentActivityEvent) => void
  ): () => void;
  /** Replace the current connection after session re-verification. */
  reconnect(): void;
};

/** What the stream reads from the session, only inside its functions. */
export type MuseEventStreamSession = Pick<
  SessionPort,
  "tabPersonId" | "waitForSignIn" | "captureAuthAttempt" | "reportAuthLoss"
> & {
  /** Resolves once the tab has a signed-in person; the stream connects only then. */
  whenSignedIn(): Promise<unknown>;
};

export type MuseEventStreamDeps = {
  fetchFn: FetchFn;
  url: string;
  session: MuseEventStreamSession;
  /** Silence this long drops the connection; `STREAM_IDLE_MS` by default. */
  idleMs?: number;
  /** The wait before reconnect attempt `attempt`; `nextPollDelayMs` by default. */
  backoffMs?: (attempt: number) => number;
  /** Ends the stream for good (tests). The tab's stream lives as long as its page. */
  signal?: AbortSignal;
};
