import type { LongPressTarget } from "./types";

/**
 * What a touch-and-hold on `target` starts: a marquee on the empty pane, or
 * nothing. A hold on a wire used to start a cut; the scissors button and the
 * pen cut wires now (`useEdgeSlice`).
 */
export function classifyLongPressTarget(
  target: EventTarget | null
): LongPressTarget | null {
  if (
    target instanceof Element &&
    target.classList.contains("react-flow__pane")
  ) {
    return { kind: "pane" };
  }
  return null;
}
