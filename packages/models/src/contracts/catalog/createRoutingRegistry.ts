import type {
  RoutingModel,
  RoutingRegistry,
} from "@splayflo/models/contracts/types";
import { isRoutingModel } from "@splayflo/models/contracts/validation/isRoutingModel";
import type { ModelSummary } from "@splayflo/models/types";

/**
 * A client-side view over served projections. It answers lookups for what the
 * server advertised; it never replaces server authorization.
 */
export function createRoutingRegistry(
  models: readonly ModelSummary[]
): RoutingRegistry {
  const byRef = new Map<string, RoutingModel>();
  for (const model of models) {
    const projection = model.operationProjection;
    if (projection === undefined) {
      continue;
    }
    if (!isRoutingModel(projection) || projection.modelRef !== model.id) {
      throw new Error(`Invalid operation projection for ${model.id}`);
    }
    byRef.set(model.id, projection);
  }
  return Object.freeze({
    lookupApprovedModel(modelRef: string) {
      return byRef.get(modelRef);
    },
  });
}
