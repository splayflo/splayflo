import { PINCH_WHEEL_RATE } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { ParallaxPoint } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export type WheelInput =
  | { kind: "pinch"; factor: number }
  | { kind: "pan"; delta: ParallaxPoint }
  | { kind: "scroll"; deltaY: number };

/** Pixels in one line of a wheel that counts in lines (`WheelEvent.DOM_DELTA_LINE`). */
const LINE_PX = 16;
/** A page when the picture's height is not known. */
const PAGE_FALLBACK_PX = 800;

/**
 * What a wheel event over the picture means. A browser reports a trackpad
 * pinch as a wheel event with ctrlKey (spreading has a negative deltaY, a
 * factor above 1); Shift makes it a pan, the content moving against the
 * wheel; anything else is a scroll, which a trackpad's two-finger swipe and a
 * mouse wheel share. Alt is read by the editor, not here. A wheel that counts
 * in lines (Firefox's mouse wheel) or pages is turned into pixels first: 16
 * a line, and `pageHeight` (the picture's height) a page.
 */
export function classifyWheel(
  event: {
    deltaX: number;
    deltaY: number;
    deltaMode: number;
    ctrlKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
  },
  pageHeight?: number
): WheelInput {
  let unit = 1;
  if (event.deltaMode === 1) {
    unit = LINE_PX;
  } else if (event.deltaMode === 2) {
    unit = pageHeight && pageHeight > 0 ? pageHeight : PAGE_FALLBACK_PX;
  }
  const deltaX = event.deltaX * unit;
  const deltaY = event.deltaY * unit;
  if (event.ctrlKey) {
    return {
      kind: "pinch",
      factor: Math.exp(-deltaY * PINCH_WHEEL_RATE),
    };
  }
  if (event.shiftKey) {
    return { kind: "pan", delta: { x: -deltaX, y: -deltaY } };
  }
  return { kind: "scroll", deltaY };
}
