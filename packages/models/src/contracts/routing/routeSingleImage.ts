import type {
  InputAssignment,
  RoutingIssue,
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";

/**
 * One Source image. An operation that declares a required prompt (SAM 3D
 * Objects names the object to cut out) also needs the request's User text, and
 * a blank one, spaces included, is refused as `routeMessageContent` refuses
 * missing required text. With no declared prompt, any User or Context text is
 * refused by `validateInputPlan`, as before.
 */
export function routeSingleImage(
  request: RoutingRequest,
  operation?: Pick<RoutingOperation, "textPolicy">
): {
  assignments: InputAssignment[];
  issues: RoutingIssue[];
  pending: boolean;
} {
  const assignments: InputAssignment[] = [];
  const issues: RoutingIssue[] = [];
  let pending = false;
  let count = 0;
  for (const connection of request.connections) {
    if (connection.intent.kind === "excluded") {
      continue;
    }
    if (
      connection.datatype !== "image" ||
      (connection.intent.kind === "explicit" &&
        connection.intent.role !== "sourceImage")
    ) {
      issues.push({
        code:
          connection.datatype === "text"
            ? "text_unsupported"
            : "role_unsupported",
        inputKeys: [connection.inputKey],
        message: "This operation accepts only a Source image.",
      });
      continue;
    }
    if (connection.materialization === "pending") {
      pending = true;
      count++;
      continue;
    }
    if (connection.values.length === 0) {
      issues.push({
        code: "input_empty",
        inputKeys: [connection.inputKey],
        message: "Source image produced nothing.",
      });
    }
    for (const [index, value] of connection.values.entries()) {
      count++;
      if (value.datatype !== "image") {
        issues.push({
          code: "media_invalid",
          inputKeys: [connection.inputKey],
          message: "Source must be an image.",
        });
      }
      assignments.push({
        inputKey: `${connection.inputKey}:${index}`,
        connectionKey: connection.inputKey,
        valueKey: value.valueKey,
        role: "sourceImage",
      });
    }
  }
  if (count === 0) {
    issues.push({
      code: "input_missing",
      inputKeys: [],
      message: "A Source image is required.",
    });
  }
  const policy = operation?.textPolicy;
  if (
    policy?.kind === "prompt" &&
    policy.requirement === "required" &&
    request.user.trim() === ""
  ) {
    issues.push({
      code: "input_missing",
      inputKeys: [],
      message:
        "Task text or a supported image is required; Context alone is not a task.",
    });
  }
  if (count > 1) {
    issues.push({
      code: "too_many_inputs",
      inputKeys: request.connections
        .filter((connection) => connection.intent.kind !== "excluded")
        .map((connection) => connection.inputKey),
      message: "Exactly one Source image is supported.",
    });
  }
  return { assignments, issues, pending };
}
