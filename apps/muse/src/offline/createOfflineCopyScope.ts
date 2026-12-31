import type { SyncStatus } from "@splayflo/flow";
import type { ReadableAtom } from "nanostores";
import type { OfflinePreparationDeps } from "./prepareOfflineAdmission";

type Scope = NonNullable<SyncStatus["announcedScope"]>;

function announcedScope(status: SyncStatus | undefined): Scope | null {
  if (
    status?.listKnown &&
    status.world.kind === "ok" &&
    status.announcedScope?.world === status.world.name
  ) {
    return status.announcedScope;
  }
  return null;
}

function sameScope(left: Scope | null, right: Scope | null): boolean {
  return left?.world === right?.world && left?.storeId === right?.storeId;
}

/** Use the stream's scope to fence readiness, and the saved copy as the durable proof. */
export function createOfflineCopyScope(
  status: ReadableAtom<SyncStatus>,
  readSavedCopy: OfflinePreparationDeps["readLocalCopyScope"]
) {
  const expected = () => announcedScope(status.get());
  return {
    canCheck: () => expected() !== null,
    async read(personId: string, signal: AbortSignal): Promise<Scope | null> {
      const before = expected();
      if (!before || signal.aborted) {
        return null;
      }
      const saved = await readSavedCopy(personId, signal);
      return !signal.aborted &&
        sameScope(before, expected()) &&
        sameScope(before, saved)
        ? saved
        : null;
    },
    watch(invalidate: () => void, recheck: () => void): () => void {
      return status.listen((current, previous) => {
        if (!sameScope(announcedScope(current), announcedScope(previous))) {
          invalidate();
          recheck();
        } else if (current.caughtUp && !previous?.caughtUp) {
          // The normal catch-up has finished writing the store ID to disk.
          recheck();
        }
      });
    },
  };
}
