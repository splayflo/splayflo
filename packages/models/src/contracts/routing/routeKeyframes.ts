import type {
  InputAssignment,
  RoutingIssue,
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { KEYFRAME_NO_DESTINATION_MESSAGE } from "./constants";
import { routeMessageContent } from "./routeMessageContent";

/** Every included picture wire becomes one keyframe, in connection order, carrying its saved time. */
export function routeKeyframes(
  request: RoutingRequest,
  operation: RoutingOperation
): {
  assignments: InputAssignment[];
  issues: RoutingIssue[];
  pending: boolean;
} {
  const text = routeMessageContent(
    {
      ...request,
      connections: request.connections.filter((row) => row.datatype === "text"),
    },
    operation
  );
  const assignments: InputAssignment[] = [...text.assignments];
  const issues: RoutingIssue[] = [...text.issues];
  let pending = text.pending;
  const input = operation.inputs.keyframes;
  const max = input?.maxCount.kind === "known" ? input.maxCount.value : null;
  let pictures = 0;
  for (const row of request.connections) {
    if (row.intent.kind === "excluded" || row.datatype === "text") {
      continue;
    }
    if (
      row.datatype !== "image" ||
      (row.intent.kind === "explicit" && row.intent.role !== "keyframes")
    ) {
      issues.push({
        code: "role_unsupported",
        inputKeys: [row.inputKey],
        message: KEYFRAME_NO_DESTINATION_MESSAGE,
      });
      continue;
    }
    pictures++;
    if (max !== null && pictures > max) {
      issues.push({
        code: "too_many_inputs",
        inputKeys: [row.inputKey],
        message: `This model takes at most ${max} pictures. Exclude or unwire this one.`,
      });
      continue;
    }
    if (row.materialization === "pending") {
      pending = true;
      continue;
    }
    const value = row.values[0];
    if (!value) {
      issues.push({
        code: "input_empty",
        inputKeys: [row.inputKey],
        message: "Included picture produced nothing.",
      });
      continue;
    }
    if (value.datatype !== "image") {
      issues.push({
        code: "media_invalid",
        inputKeys: [row.inputKey],
        message: "A keyframe must be a picture.",
      });
      continue;
    }
    assignments.push({
      inputKey: `${row.inputKey}:0`,
      connectionKey: row.inputKey,
      valueKey: value.valueKey,
      role: "keyframes",
      time: row.time,
    });
  }
  if (input && !pending && pictures < input.minCount) {
    issues.push({
      code: "input_missing",
      inputKeys: [],
      message: `Keyframes need at least ${input.minCount} pictures.`,
    });
  }
  return { assignments, issues, pending };
}
