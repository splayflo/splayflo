import type {
  ParallaxExportFormat,
  ParallaxSize,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export function exportFileName(
  format: ParallaxExportFormat,
  size: ParallaxSize,
  fps: number
): string {
  return `parallax-scene_${size.width}x${size.height}_${fps}fps.${format}`;
}
