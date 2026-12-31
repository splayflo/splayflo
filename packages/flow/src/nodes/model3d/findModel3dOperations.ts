import { contractNodeKind, type ModelSummary } from "@splayflo/models";
import { MODEL3D_KIND, MODEL3D_OPERATION_ID } from "./constants";
import { isModel3dModelRef } from "./isModel3dModelRef";
import type { Model3dOperation } from "./types";

/** The approved model-from-image operations of the models this node runs, as the catalog serves them. */
export function findModel3dOperations(
  models: readonly ModelSummary[]
): readonly Model3dOperation[] {
  const found: Model3dOperation[] = [];
  for (const row of models) {
    if (
      !isModel3dModelRef(row.id) ||
      contractNodeKind(row.id) !== MODEL3D_KIND
    ) {
      continue;
    }
    const operation = row.operationProjection?.operations.find(
      (item) => item.operationId === MODEL3D_OPERATION_ID
    );
    if (operation === undefined) {
      continue;
    }
    const summary = row.operationSummaries?.find(
      (item) => item.operationId === operation.operationId
    );
    found.push({
      modelRef: row.id,
      modelName: row.name,
      operation,
      // A row with no summary predates availability; the server still decides.
      availability: summary?.availability ?? { state: "available" },
    });
  }
  return found;
}
