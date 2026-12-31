import type { InputPlan } from "@splayflo/models/contracts/types";
import type { SubmissionInput } from "@splayflo/wire";
import { formatInputLabel } from "@/nodes/llm/formatInputLabel/formatInputLabel";
import type { LlmResolvedInput } from "@/nodes/llm/types";
import { freezeOperationSubmit } from "./freezeOperationSubmit";
import type { InputInventory, PersistedOperationSubmit } from "./types";

export function freezeTextSubmit(
  plan: Extract<InputPlan, { state: "ready" }>,
  inventory: InputInventory,
  args: {
    user: string;
    context: string;
    inputs: readonly LlmResolvedInput[];
    mock: boolean;
  }
): PersistedOperationSubmit {
  const media = freezeOperationSubmit(
    {
      ...plan,
      assignments: plan.assignments.filter(
        (assignment) => assignment.role === "messageImages"
      ),
    },
    inventory,
    args.mock
  );
  const inputs: SubmissionInput[] = [];
  if (args.context.trim()) {
    inputs.push({
      kind: "text",
      inputKey: "authored:context",
      role: "context",
      origin: "context",
      text: args.context,
    });
  }
  if (args.user.trim()) {
    inputs.push({
      kind: "text",
      inputKey: "authored:user",
      role: "prompt",
      origin: "user",
      text: args.user,
    });
  }
  for (const assignment of plan.assignments) {
    if (assignment.role === "messageImages") {
      const input = media.manifest.inputs.find(
        (input) => input.inputKey === assignment.inputKey
      );
      if (!input) {
        throw new Error("Assigned image changed before freezing");
      }
      inputs.push(input);
    } else if (assignment.role === "prompt") {
      const value = inventory.connections
        .find((connection) => connection.inputKey === assignment.connectionKey)
        ?.values.find((value) => value.valueKey === assignment.valueKey);
      const source = args.inputs.find(
        (input) => input.edgeId === assignment.connectionKey
      );
      if (!(value?.text?.trim() && source)) {
        throw new Error("Assigned text changed before freezing");
      }
      inputs.push({
        kind: "text",
        inputKey: assignment.inputKey,
        role: "prompt",
        origin: "input",
        text: value.text,
        group: {
          key: assignment.connectionKey,
          rank: source.inputIndex,
          label: formatInputLabel(source.inputIndex, source.sourceLabel),
        },
      });
    } else {
      throw new Error("Unsupported text assignment");
    }
  }
  return {
    ...media,
    manifest: { ...media.manifest, outputModality: "text", inputs },
  };
}
