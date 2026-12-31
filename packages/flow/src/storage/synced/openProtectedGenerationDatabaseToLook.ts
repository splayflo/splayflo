import { openProtectedGenerationConnection } from "./openProtectedGenerationDatabase";
import {
  PROTECTED_GENERATION_DISCOVERY_MARKER,
  protectedGenerationDatabaseName,
  protectedGenerationDiscoveryKey,
} from "./protectedGenerationDatabaseName";
import type { OpenProtectedGenerationDatabaseToLookOptions } from "./protectedGenerationTypes";
import type { PersonDatabase } from "./types";

/** Looks only at this person's protected data without creating or upgrading it. */
export async function openProtectedGenerationDatabaseToLook({
  indexedDB,
  localStorage,
  personId,
}: OpenProtectedGenerationDatabaseToLookOptions): Promise<PersonDatabase | null> {
  const name = protectedGenerationDatabaseName(personId);
  const marker = localStorage.getItem(
    protectedGenerationDiscoveryKey(personId)
  );
  if (marker !== null && marker !== PROTECTED_GENERATION_DISCOVERY_MARKER) {
    throw new Error("Unreadable protected generation discovery marker");
  }
  if (
    marker === null &&
    typeof indexedDB.databases === "function" &&
    !(await indexedDB.databases()).some((database) => database.name === name)
  ) {
    return null;
  }
  // A probe without a marker also works on browsers without the listing API.
  return await openProtectedGenerationConnection(
    { indexedDB, personId },
    false
  );
}
