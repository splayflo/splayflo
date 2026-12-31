import type { OperationContract } from "./types";

/** Explicit whitelist: review metadata can never become executable by accident. */
export function executableDescriptor(contract: OperationContract) {
  return {
    schemaVersion: contract.schemaVersion,
    contractId: contract.contractId,
    modelRef: contract.modelRef,
    operationId: contract.operationId,
    revision: contract.revision,
    profileRefs: contract.profileRefs,
    selectionPolicy: contract.selectionPolicy,
    strategy: contract.strategy,
    inputs: contract.inputs,
    textPolicy: contract.textPolicy,
    constraints: contract.constraints,
    settings: contract.settings,
    binding: contract.binding,
    routePolicy: contract.routePolicy,
    output: contract.output,
  };
}
