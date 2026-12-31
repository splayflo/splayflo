import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import {
  nameColor,
  type PickedColor,
  type PixelGrid,
  sampleImageColor,
} from "@/utils/color";

/** One arrow press moves a circle this share of the picture. */
const KEY_STEP = 0.01;
const RADIUS = 8;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The picture with a circle on each picked color. Dragging a circle samples
 *  the color under it as it moves; the release is one change. */
export function CinematicStyleImage({
  src,
  name,
  width,
  height,
  points,
  grid,
  onCommit,
}: {
  src: string;
  name?: string;
  /** The picture's size in pixels, so the card holds its shape while it loads. */
  width?: number;
  height?: number;
  points: readonly PickedColor[];
  /** The picture's pixels; until they load, circles move without resampling. */
  grid: PixelGrid | undefined;
  onCommit: (points: PickedColor[]) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const held = useRef<number | null>(null);
  const [draft, setDraft] = useState<PickedColor[] | null>(null);
  const shown = draft ?? points;

  const moved = (
    list: readonly PickedColor[],
    index: number,
    x: number,
    y: number
  ) =>
    list.map((point, at) =>
      at === index
        ? {
            x: clamp(x),
            y: clamp(y),
            hex: grid ? sampleImageColor(grid, clamp(x), clamp(y)) : point.hex,
          }
        : point
    );

  const pointerAt = (event: PointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) {
      return;
    }
    return {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    };
  };

  const onPointerDown = (
    event: PointerEvent<SVGCircleElement>,
    index: number
  ) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    held.current = index;
    setDraft([...points]);
  };

  const onPointerMove = (event: PointerEvent<SVGCircleElement>) => {
    const index = held.current;
    const at = pointerAt(event);
    if (index === null || at === undefined) {
      return;
    }
    setDraft((list) => moved(list ?? points, index, at.x, at.y));
  };

  const onPointerEnd = () => {
    if (held.current === null) {
      return;
    }
    held.current = null;
    if (draft !== null) {
      onCommit(draft);
    }
    setDraft(null);
  };

  const onKeyDown = (event: KeyboardEvent<SVGCircleElement>, index: number) => {
    const step = event.shiftKey ? KEY_STEP * 5 : KEY_STEP;
    const delta = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key];
    const point = points[index];
    if (delta === undefined || point === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onCommit(
      moved(points, index, point.x + (delta[0] ?? 0), point.y + (delta[1] ?? 0))
    );
  };

  return (
    <div
      className="relative mx-auto w-fit"
      data-slot="cinematic-style-image"
      ref={boxRef}
    >
      <img
        alt={name ?? "Picture to pick colors from"}
        className="block max-h-64 w-auto max-w-full rounded-media"
        draggable={false}
        height={height}
        src={src}
        width={width}
      />
      <svg className="absolute inset-0 size-full touch-none overflow-visible">
        <title>Picked colors</title>
        {shown.map((point, index) => (
          // biome-ignore lint/a11y/useSemanticElements: a circle has to sit in the picture's own coordinates, which a <button> cannot
          <circle
            aria-label={`Color ${index + 1}: ${nameColor(point.hex)}. Drag or use the arrow keys to move it.`}
            className="cursor-grab stroke-2 stroke-white outline-none drop-shadow-[0_0_1px_rgb(0_0_0/0.8)] focus-visible:stroke-ring active:cursor-grabbing"
            cx={`${point.x * 100}%`}
            cy={`${point.y * 100}%`}
            fill={point.hex}
            // biome-ignore lint/suspicious/noArrayIndexKey: a circle is its row
            key={index}
            onKeyDown={(event) => onKeyDown(event, index)}
            onLostPointerCapture={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onPointerDown={(event) => onPointerDown(event, index)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            r={RADIUS}
            role="button"
            tabIndex={0}
          />
        ))}
      </svg>
    </div>
  );
}
