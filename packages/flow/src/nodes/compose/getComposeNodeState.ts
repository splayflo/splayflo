import type { NodeState } from "@splayflo/uikit";
import { COMPOSE_NOT_RENDERED } from "./constants";
import type { ComposePlan } from "./types";

/**
 * The state the canvas and a cascade read, and the line the card shows (spec,
 * "Rendering and freshness"). `ready` while the render is missing or out of
 * date, so a cascade renders Compose before what it feeds.
 */
export function getComposeNodeState({
  plan,
  storedKey,
  hasRender,
  rendering,
  failure,
}: {
  plan: ComposePlan;
  storedKey: string | null;
  hasRender: boolean;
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
    return { state: "ready", status: plan.message };
  }
  if (failure !== null && failure.key === plan.renderKey) {
    return { state: "error", status: failure.error };
  }
  if (hasRender && storedKey === plan.renderKey) {
    return { state: "complete", status: null };
  }
  return {
    state: "ready",
    status: hasRender ? "Out of date" : COMPOSE_NOT_RENDERED,
  };
}
