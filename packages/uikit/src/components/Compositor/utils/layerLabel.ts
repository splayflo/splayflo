import { MISSING_IMAGE_LABEL } from "@/components/Compositor/constants";
import type { CompositionImage } from "@/components/Compositor/types";

export function layerLabel(
  layerId: string,
  images: readonly CompositionImage[]
): string {
  return (
    images.find((image) => image.id === layerId)?.label ?? MISSING_IMAGE_LABEL
  );
}
