import type { FrameSize, StageView } from "@/components/Compositor/types";
import { visibleWorldRect } from "./visibleWorldRect";

export type OutsideFrameRect = {
  side: "top" | "bottom" | "left" | "right";
  x: number;
  y: number;
  width: number;
  height: number;
};

/** The four strips of visible workspace around the frame, in world pixels. */
export function outsideFrameRects(
  view: StageView,
  box: FrameSize,
  frame: FrameSize
): OutsideFrameRect[] {
  const world = visibleWorldRect(view, box);
  const width = world.maxX - world.minX;
  return [
    {
      side: "top",
      x: world.minX,
      y: world.minY,
      width,
      height: Math.max(0, -world.minY),
    },
    {
      side: "bottom",
      x: world.minX,
      y: frame.height,
      width,
      height: Math.max(0, world.maxY - frame.height),
    },
    {
      side: "left",
      x: world.minX,
      y: 0,
      width: Math.max(0, -world.minX),
      height: frame.height,
    },
    {
      side: "right",
      x: frame.width,
      y: 0,
      width: Math.max(0, world.maxX - frame.width),
      height: frame.height,
    },
  ];
}
