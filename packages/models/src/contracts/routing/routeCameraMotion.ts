import { cameraTrajectoryIssue } from "@splayflo/models";
import type {
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { routeBoundaryFrames } from "./routeBoundaryFrames";

export function routeCameraMotion(
  request: RoutingRequest,
  operation: RoutingOperation
) {
  const rows = request.connections.filter(
    (row) => row.intent.kind !== "excluded" && row.datatype === "cameraPath"
  );
  const routed = routeBoundaryFrames(
    {
      ...request,
      connections: request.connections.filter(
        (row) => row.datatype !== "cameraPath"
      ),
    },
    operation
  );
  if (rows.length !== 1) {
    routed.issues.push({
      code: rows.length === 0 ? "input_missing" : "role_conflict",
      inputKeys: rows.map((row) => row.inputKey),
      message: "Exactly one Camera path is required.",
    });
    return routed;
  }
  const row = rows[0];
  if (!row) {
    return routed;
  }
  if (
    row.shape !== "scalar" ||
    (row.intent.kind === "explicit" && row.intent.role !== "cameraPath")
  ) {
    routed.issues.push({
      code: "role_unsupported",
      inputKeys: [row.inputKey],
      message: "Camera requires one scalar Camera path.",
    });
    return routed;
  }
  if (row.materialization === "pending") {
    routed.pending = true;
    return routed;
  }
  const value = row.values[0];
  const camera = value?.cameraPath;
  const issue = camera
    ? cameraTrajectoryIssue(camera.keyframes)
    : "Camera path produced no valid trajectory.";
  const duration = camera?.durationSeconds;
  const supported = operation.constraints.cameraPath?.durationsSeconds;
  const explicit = request.settings.find(
    (setting) => setting.key === "duration"
  );
  if (
    row.values.length !== 1 ||
    !camera ||
    issue ||
    !Number.isFinite(duration) ||
    (supported?.kind === "known" &&
      !supported.value.includes(camera.durationSeconds)) ||
    (explicit && explicit.value !== duration)
  ) {
    routed.issues.push({
      code:
        explicit && explicit.value !== duration
          ? "setting_invalid"
          : "media_invalid",
      inputKeys: [row.inputKey],
      message:
        issue ??
        "Camera duration conflicts with the operation or explicit Duration.",
    });
    return routed;
  }
  if (value) {
    routed.assignments.push({
      inputKey: `${row.inputKey}:0`,
      connectionKey: row.inputKey,
      valueKey: value.valueKey,
      role: "cameraPath",
    });
  }
  return routed;
}
