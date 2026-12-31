import { PERSON_STORAGE_KEY } from "./constants";
import type { StoredPerson } from "./types";

/**
 * Records the person signed in on this browser (`muse:person`). A storage
 * that refuses the write keeps what it had: the next load records again.
 */
export function writeStoredPerson(
  person: StoredPerson,
  getStorage: () => Storage = () => window.localStorage
): void {
  try {
    getStorage().setItem(
      PERSON_STORAGE_KEY,
      JSON.stringify({ id: person.id, email: person.email })
    );
  } catch {
    // Storage is full or blocked; nothing else here depends on the record.
  }
}
