import type { RoutingModel } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isRoutingOperation } from "./isRoutingOperation";
import { isSelectionPolicy } from "./isSelectionPolicy";

export function isRoutingModel(value: unknown): value is RoutingModel {
  if (
    !(
      isClosedRecord(value, ["modelRef", "selectionPolicy", "operations"]) &&
      typeof value.modelRef === "string" &&
      isSelectionPolicy(value.selectionPolicy) &&
      Array.isArray(value.operations) &&
      value.operations.length > 0 &&
      value.operations.every(isRoutingOperation)
    )
  ) {
    return false;
  }
  const operations = value.operations;
  return (
    new Set(operations.map((operation) => operation.operationId)).size ===
      operations.length &&
    operations.every((operation) => operation.modelRef === value.modelRef) &&
    value.selectionPolicy.outputs.every((output) =>
      [
        output.defaultOperationId,
        output.imageOperationId,
        output.cameraOperationId,
        output.keyframesOperationId,
        output.referenceOperationId,
        output.transitionOperationId,
      ].every(
        (id) =>
          id === undefined ||
          operations.some(
            (operation) =>
              operation.operationId === id &&
              operation.output.datatype === output.modality
          )
      )
    )
  );
}
