import { openProtectedGenerationDatabaseToLook } from "./openProtectedGenerationDatabaseToLook";
import {
  PROTECTED_GENERATION_STORES,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import type { OpenProtectedGenerationDatabaseToLookOptions } from "./protectedGenerationTypes";

const { commands, migration } = PROTECTED_GENERATION_STORES;

/** Local-only accounting across worlds, with no generation payload in the result. */
export async function readProtectedGenerationSummary(
  input: OpenProtectedGenerationDatabaseToLookOptions
) {
  const identities = new Set<string>();
  const references = new Set<string>();
  const database = await openProtectedGenerationDatabaseToLook(input);
  if (database === null) {
    return { identities, references };
  }
  try {
    const tx = database.db.transaction([commands, migration]);
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () =>
        reject(
          tx.error ?? new Error("Protected generation accounting aborted")
        );
    });
    const scope = { personId: input.personId };
    const [queued, evidence] = await Promise.all([
      protectedGenerationStore(tx, commands, scope).getAll(),
      protectedGenerationStore(tx, migration, scope).getAll(),
      committed,
    ]);
    for (const row of queued) {
      const key =
        row.operation === "action"
          ? [row.world, row.batchId, row.action.commandId]
          : [row.world, row.batchId];
      identities.add(JSON.stringify(key));
      for (const id of row.assetIds) {
        // Keep ordinary bytes too, including when a protected copy was unavailable.
        references.add(id);
      }
    }
    for (const row of evidence) {
      if (row.status === "complete") {
        continue;
      }
      const key =
        row.commandId === undefined
          ? [row.world, row.batchId]
          : [row.world, row.batchId, row.commandId];
      identities.add(JSON.stringify(key));
      for (const command of row.conflictingCommands ?? []) {
        for (const id of command.assetIds) {
          references.add(id);
        }
      }
      for (const id of row.missingInputIds ?? []) {
        references.add(id);
      }
    }
    return { identities, references };
  } finally {
    database.close();
  }
}
