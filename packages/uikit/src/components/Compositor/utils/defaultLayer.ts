import { FULL_CROP } from "@/components/Compositor/constants";
import type {
  CompositionImageSource,
  CompositionLayer,
  FramePresetId,
} from "@/components/Compositor/types";
import { fitLayer } from "./fitLayer";

export function defaultLayer(
  id: string,
  image: { source?: Pick<CompositionImageSource, "width" | "height"> },
  frame: FramePresetId
): CompositionLayer {
  const fitted = fitLayer({ crop: FULL_CROP }, image.source, frame, "fit");
  return {
    id,
    ...fitted,
    flipX: false,
    flipY: false,
    opacity: 1,
    crop: { ...FULL_CROP },
    brightness: 0,
    contrast: 0,
    saturation: 0,
    hidden: false,
  };
}
