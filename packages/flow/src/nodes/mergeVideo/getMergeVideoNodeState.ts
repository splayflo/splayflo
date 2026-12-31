import type { NodeState } from "@splayflo/uikit";
import type { MergeVideoPlan } from "./types";

export function getMergeVideoNodeState({
  plan,
  storedKey,
  hasMedia,
  rendering,
  failure,
}: {
  plan: MergeVideoPlan;
  storedKey: string | null;
  hasMedia: boolean;
  rendering: boolean;
  failure: { key: string; error: string } | null;
}): { state: NodeState; status: string | null } {
  if (plan.kind === "empty") {
    return { state: "idle", status: null };
  }
  if (plan.kind === "blocked") {
    return { state: "error", status: plan.error };
  }
  if (rendering) {
    return { state: "running", status: "Rendering…" };
  }
  if (plan.kind === "waiting") {
    return { state: "ready", status: `Waiting for input ${plan.index}` };
  }
  if (failure !== null && failure.key === plan.renderKey) {
    return { state: "error", status: failure.error };
  }
  if (hasMedia && storedKey === plan.renderKey) {
    return { state: "complete", status: null };
  }
  return {
    state: "ready",
    status: hasMedia ? "Render to update" : "Not rendered yet",
  };
}
