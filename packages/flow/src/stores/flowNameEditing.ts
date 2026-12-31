import { atom } from "nanostores";

const flowNameEditing = atom<ReadonlySet<string>>(new Set<string>());

export const $flowNameEditing = flowNameEditing;

export function startNameEditing(nodeId: string): void {
  flowNameEditing.set(new Set([...flowNameEditing.get(), nodeId]));
}

export function stopNameEditing(nodeId: string): void {
  const next = new Set(flowNameEditing.get());
  next.delete(nodeId);
  flowNameEditing.set(next);
}

export function isNameEditing(nodeId: string): boolean {
  return flowNameEditing.get().has(nodeId);
}

export function resetFlowNameEditing(): void {
  flowNameEditing.set(new Set<string>());
}
