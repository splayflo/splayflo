import type {
  InputAssignment,
  InputRole,
  PendingInputRole,
  RoutingIssue,
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { routeMessageContent } from "./routeMessageContent";

/** Reserve pinned scalar destinations first; assign each Automatic row atomically. */
export function routeBoundaryFrames(
  request: RoutingRequest,
  operation: RoutingOperation
) {
  const text = routeMessageContent(
    {
      ...request,
      connections: request.connections.filter((row) => row.datatype === "text"),
    },
    operation
  );
  const assignments: InputAssignment[] = [...text.assignments];
  const pendingRoles: PendingInputRole[] = [];
  const possibleCollectionRoles = new Set<InputRole>();
  const issues: RoutingIssue[] = [...text.issues];
  let pending = text.pending;
  const reserved = new Map<InputRole, string>();
  const roles: InputRole[] = ["firstFrame", "lastFrame"].filter(
    (role): role is "firstFrame" | "lastFrame" =>
      (role === "firstFrame" || role === "lastFrame") &&
      operation.inputs[role] !== undefined
  );
  const rows = request.connections.filter(
    (row) => row.intent.kind !== "excluded" && row.datatype !== "text"
  );
  for (const explicit of [true, false]) {
    for (const row of rows) {
      if ((row.intent.kind === "explicit") !== explicit) {
        continue;
      }
      const pinned =
        row.intent.kind === "explicit" ? row.intent.role : undefined;
      if (row.datatype !== "image" || (pinned && !roles.includes(pinned))) {
        issues.push({
          code: "role_unsupported",
          inputKeys: [row.inputKey],
          message: "This input has no supported frame destination.",
        });
        continue;
      }
      // Every included row must eventually produce at least one frame. A
      // pending collection may fill additional vacant slots when it resolves.
      const count = row.materialization === "pending" ? 1 : row.values.length;
      const vacant = pinned
        ? [pinned].filter((role) => !reserved.has(role))
        : roles.filter((role) => !reserved.has(role));
      if (count === 0 || count > vacant.length) {
        issues.push({
          code:
            count === 0
              ? "input_empty"
              : pinned
                ? "role_conflict"
                : "too_many_inputs",
          inputKeys: [
            row.inputKey,
            ...(pinned && reserved.has(pinned)
              ? [reserved.get(pinned) ?? ""]
              : []),
          ],
          message:
            count === 0
              ? "Included frame produced nothing."
              : pinned
                ? `${pinned === "firstFrame" ? "First" : "Last"} frame is already assigned. Choose Automatic, another role, or Exclude.`
                : `${count} images connected; this operation has ${vacant.length} vacant frame slots. Adjust Reduce or exclude this input.`,
        });
        continue;
      }
      if (row.materialization === "pending") {
        pending = true;
        if (row.shape === "collection") {
          for (const role of vacant.slice(1)) {
            possibleCollectionRoles.add(role);
          }
        }
      }
      for (let index = 0; index < count; index++) {
        const role = vacant[index];
        if (!role) {
          continue;
        }
        reserved.set(role, row.inputKey);
        if (row.materialization === "pending") {
          pendingRoles.push({ connectionKey: row.inputKey, role });
          continue;
        }
        const value = row.values[index];
        if (!value) {
          continue;
        }
        if (value.datatype !== "image") {
          issues.push({
            code: "media_invalid",
            inputKeys: [row.inputKey],
            message: "Frame must be an image.",
          });
          continue;
        }
        assignments.push({
          inputKey: `${row.inputKey}:${index}`,
          connectionKey: row.inputKey,
          valueKey: value.valueKey,
          role,
        });
      }
    }
  }
  for (const role of roles) {
    if (
      operation.inputs[role === "firstFrame" ? "firstFrame" : "lastFrame"]
        ?.minCount === 1 &&
      !reserved.has(role) &&
      !possibleCollectionRoles.has(role)
    ) {
      issues.push({
        code: "input_missing",
        inputKeys: [],
        message:
          role === "firstFrame"
            ? "A First frame is required."
            : "A Last frame is required.",
      });
    }
  }
  return { assignments, issues, pending, pendingRoles };
}
