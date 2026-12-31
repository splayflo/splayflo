import { isRecord } from "@splayflo/flow";
import { PERSON_STORAGE_KEY } from "./constants";
import type { StoredPerson } from "./types";

/**
 * The last person signed in on this browser (`muse:person`), or null when
 * none is recorded, the record is unreadable, or storage refuses access (a
 * private window, blocked site data).
 */
export function readStoredPerson(
  getStorage: () => Storage = () => window.localStorage
): StoredPerson | null {
  try {
    const raw = getStorage().getItem(PERSON_STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      isRecord(parsed) &&
      typeof parsed.id === "string" &&
      parsed.id !== "" &&
      typeof parsed.email === "string"
    ) {
      return { id: parsed.id, email: parsed.email };
    }
    return null;
  } catch {
    return null;
  }
}
