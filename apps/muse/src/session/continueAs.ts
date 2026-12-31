import type { LeaveResult, StoredPerson } from "./types";
import { writeStoredPerson } from "./writeStoredPerson";

type ContinueAsArgs = {
  person: StoredPerson;
  getStorage: () => Storage;
  /** Makes the pending canvas saves and says if one failed (`storage.idle`). */
  idle: () => Promise<{ failed: boolean }>;
  /** Leave without the wait: the person chose "Leave anyway". */
  skipSave?: boolean;
  reload: () => void;
};

/**
 * "Continue as" on the person-changed screen: makes the canvas saves,
 * records the new person as this browser's, and reloads, so the tab loads
 * as them and their saved runs resume under them. Without the reload the
 * tab would keep sending the old person and loop between `person_changed`
 * and this screen. A canvas save that failed is "unsaved": nothing is
 * recorded until the person leaves anyway.
 */
export async function continueAs({
  person,
  getStorage,
  idle,
  skipSave = false,
  reload,
}: ContinueAsArgs): Promise<LeaveResult> {
  if (!skipSave && (await idle()).failed) {
    return "unsaved";
  }
  writeStoredPerson(person, getStorage);
  reload();
  return "left";
}
