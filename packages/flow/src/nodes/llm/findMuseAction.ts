import type { ModelSummary } from "@splayflo/models";
import {
  type MuseAction,
  supportsMuseAction,
} from "@splayflo/models/contracts/routing/supportsMuseAction";
import type { RoutingOperation } from "@splayflo/models/contracts/types";

type Match = {
  name: string;
  operation: RoutingOperation;
  available: boolean;
};

/**
 * The server identifies defaults separately from explicit Replace choices.
 * Neither bundled rows nor discovery capabilities can supply an action.
 */
export function findMuseAction(
  models: readonly ModelSummary[],
  action: MuseAction,
  selected?: string
): Match | null {
  let match: Match | null = null;
  for (const model of models) {
    if (selected !== undefined && model.id !== selected) {
      continue;
    }
    for (const summary of model.operationSummaries ?? []) {
      const flag = summary.museActions?.[action];
      if (
        !(
          flag === true ||
          flag === "default" ||
          (selected !== undefined && flag === "eligible")
        )
      ) {
        continue;
      }
      const operation = model.operationProjection?.operations.find(
        (item) => item.operationId === summary.operationId
      );
      // The catalog decoder checks the contract identity. Reject ambiguous
      // choices and a flag attached to an incompatible operation too.
      if (
        match ||
        !operation ||
        operation.modelRef !== model.id ||
        !supportsMuseAction(operation, action)
      ) {
        return null;
      }
      match = {
        name: model.name,
        operation,
        available: summary.availability.state === "available",
      };
    }
  }
  return match;
}
