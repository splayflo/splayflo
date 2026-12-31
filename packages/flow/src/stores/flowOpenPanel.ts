import { atom } from "nanostores";

/**
 * The node whose kind's panel is open beside the canvas, by id, or null.
 * One panel at a time: `FlowEditor`'s `NodePanelLayer` renders it.
 */
export const $flowOpenPanel = atom<string | null>(null);

/** Opens a node's panel, replacing the one open before. */
export function openFlowPanel(nodeId: string): void {
  $flowOpenPanel.set(nodeId);
}

/** The panel's own close, its node leaving the canvas, or the editor unmounting. */
export function closeFlowPanel(): void {
  $flowOpenPanel.set(null);
}

export function resetFlowOpenPanel(): void {
  $flowOpenPanel.set(null);
}
