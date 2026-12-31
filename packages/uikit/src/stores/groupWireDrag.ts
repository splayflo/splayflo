import { atom, computed } from "nanostores";
import type {
  GroupWireConnection,
  GroupWireEnd,
} from "@/stores/groupWireTypes";

/**
 * The group drag, written only by flow's `useGroupWireDrag`. The pointer is in
 * client pixels and changes every animation frame, so only small components
 * subscribe to this atom. The editor-level gravity subscribes to
 * `$groupWireDragActive` and reads this one with `.get()` inside its loop.
 */
export type GroupWireDrag = {
  originNodeId: string | null;
  origin: { x: number; y: number };
  pointer: { x: number; y: number };
  isValidTarget: (end: GroupWireEnd) => boolean;
  planFor: (end: GroupWireEnd) => readonly GroupWireConnection[];
};

export const $groupWireDrag = atom<GroupWireDrag | null>(null);
export const $groupWireDragActive = computed(
  $groupWireDrag,
  (drag) => drag !== null
);
