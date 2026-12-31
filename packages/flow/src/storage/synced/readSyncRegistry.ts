import { parseSyncPersonEntry } from "./parseSyncPersonEntry";
import { readRawSyncRegistry } from "./readRawSyncRegistry";
import type { SyncPersonEntry } from "./types";

/**
 * Everything `localStorage` `flow:sync-people:v1` says (sync spec §6), by
 * person id. A registry that is not an object, or cannot be read at all,
 * reads as empty and is logged; one entry that is malformed reads as no
 * entry for that person, and the others stand. Never throws. A change goes
 * through `updateSyncPerson`, which holds the registry's Web Lock.
 */
export function readSyncRegistry(
  storage: Storage
): ReadonlyMap<string, SyncPersonEntry> {
  const registry = new Map<string, SyncPersonEntry>();
  for (const [personId, value] of readRawSyncRegistry(storage)) {
    const entry = parseSyncPersonEntry(value);
    if (entry === null) {
      console.warn(
        `flow: the sync registry's entry for ${personId} is malformed; reading it as none`
      );
      continue;
    }
    registry.set(personId, entry);
  }
  return registry;
}
