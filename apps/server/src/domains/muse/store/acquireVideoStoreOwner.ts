import type { Database } from "bun:sqlite";

export type AcquireOwnerResult =
  | { ok: true; token: string }
  | { ok: false; reason: "live_owner"; pid: number };

export type AcquireOwnerOptions = {
  pid: number;
  token: string;
  now: () => number;
  isPidLive: (pid: number) => boolean;
};

type OwnerRow = { token: string; pid: number };

/**
 * `bootToken != current` proves only that another process wrote a row, not that
 * it died. One `BEGIN IMMEDIATE` transaction takes the write lock before
 * reading, so two stale breakers serialize and the loser observes the winner's
 * live PID — this is what eliminates unlink/link ABA. PID reuse may
 * conservatively refuse startup, but can never permit concurrent recovery.
 *
 * A row holding the caller's own pid is stale, not live: no other process can
 * have that pid. `bun --watch` restarts by replacing the program in place under
 * the same pid, without awaiting the async SIGTERM shutdown that releases the
 * row, so the previous program's row always outlives it.
 */
export function acquireVideoStoreOwner(
  sqlite: Database,
  options: AcquireOwnerOptions
): AcquireOwnerResult {
  const select = sqlite.query<OwnerRow, []>(
    "SELECT token, pid FROM video_store_owner WHERE singleton = 1"
  );
  const claim = sqlite.prepare(
    `INSERT INTO video_store_owner (singleton, token, pid, createdAt)
     VALUES (1, ?, ?, ?)
     ON CONFLICT(singleton) DO UPDATE SET token = excluded.token,
       pid = excluded.pid, createdAt = excluded.createdAt`
  );

  const run = sqlite.transaction((): AcquireOwnerResult => {
    const existing = select.get();
    if (
      existing !== null &&
      existing.pid !== options.pid &&
      options.isPidLive(existing.pid)
    ) {
      return { ok: false, reason: "live_owner", pid: existing.pid };
    }
    claim.run(options.token, options.pid, options.now());
    return { ok: true, token: options.token };
  });

  return run.immediate();
}
