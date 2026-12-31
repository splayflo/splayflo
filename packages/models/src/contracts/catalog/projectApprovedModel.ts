import type {
  OperationAvailability,
  OperationSummary,
  RoutingModel,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import { isCuratedProvider } from "@splayflo/models/filters/isCuratedProvider";
import type { ModelSummary } from "@splayflo/models/types";

/**
 * Attach the approved operations of one model to a catalog row. The base row
 * is display metadata only: it supplies names, prices and dates, never access.
 * Availability is whatever the caller resolved; recommendation is derived from
 * the curated list per output modality and implies nothing about approval.
 */
export function projectApprovedModel(
  base: ModelSummary,
  projection: RoutingModel,
  availability: (operation: RoutingOperation) => OperationAvailability
): ModelSummary {
  const operationSummaries: OperationSummary[] = projection.operations.map(
    (operation) => ({
      operationId: operation.operationId,
      contract: operation.contract,
      outputModality: operation.output.datatype,
      recommended: isCuratedProvider({
        ...base,
        outputModality: operation.output.datatype,
      }),
      availability: availability(operation),
    })
  );
  return { ...base, operationProjection: projection, operationSummaries };
}
