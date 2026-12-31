import { atom } from "nanostores";

const flowNameHighlights = atom<ReadonlySet<string>>(new Set<string>());

export const $flowNameHighlights = flowNameHighlights;

export function markNameArrived(nodeId: string): void {
  flowNameHighlights.set(new Set([...flowNameHighlights.get(), nodeId]));
}

export function clearNameArrived(nodeId: string): void {
  const next = new Set(flowNameHighlights.get());
  next.delete(nodeId);
  flowNameHighlights.set(next);
}

export function resetFlowNameHighlights(): void {
  flowNameHighlights.set(new Set<string>());
}
