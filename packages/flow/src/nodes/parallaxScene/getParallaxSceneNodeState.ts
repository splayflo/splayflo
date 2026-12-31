import type { NodeState, SceneStatus } from "@splayflo/uikit";
import type { ScenePlan } from "./types";

/**
 * The state the canvas and a cascade read, and the problem the card shows
 * first (spec, "Messages"). `ready` while an image is still coming or the
 * video or the frames are missing or out of date, so a cascade runs it;
 * `complete` only while both are current. A camera that needs a depth map
 * is a warning, not an error: the scene loads and edits, only Render is off,
 * and it stays `ready`, so a cascade runs the node and its runner says why.
 */
export function getParallaxSceneNodeState({
  plan,
  storedKey,
  hasMedia,
  storedFramesKey,
  hasFrames,
  rendering,
  failure,
  loadError,
  cameraBlock,
}: {
  plan: ScenePlan;
  storedKey: string | null;
  hasMedia: boolean;
  storedFramesKey: string | null;
  hasFrames: boolean;
  rendering: boolean;
  failure: { key: string; error: string } | null;
  loadError: string | null;
  /** The loaded frame's words when the camera moves and the wired depth map gives no depth; null otherwise. */
  cameraBlock: string | null;
}): { state: NodeState; problem: SceneStatus | null } {
  if (plan.kind === "empty") {
    return { state: "idle", problem: null };
  }
  if (plan.kind === "blocked") {
    return { state: "error", problem: { text: plan.error, tone: "danger" } };
  }
  if (rendering) {
    return { state: "running", problem: null };
  }
  if (plan.kind === "waiting") {
    return { state: "ready", problem: { text: plan.message, tone: "muted" } };
  }
  if (loadError !== null) {
    return { state: "error", problem: { text: loadError, tone: "danger" } };
  }
  // The plan's words first: it knows when no map is wired, while the loaded
  // frame can still be the last scene's.
  const block = plan.renderBlock ?? cameraBlock;
  if (block !== null) {
    return { state: "ready", problem: { text: block, tone: "warning" } };
  }
  if (failure !== null && failure.key === plan.renderKey) {
    return { state: "error", problem: null };
  }
  if (
    hasMedia &&
    storedKey === plan.renderKey &&
    hasFrames &&
    storedFramesKey === plan.renderKey
  ) {
    return { state: "complete", problem: null };
  }
  return { state: "ready", problem: null };
}
