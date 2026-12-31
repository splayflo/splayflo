import type {
  OperationSummary,
  RoutingModel,
  RoutingOperation,
  SelectionPolicy,
} from "@splayflo/models/contracts/types";
import type { ModelSummary } from "@splayflo/models/types";

function sameContract(a: OperationSummary, b: OperationSummary): boolean {
  return (
    a.contract.contractId === b.contract.contractId &&
    a.contract.revision === b.contract.revision &&
    a.contract.fingerprint === b.contract.fingerprint &&
    a.outputModality === b.outputModality
  );
}

function unionOperations(
  a: RoutingModel,
  b: RoutingModel
): RoutingOperation[] | undefined {
  const merged = new Map<string, RoutingOperation>();
  for (const operation of [...a.operations, ...b.operations]) {
    const existing = merged.get(operation.operationId);
    if (!existing) {
      merged.set(operation.operationId, operation);
    } else if (
      existing.contract.fingerprint !== operation.contract.fingerprint ||
      existing.contract.revision !== operation.contract.revision
    ) {
      return undefined;
    }
  }
  return [...merged.values()];
}

function unionPolicy(
  a: SelectionPolicy,
  b: SelectionPolicy
): SelectionPolicy | undefined {
  const outputs = new Map<string, SelectionPolicy["outputs"][number]>();
  for (const output of [...a.outputs, ...b.outputs]) {
    const existing = outputs.get(output.modality);
    if (!existing) {
      outputs.set(output.modality, output);
    } else if (JSON.stringify(existing) !== JSON.stringify(output)) {
      return undefined;
    }
  }
  return { outputs: [...outputs.values()] };
}

/**
 * Union two catalog views of one model identity (the same `host:model` served
 * under different modalities). Operations merge by id with their exact
 * contract refs; two descriptors that disagree on one id are contradictory and
 * the merge answers `undefined` rather than choose. `primary` supplies display
 * facts. Neither input is mutated and no identity is invented.
 */
export function mergeModelViews(
  primary: ModelSummary,
  other: ModelSummary
): ModelSummary | undefined {
  if (primary.id !== other.id) {
    return undefined;
  }
  const summaries = new Map<string, OperationSummary>();
  for (const summary of [
    ...(primary.operationSummaries ?? []),
    ...(other.operationSummaries ?? []),
  ]) {
    const existing = summaries.get(summary.operationId);
    if (!existing) {
      summaries.set(summary.operationId, summary);
    } else if (!sameContract(existing, summary)) {
      return undefined;
    }
  }
  const { operationProjection: first } = primary;
  const { operationProjection: second } = other;
  if (!(first && second)) {
    return primary.operationProjection === undefined &&
      other.operationProjection === undefined
      ? primary
      : undefined;
  }
  const operations = unionOperations(first, second);
  const selectionPolicy = unionPolicy(
    first.selectionPolicy,
    second.selectionPolicy
  );
  if (!(operations && selectionPolicy)) {
    return undefined;
  }
  return {
    ...primary,
    operationProjection: {
      modelRef: first.modelRef,
      selectionPolicy,
      operations,
    },
    operationSummaries: [...summaries.values()],
  };
}
