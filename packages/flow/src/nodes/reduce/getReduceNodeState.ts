import type { ReduceStateInput } from "./types";

export function getReduceNodeState({
  isWired,
  hasValue,
}: ReduceStateInput): "idle" | "ready" | "complete" {
  if (!isWired) {
    return "idle";
  }
  return hasValue ? "complete" : "ready";
}
