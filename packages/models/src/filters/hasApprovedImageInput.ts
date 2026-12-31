import type { ModelSummary } from "../types";

/**
 * Whether an approved operation takes an input image. Discovery's
 * `acceptsImageInput` grants nothing: a row without an approved projection has
 * no image input to filter on.
 */
export function hasApprovedImageInput(model: ModelSummary): boolean {
  return (
    model.operationProjection?.operations.some(
      (operation) =>
        operation.inputs.sourceImage !== undefined ||
        operation.inputs.references !== undefined ||
        operation.inputs.firstFrame !== undefined ||
        operation.inputs.lastFrame !== undefined ||
        operation.inputs.messageImages !== undefined ||
        operation.inputs.keyframes !== undefined
    ) ?? false
  );
}
