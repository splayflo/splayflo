import { useRef, useState } from "react";
import { cn } from "@/utils/cn";
import type { getMotionFraming } from "./utils/getMotionFraming";

type Props = {
  framing: ReturnType<typeof getMotionFraming>;
  onMove: (position: number) => void;
  onCommit: () => void;
};

/** The ruler and the draggable guide both use the travel available to the crop. */
export function MotionCropGuide({
  framing: { source, crop },
  onMove,
  onCommit,
}: Props) {
  const drag = useRef<{
    pointer: number;
    offset: number;
    start: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const travel = source.width - crop.width;
  const sourceX = (element: HTMLDivElement, clientX: number) => {
    const rect = element.getBoundingClientRect();
    return ((clientX - rect.left) * source.width) / Math.max(rect.width, 1);
  };
  const move = (point: number, offset: number) =>
    onMove(Math.max(0, Math.min(1, (point - offset) / travel)));
  const end = (pointer: number, canceled = false) => {
    if (drag.current?.pointer === pointer) {
      if (canceled) {
        onMove(drag.current.start / travel);
      }
      drag.current = null;
      setDragging(false);
      onCommit();
    }
  };
  return (
    <div
      aria-label="Portrait export window"
      aria-valuemax={travel}
      aria-valuemin={0}
      aria-valuenow={crop.x}
      aria-valuetext={`${crop.x} pixels from the left edge`}
      className="absolute inset-0 size-full touch-pan-y select-none rounded-media outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-dragging={dragging || undefined}
      data-slot="motion-crop-guide"
      onKeyDown={(event) => {
        if (event.key === "Escape" && drag.current) {
          event.preventDefault();
          event.stopPropagation();
          end(drag.current.pointer, true);
          return;
        }
        const step = event.shiftKey ? 10 : 1;
        const next = {
          ArrowLeft: crop.x - step,
          ArrowRight: crop.x + step,
          Home: 0,
          End: travel,
        };
        if (
          event.key === "ArrowLeft" ||
          event.key === "ArrowRight" ||
          event.key === "Home" ||
          event.key === "End"
        ) {
          event.preventDefault();
          move(next[event.key], 0);
          onCommit();
        }
      }}
      onLostPointerCapture={(event) => end(event.pointerId, true)}
      onPointerCancel={(event) => end(event.pointerId, true)}
      onPointerDown={(event) => {
        if (drag.current || event.button !== 0) {
          return;
        }
        const x = sourceX(event.currentTarget, event.clientX);
        const inside = x >= crop.x && x <= crop.x + crop.width;
        const offset = inside ? x - crop.x : crop.width / 2;
        drag.current = { pointer: event.pointerId, offset, start: crop.x };
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus();
        if (!inside) {
          move(x, offset);
        }
      }}
      onPointerMove={(event) => {
        if (drag.current?.pointer === event.pointerId) {
          move(
            sourceX(event.currentTarget, event.clientX),
            drag.current.offset
          );
        }
      }}
      onPointerUp={(event) => end(event.pointerId)}
      role="slider"
      tabIndex={0}
    >
      <svg
        aria-hidden="true"
        className="block size-full"
        viewBox={`0 0 ${source.width} ${source.height}`}
      >
        <title>Drag the portrait export window</title>
        <path
          className={cn(
            "fill-black/15",
            dragging ? "cursor-grabbing" : "cursor-crosshair"
          )}
          d={`M0 0h${crop.x}v${source.height}H0z M${crop.x + crop.width} 0H${source.width}v${source.height}H${crop.x + crop.width}z`}
        />
        <rect
          className={cn(
            "fill-transparent stroke-black/65",
            dragging ? "cursor-grabbing" : "cursor-grab"
          )}
          data-draggable=""
          height={crop.height}
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
          width={crop.width}
          x={crop.x}
        />
        <rect
          className="pointer-events-none fill-none stroke-white/90"
          height={crop.height}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          width={crop.width}
          x={crop.x}
        />
      </svg>
    </div>
  );
}
