import type { ProtectedGenerationCommand } from "./protectedGenerationTypes";

const PARKED_PREREQUISITES = new Set([
  "input_not_saved",
  "target_gone",
  "target_not_synced",
  "target_not_saved",
  "store_reset",
]);

export function isProtectedGenerationDiagnostic(
  row: ProtectedGenerationCommand
): boolean {
  return (
    row.readiness.phase !== "ready" ||
    (row.retryAt === null &&
      row.lastDiagnostic !== null &&
      PARKED_PREREQUISITES.has(row.lastDiagnostic))
  );
}
