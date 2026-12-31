import type {
  OperationAvailability,
  RoutingOperation,
  RoutingRegistry,
} from "@splayflo/models/contracts/types";
import type { LlmModality, ModelSummary } from "@splayflo/models/types";
import { projectApprovedModel } from "./projectApprovedModel";

export type CatalogAccessInput = {
  /** Host-qualified rows: discovery inventory and checked-in display facts. */
  models: readonly ModelSummary[];
  registry: RoutingRegistry;
  modality: LlmModality;
  availability: (
    model: ModelSummary,
    operation: RoutingOperation
  ) => OperationAvailability;
};

/**
 * Join discovery with the registry. A row is served only when the registry
 * approves its exact `host:model` id and one approved operation produces the
 * requested modality. The first row for an id supplies its display facts.
 */
export function resolveCatalogAccess(
  input: CatalogAccessInput
): ModelSummary[] {
  const seen = new Set<string>();
  const served: ModelSummary[] = [];
  for (const model of input.models) {
    if (seen.has(model.id)) {
      continue;
    }
    seen.add(model.id);
    const projection = input.registry.lookupApprovedModel(model.id);
    if (
      !projection?.operations.some(
        (operation) => operation.output.datatype === input.modality
      )
    ) {
      continue;
    }
    served.push(
      projectApprovedModel(
        { ...model, outputModality: input.modality },
        projection,
        (operation) => input.availability(model, operation)
      )
    );
  }
  return served;
}
