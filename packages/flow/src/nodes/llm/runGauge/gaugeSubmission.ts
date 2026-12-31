import type { InputPlan } from "@splayflo/models/contracts/types";
import { freezeOperationSubmit } from "@/nodes/llm/inputRouting/freezeOperationSubmit";
import type {
  InputInventory,
  PersistedOperationSubmit,
} from "@/nodes/llm/inputRouting/types";

/**
 * The submission Run would freeze from what is wired now, for the gauge to
 * size. A pending or blocked plan that names its operation is frozen from
 * what it has assigned: a picture still to come has no assignment, so only
 * what is known is sized; one the freeze refuses gives undefined. Nothing is
 * saved.
 */
export function gaugeSubmission(
  plan: InputPlan,
  inventory: InputInventory,
  mock: boolean,
  authored: Parameters<typeof freezeOperationSubmit>[3]
): PersistedOperationSubmit | undefined {
  if (plan.state === "ready") {
    return freezeOperationSubmit(plan, inventory, mock, authored);
  }
  const { modelRef, operationId, contract } = plan;
  if (
    modelRef === undefined ||
    operationId === undefined ||
    contract === undefined
  ) {
    return;
  }
  // The gauge sizes during render: a plan the freeze refuses (its
  // assignments ran ahead of the inventory) is sized as nothing rather than
  // taking the card down. Run freezes a ready plan and reports its own error.
  try {
    return freezeOperationSubmit(
      {
        state: "ready",
        modelRef,
        operationId,
        contract,
        assignments: plan.assignments,
        settings: [],
        warnings: [],
      },
      inventory,
      mock,
      authored
    );
  } catch {
    return;
  }
}
