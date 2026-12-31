import type { ReorderGrab } from "./reorderDragOffset";

/**
 * The rank the pointer has carried the row to. A crossing fires at the half-way
 * mark between two slots, which is where the row's centre meets its
 * neighbour's.
 */
export function reorderDragRank(grab: ReorderGrab, pointerY: number): number {
  const steps = Math.round((pointerY - grab.grabY) / grab.pitch);
  return Math.min(Math.max(grab.grabRank + steps, 1), grab.count);
}
