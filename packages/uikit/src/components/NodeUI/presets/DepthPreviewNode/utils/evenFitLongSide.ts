import type { DepthImageSize } from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";

/** The size scaled down so its long side is at most `longSide`, each side even (H.264 needs it), never below 2. */
export function evenFitLongSide(
  size: DepthImageSize,
  longSide: number
): DepthImageSize {
  const scale = Math.min(1, longSide / Math.max(size.width, size.height));
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  return { width: even(size.width * scale), height: even(size.height * scale) };
}
