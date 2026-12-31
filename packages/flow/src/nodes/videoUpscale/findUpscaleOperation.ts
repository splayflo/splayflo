import type { ModelSummary } from "@splayflo/models";
import type {
  OperationAvailability,
  RoutingModel,
  RoutingOperation,
} from "@splayflo/models/contracts/types";

import { UPSCALE_MODELS } from "./constants";

export type UpscaleOperation = {
  operation: RoutingOperation;
  projection: RoutingModel;
  modelName: string;
  availability: OperationAvailability;
};

/** The upscaler's video operation as the catalog serves it, or null. */
export function findUpscaleOperation(
  models: readonly ModelSummary[],
  modelRef: string
): UpscaleOperation | null {
  if (!UPSCALE_MODELS.includes(modelRef)) {
    return null;
  }
  const row = models.find((model) => model.id === modelRef);
  const projection = row?.operationProjection;
  if (row === undefined || projection === undefined) {
    return null;
  }
  const operationId = projection.selectionPolicy.outputs.find(
    (output) => output.modality === "video"
  )?.defaultOperationId;
  const operation = projection.operations.find(
    (item) => item.operationId === operationId
  );
  if (operation === undefined) {
    return null;
  }
  const summary = row.operationSummaries?.find(
    (item) => item.operationId === operation.operationId
  );
  return {
    operation,
    projection,
    modelName: row.name,
    // A row with no summary predates availability; the server still decides.
    availability: summary?.availability ?? { state: "available" },
  };
}
