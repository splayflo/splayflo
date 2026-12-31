import { atom } from "nanostores";

const flowNodeAutoFocus = atom<string | null>(null);

export const $flowNodeAutoFocus = flowNodeAutoFocus;

/**
 * Marks a freshly created node as the one whose primary field takes focus, so
 * the user can type or paste straight away instead of clicking into it first.
 */
export function requestNodeAutoFocus(nodeId: string): void {
  flowNodeAutoFocus.set(nodeId);
}

/** Pure read — safe to call during render. */
export function isNodeAutoFocusRequested(nodeId: string): boolean {
  return flowNodeAutoFocus.get() === nodeId;
}

/**
 * Clears the request once the node has taken focus. Without this a later
 * remount of the same node — React Flow unmounts nodes scrolled out of view —
 * would steal focus again.
 */
export function clearNodeAutoFocus(nodeId: string): void {
  if (flowNodeAutoFocus.get() === nodeId) {
    flowNodeAutoFocus.set(null);
  }
}

export function resetFlowNodeAutoFocus(): void {
  flowNodeAutoFocus.set(null);
}
