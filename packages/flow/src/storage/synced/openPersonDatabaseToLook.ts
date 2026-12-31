import { openSyncDatabaseToLook } from "./openSyncDatabaseToLook";
import { readSyncRegistry } from "./readSyncRegistry";
import { syncDatabaseName } from "./syncDatabaseName";
import type { OpenPersonDatabaseToLookOptions, PersonDatabase } from "./types";

/**
 * Whether `indexedDB.databases()` lists the database; false, logged, on a
 * browser without it (old Firefox). One that rejects rejects: a failed read
 * is not "no such database".
 */
async function isListed(indexedDB: IDBFactory, name: string): Promise<boolean> {
  if (typeof indexedDB.databases !== "function") {
    console.warn(
      "flow: this browser cannot list its databases; a look finds only the databases the sync registry names"
    );
    return false;
  }
  return (await indexedDB.databases()).some(
    (database) => database.name === name
  );
}

/**
 * A read-only look at a person's database (sync spec §6: `pendingFor`). It
 * answers null, opening nothing, unless the registry says the database
 * exists or `indexedDB.databases()` lists it, whatever the registry's entry
 * says (a registry that lost the entry: an unreadable one is overwritten by
 * the next change); without `databases()`, the registry alone (logged). A
 * `databases()` that rejects, asked when the registry does not say the
 * database exists, rejects the look, opening nothing. An open that
 * would create it (the database was deleted meanwhile) is aborted in
 * `upgradeneeded` and answers null, so a look never creates or recreates a
 * database. On `versionchange` it closes, with nothing else: only the
 * person's own tab reloads. It writes nothing to the registry
 * (`openSyncDatabaseToLook`).
 */
export async function openPersonDatabaseToLook({
  indexedDB,
  localStorage,
  personId,
}: OpenPersonDatabaseToLookOptions): Promise<PersonDatabase | null> {
  const name = syncDatabaseName(personId);
  if (
    readSyncRegistry(localStorage).get(personId)?.hasDatabase !== true &&
    !(await isListed(indexedDB, name))
  ) {
    return null;
  }
  return await openSyncDatabaseToLook(indexedDB, name);
}
