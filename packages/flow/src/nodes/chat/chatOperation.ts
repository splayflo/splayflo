import type { ModelSummary, RoutingOperation } from "@splayflo/models";

/**
 * The operation a chat sends through: the model's default text operation,
 * when it takes a whole conversation with Context as a system message.
 */
export function chatOperation(
  model: ModelSummary
): RoutingOperation | undefined {
  const projection = model.operationProjection;
  const text = projection?.selectionPolicy.outputs.find(
    (output) => output.modality === "text"
  );
  const operation = projection?.operations.find(
    (item) => item.operationId === text?.defaultOperationId
  );
  if (
    operation?.output.datatype !== "text" ||
    operation.textPolicy.kind !== "messages" ||
    operation.textPolicy.conversation === undefined ||
    operation.textPolicy.context !== "system-message"
  ) {
    return;
  }
  return operation;
}
