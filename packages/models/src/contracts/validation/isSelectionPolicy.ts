import type { SelectionPolicy } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
export function isSelectionPolicy(value: unknown): value is SelectionPolicy {
  if (
    !(isClosedRecord(value, ["outputs"]) && Array.isArray(value.outputs)) ||
    value.outputs.length === 0
  ) {
    return false;
  }
  const modalities = new Set<string>();
  return value.outputs.every((branch: unknown) => {
    if (
      !(
        isClosedRecord(branch, [
          "modality",
          "defaultOperationId",
          "imageOperationId",
          "cameraOperationId",
          "keyframesOperationId",
          "referenceOperationId",
          "transitionOperationId",
        ]) &&
        (branch.modality === "text" ||
          branch.modality === "image" ||
          branch.modality === "audio" ||
          branch.modality === "video" ||
          branch.modality === "model")
      ) ||
      modalities.has(branch.modality)
    ) {
      return false;
    }
    modalities.add(branch.modality);
    return (
      typeof branch.defaultOperationId === "string" &&
      branch.defaultOperationId.trim().length > 0 &&
      [
        branch.imageOperationId,
        branch.cameraOperationId,
        branch.keyframesOperationId,
        branch.referenceOperationId,
        branch.transitionOperationId,
      ].every(
        (id) =>
          id === undefined || (typeof id === "string" && id.trim().length > 0)
      )
    );
  });
}
