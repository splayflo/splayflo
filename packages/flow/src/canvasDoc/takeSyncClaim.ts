import type { ReadableAtom } from "nanostores";
import { abortableSleep } from "@/nodes/llm/abortableSleep";
import type { SyncStatus } from "@/storage/synced/types";
import { isSyncClaim } from "@/utils/isSyncClaim";
import { SYNC_CLAIM_SETTLE_MS } from "./constants";
import type { SyncClaim } from "./syncClaim";

export type TakeSyncClaimInput = {
  /** The content's `fingerprintText`. */
  key: string;
  /** `storage.deviceId()`. */
  deviceId: string;
  /** `storage.sync.$status`: nothing is judged while `catchingUp`. */
  status: ReadableAtom<Pick<SyncStatus, "catchingUp">>;
  /** The claim as the document holds it (`useCanvasDoc().dataValue`), never the store, which can lag a queued remote patch. */
  read: () => unknown;
  /** Writes the claim through the store, as the write it guards is made (owner only). */
  write: (claim: SyncClaim) => void;
  /** Ends every wait; an aborted claim answers false. */
  signal: AbortSignal;
};

/** Resolves once no catch-up runs, or the signal aborts. */
function whileCatchingUp(
  status: TakeSyncClaimInput["status"],
  signal: AbortSignal
): Promise<void> {
  if (signal.aborted || !status.get().catchingUp) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const done = () => {
      stop();
      signal.removeEventListener("abort", done);
      resolve();
    };
    const stop = status.listen((value) => {
      if (!value.catchingUp) {
        done();
      }
    });
    signal.addEventListener("abort", done, { once: true });
  });
}

/**
 * Whether this device acts on new content, in the synced kind (sync spec §9,
 * "Claims: one device names, one device imports"). It waits while a catch-up
 * runs, so the claims made while the device was away are read first; at any
 * other time (offline, copy-only, a world mismatch) it judges at once. Content
 * whose claim already holds `key` was claimed (by another device, or on an
 * earlier page): false, with nothing written. Otherwise it writes
 * a unique attempt, waits `SYNC_CLAIM_SETTLE_MS`, and answers whether the
 * claim still reads its own: two tabs claiming at once both write, the
 * merge keeps one value, and one acts. False once `signal` aborts; a caller
 * that must tell an abort from a skip checks the signal.
 */
export async function takeSyncClaim(
  input: TakeSyncClaimInput
): Promise<boolean> {
  const { key, deviceId, signal } = input;
  await whileCatchingUp(input.status, signal);
  if (signal.aborted) {
    return false;
  }
  const before = input.read();
  if (isSyncClaim(before) && before.key === key) {
    return false;
  }
  const attemptId = crypto.randomUUID();
  input.write({ key, deviceId, attemptId });
  await abortableSleep(SYNC_CLAIM_SETTLE_MS, signal);
  if (signal.aborted) {
    return false;
  }
  const after = input.read();
  return (
    isSyncClaim(after) &&
    after.key === key &&
    after.deviceId === deviceId &&
    after.attemptId === attemptId
  );
}
