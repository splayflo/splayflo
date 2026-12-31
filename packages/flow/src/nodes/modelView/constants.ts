import type { NodeState } from "@splayflo/uikit";

/** The node kind. */
export const MODEL_VIEW_KIND = "modelView";

/** The header's word for each state, on Model View and 3D Object. */
export const MODEL_VIEW_STATE_LABELS = {
  idle: "IDLE",
  ready: "READY",
  running: "RUNNING",
  complete: "COMPLETE",
  error: "ERROR",
  dirty: "STALE",
} satisfies Record<NodeState, string>;

/** Every word the node writes (spec, "Model View"). */
export const MODEL_VIEW_MESSAGES = {
  title: "Model View",
  modelSocket: "Model",
  output: "View",
  nothingWired: "Nothing wired yet",
  runToMake: "Run to make a model",
  rendering: "Rendering the view…",
  drawAgain: "Draw again",
  viewFailedPrefix: "The view could not be drawn: ",
  viewAlt: "The model, drawn from its current angle",
  glb: "GLB",
  fbx: "FBX",
} satisfies Record<string, string>;
