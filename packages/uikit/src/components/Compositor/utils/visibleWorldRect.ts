import type {
  FrameSize,
  PositionBox,
  StageView,
} from "@/components/Compositor/types";

export function visibleWorldRect(view: StageView, box: FrameSize): PositionBox {
  return {
    minX: -view.x / view.scale,
    minY: -view.y / view.scale,
    maxX: (box.width - view.x) / view.scale,
    maxY: (box.height - view.y) / view.scale,
  };
}
