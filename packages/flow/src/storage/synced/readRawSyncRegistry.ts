import { isRecord } from "@/utils/isRecord";
import { SYNC_PEOPLE_KEY } from "./constants";

function readStoredText(storage: Storage): string | null {
  try {
    return storage.getItem(SYNC_PEOPLE_KEY);
  } catch (error) {
    console.warn("flow: the sync registry could not be read", error);
    return null;
  }
}

/**
 * What `localStorage` `flow:sync-people:v1` holds, person by person, as
 * stored: each value exactly as parsed, whether this build can read it as an
 * entry or not (sync spec §6). `updateSyncPerson` writes these back, so an
 * entry from another build, or with a field this build does not know, comes
 * through a rewrite unchanged. A registry that is not an object, or cannot be
 * read at all, reads as empty and is logged. Never throws.
 */
export function readRawSyncRegistry(storage: Storage): Map<string, unknown> {
  const raw = new Map<string, unknown>();
  const text = readStoredText(storage);
  if (text === null) {
    return raw;
  }

  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch (error) {
    console.warn(
      "flow: the sync registry is unreadable; reading it as empty",
      error
    );
    return raw;
  }
  if (!isRecord(stored)) {
    console.warn("flow: the sync registry is unreadable; reading it as empty");
    return raw;
  }
  for (const [personId, value] of Object.entries(stored)) {
    raw.set(personId, value);
  }
  return raw;
}
