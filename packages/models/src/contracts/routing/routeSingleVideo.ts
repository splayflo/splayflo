import type {
  InputAssignment,
  RoutingIssue,
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { routeMessageContent } from "./routeMessageContent";

export function routeSingleVideo(
  request: RoutingRequest,
  operation?: RoutingOperation
): {
  assignments: InputAssignment[];
  issues: RoutingIssue[];
  pending: boolean;
} {
  const prompted = operation?.textPolicy.kind === "prompt";
  const text = prompted
    ? routeMessageContent(
        {
          ...request,
          connections: request.connections.filter(
            (row) => row.datatype === "text"
          ),
        },
        operation
      )
    : { assignments: [], issues: [], pending: false };
  const assignments: InputAssignment[] = [...text.assignments];
  const issues: RoutingIssue[] = [...text.issues];
  let pending = text.pending;
  let count = 0;
  for (const connection of request.connections) {
    if (
      connection.intent.kind === "excluded" ||
      (prompted && connection.datatype === "text")
    ) {
      continue;
    }
    if (
      connection.datatype !== "video" ||
      (connection.intent.kind === "explicit" &&
        connection.intent.role !== "sourceVideo")
    ) {
      issues.push({
        code:
          connection.datatype === "text"
            ? "text_unsupported"
            : "role_unsupported",
        inputKeys: [connection.inputKey],
        message: "This operation accepts only a Source video.",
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
        message: "Source video produced nothing.",
      });
    }
    for (const [index, value] of connection.values.entries()) {
      count++;
      if (value.datatype !== "video") {
        issues.push({
          code: "media_invalid",
          inputKeys: [connection.inputKey],
          message: "Source must be a video.",
        });
      }
      assignments.push({
        inputKey: `${connection.inputKey}:${index}`,
        connectionKey: connection.inputKey,
        valueKey: value.valueKey,
        role: "sourceVideo",
      });
    }
  }
  if (count === 0) {
    issues.push({
      code: "input_missing",
      inputKeys: [],
      message: "A Source video is required.",
    });
  }
  if (count > 1) {
    issues.push({
      code: "too_many_inputs",
      inputKeys: request.connections
        .filter(
          (connection) =>
            connection.datatype === "video" &&
            connection.intent.kind !== "excluded"
        )
        .map((connection) => connection.inputKey),
      message: "Exactly one Source video is supported.",
    });
  }
  return { assignments, issues, pending };
}
