import { atom } from "nanostores";
import type {
  GroupWireConnection,
  GroupWireEnd,
} from "@/stores/groupWireTypes";

/**
 * Written only by gravity, from one measurement per frame: the nearest valid
 * target, the cursor's distance to its live position, whether that is a
 * snap, and the plan for it. `null` when no target is in range and when no
 * group drag runs.
 */
export type GroupWireProximity = {
  target: GroupWireEnd;
  distance: number;
  snapped: boolean;
  connections: readonly GroupWireConnection[];
};

export const $groupWireProximity = atom<GroupWireProximity | null>(null);
