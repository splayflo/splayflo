import { ZOOM_MAX, ZOOM_MIN } from "@/components/Compositor/constants";
import type { FrameSize, StageView } from "@/components/Compositor/types";

export function fitView(
  box: FrameSize,
  frame: FrameSize,
  margin: number
): StageView {
  const raw = Math.min(
    (box.width - 2 * margin) / frame.width,
    (box.height - 2 * margin) / frame.height
  );
  const scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, raw));
  return {
    scale,
    x: (box.width - frame.width * scale) / 2,
    y: (box.height - frame.height * scale) / 2,
  };
}
