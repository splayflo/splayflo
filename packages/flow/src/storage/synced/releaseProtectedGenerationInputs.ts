import { protectedGenerationStore } from "./protectedGenerationStores";
import type { ProtectedGenerationScope } from "./protectedGenerationTypes";

/** Called in the same strict transaction as the command or stage removal. */
export async function releaseProtectedGenerationInputs(
  tx: IDBTransaction,
  scope: ProtectedGenerationScope,
  hashes: readonly string[]
): Promise<void> {
  if (hashes.length === 0) {
    return;
  }
  const [pending, stages] = await Promise.all([
    protectedGenerationStore(tx, "commands", scope).getAll(),
    protectedGenerationStore(tx, "migration", scope).getAll(),
  ]);
  const kept = new Set(pending.flatMap(({ assetIds }) => assetIds));
  for (const stage of stages) {
    if (stage.status !== "complete") {
      for (const command of stage.conflictingCommands ?? []) {
        for (const hash of command.assetIds) {
          kept.add(hash);
        }
      }
    }
  }
  const inputs = protectedGenerationStore(tx, "inputs", scope);
  for (const hash of hashes) {
    if (!kept.has(hash)) {
      await inputs.delete([scope.world, hash]);
    }
  }
}
