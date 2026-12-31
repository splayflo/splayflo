import { withWebLock } from "@/storage/local/withWebLock";
import type { LockManagerLike } from "@/storage/types";
import { isRecord } from "@/utils/isRecord";
import {
  EMPTY_SYNC_PERSON,
  SYNC_PEOPLE_KEY,
  SYNC_PEOPLE_LOCK,
} from "./constants";
import { parseSyncPersonEntry } from "./parseSyncPersonEntry";
import { readRawSyncRegistry } from "./readRawSyncRegistry";
import type { SyncPersonEntry } from "./types";

/** The entry for a person the registry knows nothing of, as a copy `change` may alter. */
function emptyEntry(): SyncPersonEntry {
  return { ...EMPTY_SYNC_PERSON, legacySkipped: [] };
}

/** The fields of a stored value that no `SyncPersonEntry` has: a newer build's. */
function unknownFields(stored: unknown): Record<string, unknown> {
  if (!isRecord(stored)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(stored).filter(
      ([name]) => !Object.hasOwn(EMPTY_SYNC_PERSON, name)
    )
  );
}

function holdsNothing(entry: SyncPersonEntry): boolean {
  return (
    !(entry.hasDatabase || entry.notMine || entry.forgetting) &&
    entry.legacySkipped.length === 0 &&
    entry.signingOut === null
  );
}

/**
 * Changes one person's registry entry (sync spec §6): under the Web Lock
 * `flow:sync-people` it reads the registry, hands `change` the person's
 * entry (the empty one for a person it knows nothing of), writes what
 * `change` answers, and answers it, so two tabs never lose each other's
 * fields. Everything else stays as stored: every other person's entry is
 * written back unchanged, one this build cannot read included, and the
 * changed person's entry keeps the fields this build does not know (a newer
 * build's), so a rewrite never loses what it could not read. Without Web
 * Locks, or when the lock request is refused, it goes on unlocked: a lost
 * field is accepted. An entry with nothing left in it is dropped, unless it
 * carries a field this build does not know; one that keeps only `notMine` or
 * `legacySkipped` is kept, since
 * the entry outlives the database. A refused write, or a `change` that
 * throws, rejects and writes nothing: the caller decides.
 */
export function updateSyncPerson(
  storage: Storage,
  locks: LockManagerLike | null,
  personId: string,
  change: (entry: SyncPersonEntry) => SyncPersonEntry
): Promise<SyncPersonEntry> {
  return withWebLock(locks, SYNC_PEOPLE_LOCK, () => {
    const stored = readRawSyncRegistry(storage);
    const before = stored.get(personId);
    const entry = change(parseSyncPersonEntry(before) ?? emptyEntry());

    const others = unknownFields(before);
    if (holdsNothing(entry) && Object.keys(others).length === 0) {
      stored.delete(personId);
    } else {
      stored.set(personId, { ...others, ...entry });
    }
    storage.setItem(
      SYNC_PEOPLE_KEY,
      JSON.stringify(Object.fromEntries(stored))
    );
    return entry;
  });
}
