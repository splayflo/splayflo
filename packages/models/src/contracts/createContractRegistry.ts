import { deepFreezeContract } from "./deepFreezeContract";
import { fingerprintContract } from "./fingerprintContract";
import { projectApprovedRecord } from "./projectApprovedRecord";
import type {
  ContractRegistry,
  HostedModelContract,
  OperationContract,
  RoutingModel,
} from "./types";
import { validateHostedModelContract } from "./validateHostedModelContract";

/** Registry construction is atomic; lookup is exact and grants no execution access. */
export async function createContractRegistry(
  records: readonly HostedModelContract[]
): Promise<ContractRegistry> {
  // Snapshot every declaration before the first asynchronous hash.
  const declarations = records.map((record) => {
    const decoded = validateHostedModelContract(record);
    if (!decoded.ok) {
      throw new Error(
        `Invalid hosted contract ${record.modelRef}: ${decoded.issues.map((issue) => issue.message).join("; ")}`
      );
    }
    return decoded.model;
  });
  const models = new Map<string, Map<string, Readonly<OperationContract>>>();
  const contractIds = new Set<string>();
  const approvedModels = new Map<string, Readonly<RoutingModel>>();
  for (const model of declarations) {
    if (models.has(model.modelRef)) {
      throw new Error(`Duplicate hosted model ${model.modelRef}`);
    }
    const operations = new Map<string, Readonly<OperationContract>>();
    for (const operation of model.operations) {
      if (contractIds.has(operation.contractId)) {
        throw new Error(`Duplicate contract identity ${operation.contractId}`);
      }
      const fingerprint = await fingerprintContract(operation);
      if (fingerprint !== operation.fingerprint) {
        throw new Error(
          `Fingerprint mismatch for ${operation.contractId}: expected ${fingerprint}, declared ${operation.fingerprint}`
        );
      }
      contractIds.add(operation.contractId);
      operations.set(operation.operationId, deepFreezeContract(operation));
    }
    models.set(model.modelRef, operations);
    const projection = projectApprovedRecord(model);
    if (projection) {
      approvedModels.set(model.modelRef, deepFreezeContract(projection));
    }
  }
  return Object.freeze({
    lookupApprovedModel(modelRef: string) {
      return approvedModels.get(modelRef);
    },
    lookup(modelRef: string, operationId: string) {
      return models.get(modelRef)?.get(operationId);
    },
  });
}
