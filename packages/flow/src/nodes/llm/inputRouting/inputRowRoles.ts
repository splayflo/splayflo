import type {
  InputRole,
  RoutingModel,
  RoutingOperation,
} from "@splayflo/models/contracts/types";

/** Include image roles that can select another operation on the same model. */
export function inputRowRoles(
  datatype: string,
  operation: RoutingOperation | undefined,
  model?: RoutingModel
): InputRole[] {
  if (datatype === "image" || datatype === "video") {
    const roles: InputRole[] =
      datatype === "image"
        ? [
            "sourceImage",
            "references",
            "firstFrame",
            "lastFrame",
            "messageImages",
            "keyframes",
          ]
        : ["sourceVideo", "referenceVideos"];
    const video = model?.selectionPolicy.outputs.find(
      (output) => output.modality === "video"
    );
    const alternatives =
      datatype === "image" &&
      (video?.transitionOperationId || video?.referenceOperationId)
        ? (model?.operations.filter(({ operationId }) =>
            [
              video.imageOperationId,
              video.transitionOperationId,
              video.referenceOperationId,
            ].includes(operationId)
          ) ?? [])
        : [];
    return roles.filter(
      (role) =>
        (operation !== undefined && Object.hasOwn(operation.inputs, role)) ||
        alternatives.some((candidate) => Object.hasOwn(candidate.inputs, role))
    );
  }
  if (datatype === "cameraPath") {
    return operation?.inputs.cameraPath ? ["cameraPath"] : [];
  }
  return operation?.textPolicy.kind !== "none" ? ["prompt"] : [];
}
