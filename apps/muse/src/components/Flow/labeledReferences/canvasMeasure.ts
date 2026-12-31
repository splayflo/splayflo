import {
  LABEL_FONT_FAMILY,
  LABEL_FONT_WEIGHT,
} from "@/components/Flow/labeledReferences/constants";
import type { MeasureText } from "@/components/Flow/labeledReferences/types";

type MeasureContext = Pick<CanvasRenderingContext2D, "font" | "measureText">;

let shared: MeasureContext | null | undefined;

function measureContext(): MeasureContext | null {
  if (shared === undefined) {
    shared =
      typeof OffscreenCanvas === "undefined"
        ? document.createElement("canvas").getContext("2d")
        : new OffscreenCanvas(1, 1).getContext("2d");
  }
  return shared;
}

/**
 * Measures a label line in the label font. The font must already be loaded
 * (Muse's body font is the same face); `capHeight` is the ascent of "H".
 */
export const canvasMeasure: MeasureText = (text, fontSizePx) => {
  const context = measureContext();
  if (!context) {
    throw new Error("This device cannot measure label text");
  }
  context.font = `${LABEL_FONT_WEIGHT} ${fontSizePx}px ${LABEL_FONT_FAMILY}`;
  return {
    width: context.measureText(text).width,
    capHeight: context.measureText("H").actualBoundingBoxAscent,
  };
};
