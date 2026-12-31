/**
 * Text stream (`/api/llm/stream`): silence this long means the connection is
 * gone. The server writes a keep-alive line every 10 s, so a healthy stream
 * is never silent this long, even while the model thinks.
 */
export const STREAM_IDLE_MS = 30_000;

/** Auto-naming (`/api/llm/name`): no reply within this long. */
export const NAME_REQUEST_MS = 15_000;

/** A text run whose stream went silent fails with this. */
export const CONNECTION_LOST_ERROR = "Connection lost";

/**
 * How long each job request may go without progress before the adapter gives
 * up and reports `transport`, so the coordinator resends or retries it.
 */
export const JOB_DEADLINES = {
  /** The submit upload made no progress. */
  submitIdleMs: 10_000,
  /** The complete submit reply (XHR `load`) has not arrived after the last byte. */
  submitReplyMs: 10_000,
  /** A status check got no reply. */
  statusMs: 15_000,
  /** A cancel got no reply. */
  cancelMs: 15_000,
  /** A result download received no body bytes. */
  resultIdleMs: 20_000,
} satisfies Record<string, number>;
