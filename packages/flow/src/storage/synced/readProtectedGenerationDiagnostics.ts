import { isProtectedGenerationDiagnostic } from "./isProtectedGenerationDiagnostic";
import { protectedGenerationStore } from "./protectedGenerationStores";
import type { ProtectedGenerationScope } from "./protectedGenerationTypes";

/** A diagnostic includes both sides of a same-ID source conflict. */
export async function readProtectedGenerationDiagnostics(
  db: IDBDatabase,
  scope: ProtectedGenerationScope
) {
  const tx = db.transaction(["commands", "migration"]);
  const [commands, migrations] = await Promise.all([
    protectedGenerationStore(tx, "commands", scope).getAll(),
    protectedGenerationStore(tx, "migration", scope).getAll(),
  ]);
  const stages = migrations.filter(({ status }) => status !== "complete");
  const parked = new Set(
    stages.map(({ batchId, commandId }) =>
      JSON.stringify([batchId, commandId ?? null])
    )
  );
  return {
    stages,
    commands: commands.filter(
      (row) =>
        isProtectedGenerationDiagnostic(row) ||
        parked.has(
          JSON.stringify([
            row.batchId,
            row.operation === "action" ? row.action.commandId : null,
          ])
        )
    ),
  };
}
