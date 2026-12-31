import type {
  OperationSummary,
  RoutingModel,
} from "@splayflo/models/contracts/types";

/**
 * Summaries and the projection describe the same operations: one summary per
 * projected operation, with the same contract ref and output modality.
 */
export function operationSummariesMatch(
  summaries: readonly OperationSummary[],
  projection: RoutingModel
): boolean {
  return (
    summaries.length === projection.operations.length &&
    projection.operations.every((operation) => {
      const matching = summaries.filter(
        (summary) => summary.operationId === operation.operationId
      );
      const [summary] = matching;
      return (
        matching.length === 1 &&
        summary !== undefined &&
        summary.contract.contractId === operation.contract.contractId &&
        summary.contract.revision === operation.contract.revision &&
        summary.contract.fingerprint === operation.contract.fingerprint &&
        summary.outputModality === operation.output.datatype
      );
    })
  );
}
