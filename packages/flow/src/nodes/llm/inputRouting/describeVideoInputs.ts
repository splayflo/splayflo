import type {
  InputAssignment,
  InputRole,
  RoutingOperation,
} from "@splayflo/models/contracts/types";

/** What the selected video operation takes on Inputs and how to direct it. */
export function describeVideoInputs(
  operation: RoutingOperation | undefined,
  assignments: readonly InputAssignment[]
) {
  if (operation?.output.datatype !== "video") {
    return undefined;
  }
  const count = (noun: string, ...roles: InputRole[]) => {
    const total = assignments.filter((use) => roles.includes(use.role)).length;
    return `${total} ${noun}${total === 1 ? "" : "s"}`;
  };
  if (operation.strategy.id === "reference-video") {
    return {
      label: "Reference to video",
      emptyHint: "Connect a reference image or video.",
      userPlaceholder: "Describe the video. Type @ to insert a reference.",
      summary: `${count("image", "references")} · ${count("video", "referenceVideos")}`,
    };
  }
  if (operation.strategy.id === "reference-images") {
    return {
      label: "Reference to video",
      emptyHint:
        operation.inputs.references?.maxCount.kind === "known" &&
        operation.inputs.references.maxCount.value === 1
          ? "Connect one reference image."
          : "Connect one or more reference images.",
      userPlaceholder: "Describe the video. Type @ to insert a reference.",
      summary: count("image", "references"),
    };
  }
  if (operation.strategy.id === "boundary-frames") {
    const first = operation.inputs.firstFrame;
    const last = operation.inputs.lastFrame;
    const flexible = first?.minCount === 0 && last?.minCount === 0;
    const transition =
      last?.minCount === 1 ||
      (flexible &&
        assignments.some(({ role }) => role === "firstFrame") &&
        assignments.some(({ role }) => role === "lastFrame"));
    return {
      label: transition ? "Transition" : "Image to video",
      emptyHint: flexible
        ? "Connect a first frame, a last frame, or both."
        : transition
          ? "Connect a first and a last frame."
          : last
            ? "Connect a first frame and an optional last frame."
            : "Connect a first frame.",
      userPlaceholder: "Describe how the scene should move.",
      summary: count("frame", "firstFrame", "lastFrame"),
    };
  }
  if (operation.strategy.id === "text-prompt") {
    return {
      label: "Text to video",
      emptyHint: "Connect task text, or write a User prompt.",
      userPlaceholder: "Describe the video you want to generate.",
      summary: count("text input", "prompt"),
    };
  }
  if (
    operation.operationId === "video-edit" ||
    operation.operationId === "video-extend"
  ) {
    const edit = operation.operationId === "video-edit";
    return {
      label: edit ? "Edit video" : "Extend video",
      emptyHint: edit
        ? "Connect the video to edit."
        : "Connect the video to extend.",
      userPlaceholder: edit
        ? "Describe what to change in the source video."
        : "Describe what happens after the source video.",
      summary: count("source video", "sourceVideo"),
    };
  }
  return undefined;
}
