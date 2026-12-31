import type {
  InputAssignment,
  RoutingIssue,
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";

export function routeMessageContent(
  request: RoutingRequest,
  operation: RoutingOperation
): {
  assignments: InputAssignment[];
  issues: RoutingIssue[];
  pending: boolean;
} {
  const assignments: InputAssignment[] = [];
  const issues: RoutingIssue[] = [];
  let pending = false;
  let task = request.user.trim() !== "";
  let images = 0;
  let videos = 0;
  const imageKeys: string[] = [];
  const videoKeys: string[] = [];
  const referenceVideo = operation.strategy.id === "reference-video";
  const imageRole =
    operation.strategy.id === "reference-images" || referenceVideo
      ? "references"
      : "messageImages";
  const imageInput = operation.inputs[imageRole];
  const policy = operation.textPolicy;
  if (policy.kind === "none") {
    return {
      assignments,
      issues: [
        {
          code: "text_unsupported",
          inputKeys: [],
          message: "Text policy is unavailable.",
        },
      ],
      pending,
    };
  }
  if (request.context.trim() && policy.context === "reject") {
    issues.push({
      code: "text_unsupported",
      inputKeys: [],
      message: "Context is not supported.",
    });
  }
  for (const connection of request.connections) {
    if (connection.intent.kind === "excluded") {
      continue;
    }
    const role =
      connection.datatype === "text"
        ? "prompt"
        : connection.datatype === "video"
          ? "referenceVideos"
          : imageRole;
    if (
      connection.datatype === "audio" ||
      connection.datatype === "cameraPath" ||
      (connection.datatype === "video" && !operation.inputs.referenceVideos) ||
      (connection.datatype === "image" && !imageInput) ||
      (connection.intent.kind === "explicit" && connection.intent.role !== role)
    ) {
      issues.push({
        code: "role_unsupported",
        inputKeys: [connection.inputKey],
        message: "This input has no supported destination.",
      });
      continue;
    }
    if (connection.datatype === "image") {
      imageKeys.push(connection.inputKey);
    } else if (connection.datatype === "video") {
      videoKeys.push(connection.inputKey);
    }
    if (connection.materialization === "pending") {
      pending = true;
      if (connection.datatype === "text") {
        task = true;
      } else if (connection.datatype === "video") {
        videos++;
      } else if (referenceVideo) {
        images++;
      }
      continue;
    }
    if (connection.values.length === 0) {
      issues.push({
        code: "input_empty",
        inputKeys: [connection.inputKey],
        message: "Included input produced nothing.",
      });
    }
    for (const [index, value] of connection.values.entries()) {
      if (
        value.datatype !== connection.datatype ||
        (value.datatype === "text" && !value.text?.trim())
      ) {
        issues.push({
          code: "input_empty",
          inputKeys: [connection.inputKey],
          message: "Included input produced nothing or has the wrong type.",
        });
        continue;
      }
      if (value.datatype === "text") {
        task = true;
      } else if (value.datatype === "video") {
        videos++;
      } else {
        images++;
      }
      assignments.push({
        inputKey: `${connection.inputKey}:${index}`,
        connectionKey: connection.inputKey,
        valueKey: value.valueKey,
        role,
      });
    }
  }
  const required =
    policy.kind === "messages"
      ? policy.userText === "required"
      : policy.requirement === "required";
  if (!task && required) {
    issues.push({
      code: "input_missing",
      inputKeys: [],
      message:
        operation.output.datatype === "video" && policy.kind === "prompt"
          ? "Describe the video in User or connect task text."
          : operation.output.datatype === "image" && policy.kind === "prompt"
            ? "Add an image prompt in User or connect prompt text."
            : "Task text or a supported image is required; Context alone is not a task.",
    });
  }
  if (imageInput && !pending && images < imageInput.minCount) {
    const noun = imageRole === "references" ? "reference image" : "image";
    issues.push({
      code: "input_missing",
      inputKeys: [],
      message:
        imageInput.minCount === 1
          ? `Connect ${noun === "image" ? "an image" : "a reference image"} to Inputs.`
          : `Connect at least ${imageInput.minCount} ${noun}s to Inputs.`,
    });
  }
  if (
    imageInput?.maxCount.kind === "known" &&
    images > imageInput.maxCount.value
  ) {
    issues.push({
      code: "too_many_inputs",
      inputKeys: imageKeys,
      message: `${images} images connected; this model accepts at most ${imageInput.maxCount.value}. Adjust Reduce or exclude this input.`,
    });
  }
  if (
    imageInput?.hostMaxCount?.kind === "known" &&
    images > imageInput.hostMaxCount.value
  ) {
    issues.push({
      code: "too_many_inputs",
      inputKeys: imageKeys,
      message: `${images} images connected; this host accepts at most ${imageInput.hostMaxCount.value}. Adjust Reduce or exclude this input.`,
    });
  }
  if (referenceVideo) {
    if (images + videos === 0) {
      issues.push({
        code: "input_missing",
        inputKeys: [],
        message: "Connect a reference image or video to Inputs.",
      });
    }
    const maximum = operation.inputs.referenceVideos?.maxCount.value;
    if (maximum !== undefined && videos > maximum) {
      issues.push({
        code: "too_many_inputs",
        inputKeys: videoKeys,
        message: `${videos} reference videos connected. This model accepts up to ${maximum}.`,
      });
    }
  }
  return { assignments, issues, pending };
}
