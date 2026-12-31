import type { MediaJobModality } from "@/nodes/llm/types";

/** Delay between observer checks after recoverable responses. */
export const OBSERVER_CHECK_DELAY_MS = 30_000;

/**
 * The node data keys each kind's job ledger is read from: `readImageBatch`
 * reads `imageBatch`; `readVideoBatch` reads `videoBatch`, else the legacy
 * `jobIds`, else `jobId`. A ledger write reads these keys from the canvas
 * document (sync spec §10).
 */
export const LEDGER_DATA_KEYS = {
  image: ["imageBatch"],
  video: ["videoBatch", "jobIds", "jobId"],
  model: ["modelBatch"],
  audio: ["audioBatch"],
} satisfies Record<MediaJobModality, readonly string[]>;

/**
 * In the synced kind, the driver writes its open batch at least this often
 * (sync spec §10, the heartbeat): every ledger write moves `drivenAt`, and a
 * heartbeat fills a longer gap, so another device never reads a live driver
 * as gone.
 */
export const DRIVER_HEARTBEAT_MS = 5 * 60_000;

/**
 * How long another device must see an open batch's `drivenAt` stay the same,
 * by its own clock and only while its stream is open and caught up, before it
 * offers "Take over" (sync spec §10). Longer than `DRIVER_HEARTBEAT_MS`, so a
 * live driver is never offered.
 */
export const TAKE_OVER_AFTER_MS = 10 * 60_000;

/**
 * The take-over clock counts its wait in ticks of at most this long, each
 * counting no more than its own length (sync spec §10): a device that slept,
 * whose stream still reads caught up until it notices the loss, counts at
 * most one tick of the sleep, and a tab whose timers the browser throttles
 * counts slower, never sooner.
 */
export const TAKE_OVER_TICK_MS = 60_000;
