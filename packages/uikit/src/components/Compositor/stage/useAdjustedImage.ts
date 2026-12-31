import type Konva from "konva";
import * as React from "react";
import type {
  CompositionImageSource,
  CompositionLayer,
} from "@/components/Compositor/types";
import { adjustedImageSize } from "@/components/Compositor/utils/adjustedImageSize";
import { adjustPixels } from "@/components/Compositor/utils/adjustPixels";
import { hasAdjustment } from "@/components/Compositor/utils/hasAdjustment";
import { layerNodeConfig } from "@/components/Compositor/utils/layerNodeConfig";

type Base = {
  element: HTMLImageElement;
  /** Everything the base pixels were drawn from. */
  key: string;
  pixels: ImageData;
  out: ImageData;
};

/**
 * The pixels of an adjusted layer, ready to draw: the cropped source at the
 * size it is shown at, with brightness, contrast and saturation applied.
 *
 * The editor used to hand Konva a `cache()` and a filter. Konva then read the
 * layer back from a GPU canvas, ran the filter and copied the result back on
 * every slider tick, which cost more than the rest of the tick together. Here
 * the cropped source is drawn and read once; a tick copies those pixels, adjusts
 * them in place and puts them into a canvas the stage draws as it would any
 * image. Returns undefined while the layer needs no adjustment.
 *
 * The export (`drawCompositionStage`) keeps Konva's filter; both run
 * `adjustPixels`.
 */
export function useAdjustedImage({
  imageRef,
  element,
  source,
  layer,
  previewing,
}: {
  imageRef: React.RefObject<Konva.Image | null>;
  element: HTMLImageElement | undefined;
  source: CompositionImageSource | undefined;
  layer: CompositionLayer;
  previewing: boolean;
}): HTMLCanvasElement | undefined {
  const [canvas, setCanvas] = React.useState<HTMLCanvasElement | null>(null);
  const base = React.useRef<Base | null>(null);
  const needed =
    hasAdjustment(layer) && element !== undefined && source !== undefined;
  const { brightness, contrast, saturation, width } = layer;
  const { x: cropX, y: cropY, width: cropW, height: cropH } = layer.crop;

  React.useLayoutEffect(() => {
    if (!(needed && element && source)) {
      base.current = null;
      setCanvas((current) => (current === null ? current : null));
      return;
    }
    const target = canvas ?? document.createElement("canvas");
    const context = target.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return;
    }
    const size = adjustedImageSize(
      { width, crop: { x: cropX, y: cropY, width: cropW, height: cropH } },
      source,
      previewing
    );
    const key = [
      source.width,
      source.height,
      cropX,
      cropY,
      cropW,
      cropH,
      size.width,
      size.height,
    ].join(":");
    try {
      if (base.current?.element !== element || base.current.key !== key) {
        target.width = size.width;
        target.height = size.height;
        context.imageSmoothingQuality = "high";
        const crop = layerNodeConfig(
          {
            ...layer,
            width,
            crop: { x: cropX, y: cropY, width: cropW, height: cropH },
          },
          source
        ).crop;
        if (crop) {
          context.drawImage(
            element,
            crop.x,
            crop.y,
            crop.width,
            crop.height,
            0,
            0,
            size.width,
            size.height
          );
        }
        base.current = {
          element,
          key,
          pixels: context.getImageData(0, 0, size.width, size.height),
          out: context.createImageData(size.width, size.height),
        };
      }
      const { pixels, out } = base.current;
      out.data.set(pixels.data);
      adjustPixels(out.data, { brightness, contrast, saturation });
      context.putImageData(out, 0, 0);
    } catch (error) {
      // A tainted canvas (an image without CORS) cannot be read back. Leave the
      // layer unadjusted rather than take the editor down.
      console.error("Could not adjust the layer's colours.", error);
      return;
    }
    if (canvas === null) {
      setCanvas(target);
    }
    imageRef.current?.getLayer()?.batchDraw();
  }, [
    needed,
    element,
    source,
    previewing,
    brightness,
    contrast,
    saturation,
    width,
    cropX,
    cropY,
    cropW,
    cropH,
    canvas,
    imageRef,
    layer,
  ]);

  return needed && canvas !== null ? canvas : undefined;
}
