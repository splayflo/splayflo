import type { ColourAdjustment } from "@/components/Compositor/types";
import { adjustPixels } from "./adjustPixels";

/** A Konva filter function (Konva 10 accepts any `(imageData) => void`). */
export function adjustColoursFilter(
  adjustment: ColourAdjustment
): (imageData: Pick<ImageData, "data">) => void {
  return (imageData) => {
    adjustPixels(imageData.data, adjustment);
  };
}
