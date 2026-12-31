import { promisifyRequest } from "idb-keyval";
import type { LockManagerLike } from "@/storage/types";
import {
  SYNC_GENERATION_COMMAND_KEY,
  SYNC_GENERATION_RECEIPT_KEY,
  SYNC_GENERATION_STORE,
  SYNC_GENERATION_UNCERTAINTY_KEY,
  SYNC_META_STORE,
} from "./constants";
import { fingerprintSignOutValue } from "./fingerprintSignOutState";
import { inSyncTransaction } from "./inSyncTransaction";
import { isProtectedGenerationDiagnostic } from "./isProtectedGenerationDiagnostic";
import {
  compactGenerationMigration,
  fingerprintLegacyMigrationReceipt,
} from "./migrateGenerationOutbox";
import { protectedGenerationLockName } from "./protectedGenerationLockName";
import {
  inProtectedGenerationTransaction,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import type {
  ProtectedGenerationCommand,
  ProtectedGenerationMigration,
  ProtectedGenerationScope,
} from "./protectedGenerationTypes";
import {
  legacyGenerationStores,
  serializeLegacyGenerationValue,
} from "./readLegacyGenerationSources";
import { releaseProtectedGenerationInputs } from "./releaseProtectedGenerationInputs";
import { syncDatabaseName } from "./syncDatabaseName";

export type ProtectedDiagnosticSelection = {
  batchId: string;
  commandId?: string;
  command: ProtectedGenerationCommand | null;
  stage: ProtectedGenerationMigration | null;
};

async function discardMatchingLegacySource(
  db: IDBDatabase,
  key: readonly string[],
  stage: ProtectedGenerationMigration | null,
  canEdit: () => boolean,
  register: (tx: IDBTransaction) => void
): Promise<boolean> {
  const stores = legacyGenerationStores(db);
  const preview = stores.includes(SYNC_GENERATION_STORE);
  if (stage !== null && stage.hasPreviewStore !== preview) {
    return false;
  }
  return await inSyncTransaction(
    db,
    stores,
    async (tx) => {
      register(tx);
      if (tx.durability !== "strict") {
        throw new Error("Strict local generation discard is unavailable");
      }
      const commandLocations = [
        {
          layout: SYNC_META_STORE,
          key: [SYNC_GENERATION_COMMAND_KEY, ...key],
          mayDelete: true,
        },
        {
          layout: SYNC_META_STORE,
          key: [SYNC_GENERATION_UNCERTAINTY_KEY, ...key],
          mayDelete: true,
        },
        {
          layout: SYNC_META_STORE,
          key: [SYNC_GENERATION_RECEIPT_KEY, ...key],
          mayDelete: false,
        },
        ...(preview
          ? [{ layout: SYNC_GENERATION_STORE, key: [...key], mayDelete: true }]
          : []),
      ];
      const found = await Promise.all(
        commandLocations.map(async (location) => {
          const store = tx.objectStore(location.layout);
          const cursor = await promisifyRequest(store.openCursor(location.key));
          const recorded = stage?.sources.find(
            ({ layout, key: sourceKey }) =>
              layout === location.layout &&
              sourceKey.length === location.key.length &&
              sourceKey.every((part, index) => part === location.key[index])
          );
          return {
            cursor,
            mayDelete: location.mayDelete,
            matching:
              cursor === null ||
              (!location.mayDelete && stage === null) ||
              serializeLegacyGenerationValue(cursor.value) ===
                recorded?.serialized,
          };
        })
      );
      if (!canEdit() || found.some(({ matching }) => !matching)) {
        return false;
      }
      for (const { cursor, mayDelete } of found) {
        if (cursor !== null && mayDelete) {
          await promisifyRequest(cursor.delete());
        }
      }
      if (!canEdit()) {
        throw new Error("Generation ownership changed during local discard");
      }
      return true;
    },
    { durability: "strict" }
  );
}

/** After the owner observes the original batch, discard precisely the shown local copy. */
export async function discardProtectedGenerationDiagnostic({
  db,
  legacyDb,
  locks,
  scope,
  expected,
  signal,
  authorized,
}: {
  db: IDBDatabase;
  legacyDb: IDBDatabase | null;
  locks: LockManagerLike | null;
  scope: ProtectedGenerationScope;
  expected: ProtectedDiagnosticSelection;
  signal: AbortSignal;
  authorized: () => boolean;
}): Promise<boolean> {
  const canEdit = () => !signal.aborted && authorized();
  if (
    locks === null ||
    !canEdit() ||
    (legacyDb !== null && legacyDb.name !== syncDatabaseName(scope.personId)) ||
    (expected.command === null && expected.stage === null)
  ) {
    return false;
  }
  const key =
    expected.commandId === undefined
      ? [scope.world, expected.batchId]
      : [scope.world, expected.batchId, expected.commandId];
  const evidence = serializeLegacyGenerationValue([
    expected.command,
    expected.stage,
  ]);
  const select = async (tx: IDBTransaction) => {
    const commands = protectedGenerationStore(tx, "commands", scope);
    const migration = protectedGenerationStore(tx, "migration", scope);
    const [command, storedStage] = await Promise.all([
      commands.get(key),
      migration.get(key),
    ]);
    const stage = storedStage?.status === "complete" ? null : storedStage;
    const discardable =
      stage !== null ||
      (command !== null && isProtectedGenerationDiagnostic(command));
    const matches =
      canEdit() &&
      discardable &&
      serializeLegacyGenerationValue([command, stage]) === evidence;
    return { commands, migration, command, stage, matches };
  };
  return await locks.request(
    protectedGenerationLockName(scope.personId),
    { signal },
    async (lock) => {
      if (lock === null || !canEdit()) {
        return false;
      }
      let transaction: IDBTransaction | undefined;
      const abort = () => {
        try {
          transaction?.abort();
        } catch {
          // The transaction may have already committed before session loss.
        }
      };
      const register = (tx: IDBTransaction) => {
        transaction = tx;
      };
      signal.addEventListener("abort", abort, { once: true });
      try {
        const selected = await select(
          db.transaction(["commands", "migration"])
        );
        if (
          !selected.matches ||
          (legacyDb !== null &&
            !(await discardMatchingLegacySource(
              legacyDb,
              key,
              selected.stage,
              canEdit,
              register
            )))
        ) {
          return false;
        }
        const dismissedReceiptDigest =
          selected.stage === null
            ? null
            : await fingerprintLegacyMigrationReceipt(selected.stage.sources);
        const digest = await fingerprintSignOutValue(evidence);
        const discarded =
          selected.stage === null
            ? ({
                ...scope,
                batchId: expected.batchId,
                ...(expected.commandId === undefined
                  ? {}
                  : { commandId: expected.commandId }),
                sourceDigest: digest,
                copyDigest: digest,
                retirementToken: crypto.randomUUID(),
                hasPreviewStore:
                  legacyDb?.objectStoreNames.contains(SYNC_GENERATION_STORE) ===
                  true,
                status: "complete",
                sources: [
                  {
                    layout: SYNC_META_STORE,
                    key: [SYNC_GENERATION_COMMAND_KEY, ...key],
                    serialized: null,
                  },
                ],
              } satisfies ProtectedGenerationMigration)
            : compactGenerationMigration(selected.stage);
        return await inProtectedGenerationTransaction(
          db,
          ["commands", "migration", "inputs"],
          async (tx) => {
            register(tx);
            const { commands, migration, command, stage, matches } =
              await select(tx);
            if (!matches) {
              return false;
            }
            if (command !== null) {
              await commands.delete(key);
            }
            // Retain only identity proof, fencing the discarded command from another Run.
            await migration.put({
              ...discarded,
              discarded: true,
              ...(dismissedReceiptDigest === null
                ? {}
                : { dismissedReceiptDigest }),
            });
            await releaseProtectedGenerationInputs(tx, scope, [
              ...(command?.assetIds ?? []),
              ...(stage?.conflictingCommands ?? []).flatMap(
                ({ assetIds }) => assetIds
              ),
              ...(stage?.inputFacts ?? []).map(({ hash }) => hash),
              ...(stage?.missingInputIds ?? []),
            ]);
            if (!canEdit()) {
              throw new Error(
                "Generation ownership changed during local discard"
              );
            }
            return true;
          }
        );
      } finally {
        signal.removeEventListener("abort", abort);
      }
    }
  );
}
