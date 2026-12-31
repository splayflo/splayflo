import type {
  InputAssignment,
  InputPlan,
  PendingInputRole,
  RoutingIssue,
  RoutingRegistry,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { KEYFRAME_COLLECTION_MESSAGE } from "./constants";
import { keyframeIssues } from "./keyframeIssues";
import { omniReferenceWarnings } from "./omniReferenceWarnings";
import { routeBoundaryFrames } from "./routeBoundaryFrames";
import { routeCameraMotion } from "./routeCameraMotion";
import { routeKeyframes } from "./routeKeyframes";
import { routeMessageContent } from "./routeMessageContent";
import { routeReferenceImages } from "./routeReferenceImages";
import { routeSingleImage } from "./routeSingleImage";
import { routeSingleVideo } from "./routeSingleVideo";
import { routeTextPrompt } from "./routeTextPrompt";
import { selectImageVariant } from "./selectImageVariant";
import { validateInputPlan } from "./validateInputPlan";

export function resolveOperation(
  registry: RoutingRegistry,
  request: RoutingRequest
): InputPlan {
  const model = registry.lookupApprovedModel(request.modelRef);
  const policy = model?.selectionPolicy.outputs.find(
    (output) => output.modality === request.outputModality
  );
  const included = request.connections.filter(
    (connection) => connection.intent.kind !== "excluded"
  );
  const camera = included.some(
    (connection) =>
      connection.datatype === "cameraPath" ||
      (connection.intent.kind === "explicit" &&
        connection.intent.role === "cameraPath")
  );
  const image = included.some((connection) => connection.datatype === "image");
  // A model with a keyframes operation takes each picture on its own wire: a
  // collection row is refused and left out of what the router and the count see.
  const collections = policy?.keyframesOperationId
    ? included.filter(
        (connection) =>
          connection.datatype === "image" && connection.shape === "collection"
      )
    : [];
  const routedRequest: RoutingRequest =
    collections.length > 0
      ? {
          ...request,
          connections: request.connections.filter(
            (connection) => !collections.includes(connection)
          ),
        }
      : request;
  const refused: RoutingIssue[] = collections.map((row) => ({
    code: "role_unsupported",
    inputKeys: [row.inputKey],
    message: KEYFRAME_COLLECTION_MESSAGE,
  }));
  const pictures = included.filter(
    (connection) =>
      connection.datatype === "image" && !collections.includes(connection)
  ).length;
  const operationId = camera
    ? policy?.cameraOperationId
    : policy && (policy.referenceOperationId || policy.transitionOperationId)
      ? selectImageVariant(policy, included)
      : policy?.keyframesOperationId && pictures >= 2
        ? policy.keyframesOperationId
        : image
          ? (policy?.imageOperationId ?? policy?.defaultOperationId)
          : policy?.defaultOperationId;
  const operation = model?.operations.find(
    (item) => item.operationId === operationId
  );
  if (!operation) {
    return {
      state: "blocked",
      modelRef: request.modelRef,
      operationId,
      assignments: [],
      warnings: [],
      issues: [
        {
          code: model ? "operation_unapproved" : "model_unapproved",
          inputKeys: included.map((row) => row.inputKey),
          message: "No approved operation matches these inputs.",
        },
      ],
    };
  }
  const routed: {
    assignments: InputAssignment[];
    issues: RoutingIssue[];
    pending: boolean;
    pendingRoles?: PendingInputRole[];
  } =
    operation.strategy.id === "single-image"
      ? routeSingleImage(routedRequest, operation)
      : operation.strategy.id === "single-video"
        ? routeSingleVideo(routedRequest, operation)
        : operation.strategy.id === "text-prompt"
          ? routeTextPrompt(routedRequest, operation)
          : operation.strategy.id === "reference-images"
            ? routeReferenceImages(routedRequest, operation)
            : operation.strategy.id === "boundary-frames"
              ? routeBoundaryFrames(routedRequest, operation)
              : operation.strategy.id === "camera-motion"
                ? routeCameraMotion(routedRequest, operation)
                : operation.strategy.id === "keyframes"
                  ? routeKeyframes(routedRequest, operation)
                  : routeMessageContent(routedRequest, operation);
  const settings = [...request.settings];
  const cameraValue = included
    .flatMap((row) => row.values)
    .find((value) => value.cameraPath)?.cameraPath;
  if (
    operation.strategy.id === "camera-motion" &&
    cameraValue &&
    !settings.some((setting) => setting.key === "duration")
  ) {
    settings.push({
      key: "duration",
      value: cameraValue.durationSeconds,
      origin: "generated",
    });
  }
  for (const [key, domain] of Object.entries(operation.settings)) {
    if (
      !settings.some((setting) => setting.key === key) &&
      domain.default.kind === "value"
    ) {
      settings.push({
        key,
        value: domain.default.value,
        origin: "operation-default",
      });
    }
  }
  const issues = [
    ...refused,
    ...routed.issues,
    ...validateInputPlan(
      operation,
      { ...routedRequest, settings },
      routed.assignments,
      routed.pendingRoles
    ),
    ...(operation.strategy.id === "keyframes"
      ? keyframeIssues(routed.assignments, settings)
      : []),
  ];
  const base = {
    modelRef: request.modelRef,
    operationId: operation.operationId,
    contract: operation.contract,
    assignments: routed.assignments,
    ...(routed.pendingRoles?.length
      ? { pendingRoles: routed.pendingRoles }
      : {}),
    warnings:
      issues.length === 0 &&
      operation.modelRef === "fal:google/gemini-omni-flash/v1.2" &&
      operation.strategy.id === "reference-video"
        ? omniReferenceWarnings(included, settings)
        : [],
  };
  if (issues.length > 0) {
    return { ...base, state: "blocked", issues };
  }
  if (routed.pending) {
    return {
      ...base,
      state: "pending",
      issues: [
        {
          code: "source_pending",
          inputKeys: included
            .filter((connection) => connection.materialization === "pending")
            .map((connection) => connection.inputKey),
          message: "Waiting for included inputs.",
        },
      ],
    };
  }
  return { ...base, state: "ready", settings };
}
