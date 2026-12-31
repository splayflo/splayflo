import { PEN_ERASER_BUTTON } from "../constants";

type CutPointer = {
  pointerType: string;
  button: number;
  altKey: boolean;
  isPrimary: boolean;
};

/**
 * Whether a press starts a wire cut.
 *
 * - Alt (Option on a Mac) with the main mouse button: anywhere on the canvas,
 *   as before.
 * - With the scissors on, any pointer; with a pen, its tip or its eraser end
 *   whether the scissors are on or not. These start only on empty canvas or
 *   on a wire, so the cards and a wire's own buttons keep their presses.
 * - A second finger or pen is a pinch, never a cut.
 */
export function startsWireCut(
  target: EventTarget | null,
  pointer: CutPointer,
  scissors: boolean
): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  if (pointer.pointerType !== "mouse" && !pointer.isPrimary) {
    return false;
  }
  const pen = pointer.pointerType === "pen";
  const eraser = pen && pointer.button === PEN_ERASER_BUTTON;
  if (pointer.button !== 0 && !eraser) {
    return false;
  }
  if (pointer.altKey && !pen) {
    return target.closest(".react-flow__pane") !== null;
  }
  if (!(scissors || pen)) {
    return false;
  }
  if (target.classList.contains("react-flow__pane")) {
    return true;
  }
  return (
    target.closest(".react-flow__edge") !== null &&
    target.closest("button") === null
  );
}
