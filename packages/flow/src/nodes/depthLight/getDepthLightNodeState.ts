import type { NodeState } from "@splayflo/uikit";
import type { DepthLightPlan } from "./types";

/**
 * The state the canvas and a cascade read, and the problem the card shows
 * first. `ready` while an image is still coming or the video or the frames are
 * missing or out of date, so a cascade runs it; `complete` only while both
 * are current; `error` for a pair that cannot draw and for a render that
 * failed at a current key, which is not tried again until Render or a runner.
 */
export function getDepthLightNodeState({
  plan,
  storedKey,
  hasMedia,
  storedFramesKey,
  hasFrames,
  rendering,
  failure,
  loadError,
}: {
  plan: DepthLightPlan;
  storedKey: string | null;
  hasMedia: boolean;
  storedFramesKey: string | null;
  hasFrames: boolean;
  rendering: boolean;
  failure: { key: string; error: string } | null;
  /** Why the pair could not be drawn on this device (a missing file, a browser without WebGL 2 float targets). */
  loadError: string | null;
}): {
  state: NodeState;
  problem: { text: string; tone: "muted" | "warning" | "danger" } | null;
} {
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
  if (
    failure !== null &&
    (failure.key === plan.renderKey || failure.key === plan.framesKey)
  ) {
    return { state: "error", problem: null };
  }
  if (
    hasMedia &&
    storedKey === plan.renderKey &&
    hasFrames &&
    storedFramesKey === plan.framesKey
  ) {
    return { state: "complete", problem: null };
  }
  return { state: "ready", problem: null };
}
