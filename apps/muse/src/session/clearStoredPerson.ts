import { PERSON_STORAGE_KEY } from "./constants";
import { readStoredPerson } from "./readStoredPerson";

/**
 * Removes the record of the person signed in on this browser
 * (`muse:person`) when it names `personId`: once a sign-out has deleted
 * this browser's copy of them (sync spec row 15: a shared browser keeps
 * nothing of the person), the next person to sign in here is not told
 * "This browser was last used by …". A record naming someone else is kept.
 * A storage that refuses access changes nothing.
 */
export function clearStoredPerson(
  personId: string,
  getStorage: () => Storage = () => window.localStorage
): void {
  if (readStoredPerson(getStorage)?.id !== personId) {
    return;
  }
  try {
    getStorage().removeItem(PERSON_STORAGE_KEY);
  } catch {
    // Storage is blocked; the next page's check compares again.
  }
}
