import { Rect } from "react-konva";
import { OUTSIDE_FRAME_FILL } from "@/components/Compositor/constants";
import type { FrameSize, StageView } from "@/components/Compositor/types";
import { outsideFrameRects } from "@/components/Compositor/utils/outsideFrameRects";

/** Washes everything outside the frame; it stays visible and editable underneath. */
export function OutsideFrameDim({
  view,
  box,
  frame,
}: {
  view: StageView;
  box: FrameSize;
  frame: FrameSize;
}) {
  return (
    <>
      {outsideFrameRects(view, box, frame).map((rect) => (
        <Rect
          fill={OUTSIDE_FRAME_FILL}
          height={rect.height}
          key={rect.side}
          listening={false}
          width={rect.width}
          x={rect.x}
          y={rect.y}
        />
      ))}
    </>
  );
}
