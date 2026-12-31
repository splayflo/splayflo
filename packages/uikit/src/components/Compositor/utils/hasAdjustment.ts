import type { ColourAdjustment } from "@/components/Compositor/types";

export function hasAdjustment(adjustment: ColourAdjustment): boolean {
  return (
    adjustment.brightness !== 0 ||
    adjustment.contrast !== 0 ||
    adjustment.saturation !== 0
  );
}
