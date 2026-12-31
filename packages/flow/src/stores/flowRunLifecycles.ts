import { atom } from "nanostores";

export type RunLifecycle =
  | { status: "idle" }
  | { status: "running" }
  | { status: "error"; error: string };

export type RunLifecycleEvent =
  | { type: "start" }
  | { type: "succeed" }
  | { type: "fail"; error: string }
  | { type: "reset" };

export function nextRunLifecycle(
  state: RunLifecycle,
  event: RunLifecycleEvent
): RunLifecycle {
  switch (event.type) {
    case "start":
      return { status: "running" };
    case "succeed":
      return state.status === "running" ? { status: "idle" } : state;
    case "fail":
      return state.status === "running"
        ? { status: "error", error: event.error }
        : state;
    case "reset":
      return { status: "idle" };
    default:
      return state;
  }
}

export const $flowRunLifecycles = atom<Record<string, RunLifecycle>>({});

export function runLifecycleFor(nodeId: string): RunLifecycle {
  return $flowRunLifecycles.get()[nodeId] ?? { status: "idle" };
}

export function dispatchRunLifecycle(
  nodeId: string,
  event: RunLifecycleEvent
): void {
  const current = $flowRunLifecycles.get();
  const prev = current[nodeId] ?? { status: "idle" };
  const next = nextRunLifecycle(prev, event);
  if (next === prev) {
    return;
  }
  $flowRunLifecycles.set({ ...current, [nodeId]: next });
}

export function resetFlowRunLifecycles(): void {
  $flowRunLifecycles.set({});
}
