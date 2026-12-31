import type {
  HostedModelContract,
  RoutingModel,
  SelectionPolicy,
} from "./types";

/**
 * Keep only what an approved operation can be reached through. An output whose
 * default is withheld is dropped whole, and each withheld alternative is removed.
 */
function reachablePolicy(
  policy: SelectionPolicy,
  approvedIds: ReadonlySet<string>
): SelectionPolicy {
  return {
    outputs: policy.outputs
      .filter((output) => approvedIds.has(output.defaultOperationId))
      .map((output) => ({
        modality: output.modality,
        defaultOperationId: output.defaultOperationId,
        ...(output.imageOperationId !== undefined &&
        approvedIds.has(output.imageOperationId)
          ? { imageOperationId: output.imageOperationId }
          : {}),
        ...(output.cameraOperationId !== undefined &&
        approvedIds.has(output.cameraOperationId)
          ? { cameraOperationId: output.cameraOperationId }
          : {}),
        ...(output.keyframesOperationId !== undefined &&
        approvedIds.has(output.keyframesOperationId)
          ? { keyframesOperationId: output.keyframesOperationId }
          : {}),
        ...(output.referenceOperationId !== undefined &&
        approvedIds.has(output.referenceOperationId)
          ? { referenceOperationId: output.referenceOperationId }
          : {}),
        ...(output.transitionOperationId !== undefined &&
        approvedIds.has(output.transitionOperationId)
          ? { transitionOperationId: output.transitionOperationId }
          : {}),
      })),
  };
}

/**
 * The semantic view of a validated record: approved, reachable operations
 * without provider bindings, approval state or evidence. It does not verify
 * fingerprints; `createContractRegistry` does, and grants nothing by itself.
 */
export function projectApprovedRecord(
  model: HostedModelContract
): RoutingModel | undefined {
  const approved = model.operations
    .filter((operation) => operation.approval.state === "approved")
    .map((operation) => {
      const {
        schemaVersion: _schemaVersion,
        contractId,
        revision,
        fingerprint,
        profileRefs: _profileRefs,
        binding: _binding,
        routePolicy: _routePolicy,
        approval: _approval,
        evidence: _evidence,
        ...semantics
      } = operation;
      return {
        ...semantics,
        contract: { contractId, revision, fingerprint },
      };
    });
  const selectionPolicy = reachablePolicy(
    model.selectionPolicy,
    new Set(approved.map((operation) => operation.operationId))
  );
  const reachable = new Set(
    selectionPolicy.outputs.flatMap((output) => [
      output.defaultOperationId,
      output.imageOperationId,
      output.cameraOperationId,
      output.keyframesOperationId,
      output.referenceOperationId,
      output.transitionOperationId,
    ])
  );
  const operations = approved.filter((operation) =>
    reachable.has(operation.operationId)
  );
  return operations.length > 0
    ? { modelRef: model.modelRef, selectionPolicy, operations }
    : undefined;
}
