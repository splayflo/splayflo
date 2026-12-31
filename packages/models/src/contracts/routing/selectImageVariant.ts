import type {
  InventoryConnection,
  SelectionPolicy,
} from "@splayflo/models/contracts/types";

/** Use frame inputs by default. Reference images require an explicit role. */
export function selectImageVariant(
  policy: SelectionPolicy["outputs"][number],
  included: readonly InventoryConnection[]
): string | undefined {
  const images = included.filter((row) => row.datatype === "image");
  if (images.length === 0) {
    return policy.defaultOperationId;
  }
  const pinned = images.flatMap((row) =>
    row.intent.kind === "explicit" ? [row.intent.role] : []
  );
  if (pinned.includes("lastFrame")) {
    return policy.transitionOperationId ?? policy.imageOperationId;
  }
  if (!pinned.includes("firstFrame") && pinned.includes("references")) {
    return policy.referenceOperationId;
  }
  if (
    images.length > 1 ||
    images.some(
      (row) =>
        row.values.length > 1 ||
        (row.shape === "collection" && row.materialization === "pending")
    )
  ) {
    return policy.transitionOperationId ?? policy.imageOperationId;
  }
  return policy.imageOperationId;
}
