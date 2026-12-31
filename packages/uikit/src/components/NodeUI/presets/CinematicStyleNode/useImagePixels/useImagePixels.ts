import { useEffect, useState } from "react";
import { loadStageImage } from "@/components/NodeUI/presets/utils/loadStageImage";
import { PICK, type PixelGrid } from "@/utils/color";

/** The picture's pixels, read once per source at most `PICK.sampleSize` on
 *  its long side: enough to pick colors, small enough to read in a frame.
 *  Undefined while loading, and where a canvas cannot be read. */
export function useImagePixels(src: string | undefined): PixelGrid | undefined {
  const [grid, setGrid] = useState<{ src: string; grid: PixelGrid }>();
  useEffect(() => {
    if (src === undefined) {
      return;
    }
    const controller = new AbortController();
    loadStageImage(src, controller.signal)
      .then((image) => {
        const scale = Math.min(
          1,
          PICK.sampleSize / Math.max(image.naturalWidth, image.naturalHeight, 1)
        );
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (context === null) {
          return;
        }
        context.drawImage(image, 0, 0, width, height);
        const { data } = context.getImageData(0, 0, width, height);
        setGrid({ src, grid: { data, width, height } });
      })
      .catch(() => {
        // An aborted or failed load leaves no pixels; the card says so.
      });
    return () => controller.abort();
  }, [src]);
  return grid !== undefined && grid.src === src ? grid.grid : undefined;
}
