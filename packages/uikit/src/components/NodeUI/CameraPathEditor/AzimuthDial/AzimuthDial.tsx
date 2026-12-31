import { CAMERA_TRAJECTORY_LIMITS } from "@splayflo/models";
import * as React from "react";
import { azimuthViewLabel } from "@/components/NodeUI/CameraPathEditor/utils/azimuthViewLabel";
import { unwrapAzimuth } from "@/components/NodeUI/CameraPathEditor/utils/unwrapAzimuth";
import { cn } from "@/utils/cn";

const RING_RADIUS = 26;
const TICK_LENGTH = 4;
const KNOB_RADIUS = 5;
const TICK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const KEY_STEP = 1;
const KEY_STEP_LARGE = 15;
const DEGREES_PER_RADIAN = 180 / Math.PI;
/** fal's cap on total azimuth travel bounds any one keyframe's azimuth too. */
const AZIMUTH_BOUND = CAMERA_TRAJECTORY_LIMITS.maxAzimuthTurns * 360;

/**
 * A point on the dial, seen from above: 0° at the bottom, where the camera
 * faces the subject from the front, and positive azimuth toward the right,
 * the way the stage turns it.
 */
function dialPoint(azimuth: number, radius: number): { x: number; y: number } {
  const radians = azimuth / DEGREES_PER_RADIAN;
  return { x: radius * Math.sin(radians), y: radius * Math.cos(radians) };
}

type AzimuthDialProps = {
  /** Degrees. Whole turns are kept; the knob shows the angle within one. */
  value: number;
  onChange: (azimuth: number, transient: boolean) => void;
  onGestureEnd: () => void;
  disabled?: boolean;
  className?: string;
};

/** The camera's azimuth as a knob on a top-down ring around the subject. */
export function AzimuthDial({
  value,
  onChange,
  onGestureEnd,
  disabled,
  className,
}: AzimuthDialProps) {
  const dragging = React.useRef(false);

  const angleAt = (event: React.PointerEvent<HTMLDivElement>): number => {
    const box = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    return unwrapAzimuth(Math.atan2(dx, dy) * DEGREES_PER_RADIAN, value);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragging.current = true;
    onChange(angleAt(event), true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current) {
      onChange(angleAt(event), true);
    }
  };

  const onPointerEnd = () => {
    if (dragging.current) {
      dragging.current = false;
      onGestureEnd();
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    let next: number | undefined;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      next = value + step;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      next = value - step;
    } else if (event.key === "Home") {
      next = unwrapAzimuth(0, value);
    }
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    onChange(next, false);
  };

  const knob = dialPoint(value, RING_RADIUS);
  const rounded = Math.round(value);

  return (
    <div
      aria-disabled={disabled}
      aria-label="Azimuth"
      aria-valuemax={AZIMUTH_BOUND}
      aria-valuemin={-AZIMUTH_BOUND}
      aria-valuenow={rounded}
      aria-valuetext={`${rounded}°, ${azimuthViewLabel(value)}`}
      className={cn(
        "size-16 shrink-0 touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring",
        disabled ? "opacity-50" : "cursor-grab active:cursor-grabbing",
        className
      )}
      data-slot="camera-azimuth-dial"
      onKeyDown={onKeyDown}
      onLostPointerCapture={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      role="slider"
      tabIndex={disabled ? -1 : 0}
    >
      <svg
        aria-hidden="true"
        className="size-full overflow-visible"
        viewBox="-32 -32 64 64"
      >
        <circle
          className="fill-glass-inset-bg stroke-glass-inset-border"
          r={RING_RADIUS}
          strokeWidth={1.5}
        />
        {TICK_ANGLES.map((angle) => {
          const inner = dialPoint(angle, RING_RADIUS - TICK_LENGTH);
          const outer = dialPoint(angle, RING_RADIUS);
          return (
            <line
              className="stroke-muted-foreground/60"
              key={angle}
              strokeWidth={1}
              x1={inner.x}
              x2={outer.x}
              y1={inner.y}
              y2={outer.y}
            />
          );
        })}
        <line
          className="stroke-primary/50"
          strokeWidth={1}
          x1={0}
          x2={knob.x}
          y1={0}
          y2={knob.y}
        />
        <circle className="fill-foreground" r={2} />
        <circle
          className="fill-primary stroke-glass-bg"
          cx={knob.x}
          cy={knob.y}
          r={KNOB_RADIUS}
          strokeWidth={1.5}
        />
      </svg>
    </div>
  );
}
