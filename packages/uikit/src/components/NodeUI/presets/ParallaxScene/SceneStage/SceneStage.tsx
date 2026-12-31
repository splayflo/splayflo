import type * as React from "react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  MOMENT_LABELS,
  PREVIEW_MAX_PIXEL_RATIO,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ParallaxPoint,
  ParallaxSize,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { drawScene } from "@/components/NodeUI/presets/ParallaxScene/render/drawScene";
import { classifyWheel } from "@/components/NodeUI/presets/ParallaxScene/useSceneEditor/classifyWheel";
import type {
  GestureMods,
  SceneEditor,
  TwoFingerInput,
} from "@/components/NodeUI/presets/ParallaxScene/useSceneEditor/useSceneEditor";
import { cameraKeyAt } from "@/components/NodeUI/presets/ParallaxScene/utils/cameraKeyAt";
import { objectBoxFrom } from "@/components/NodeUI/presets/ParallaxScene/utils/objectBoxFrom";
import { objectPlaceAt } from "@/components/NodeUI/presets/ParallaxScene/utils/objectPlaceAt";
import { placeAt } from "@/components/NodeUI/presets/ParallaxScene/utils/placeAt";
import {
  StageFrame,
  useSlotSize,
} from "@/components/NodeUI/presets/StageFrame";
import { StageStatus } from "@/components/NodeUI/presets/StageStatus";
import { useOnScreen } from "@/components/NodeUI/presets/useOnScreen/useOnScreen";
import { cn } from "@/utils/cn";
import { useSceneTouch } from "./useSceneTouch";

type SceneStageProps = {
  frame: SceneFrame | null;
  /** The frame's shape while there is nothing to draw. */
  shape: ParallaxSize;
  editor: SceneEditor;
  playing: boolean;
  /**
   * `card`: one pointer only, so a pinch, a two-finger swipe and the wheel
   * stay with the canvas. `full`: the wheel and two-finger touch are the
   * editor's too.
   */
  gestures: "card" | "full";
  /** Fills the stage while there is nothing to draw, such as a status box. */
  panel?: React.ReactNode;
  /** The stage fills its slot (full screen) instead of hugging the card. */
  sized?: boolean;
  /** Full screen: a ghost at the other moment, the path between, corner handles. */
  handles?: boolean;
  /** The card: a bar under the picture showing where it is, and a tag naming the moment being edited. Full screen has its timeline instead. */
  marks?: boolean;
  onVisibleChange?: (visible: boolean) => void;
};

const NUDGES: Record<string, ParallaxPoint> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const CORNERS = [
  { id: "top-left", x: "left", y: "top", cursor: "cursor-nwse-resize" },
  { id: "top-right", x: "right", y: "top", cursor: "cursor-nesw-resize" },
  { id: "bottom-left", x: "left", y: "bottom", cursor: "cursor-nesw-resize" },
  { id: "bottom-right", x: "right", y: "bottom", cursor: "cursor-nwse-resize" },
] as const satisfies readonly {
  id: string;
  x: "left" | "right";
  y: "top" | "bottom";
  cursor: string;
}[];

type Press = { pointerId: number; x: number; y: number; box: ParallaxSize };
type Resize = { pointerId: number; center: ParallaxPoint; from: number };

const modsOf = (event: {
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}): GestureMods => ({
  shift: event.shiftKey,
  alt: event.altKey,
  meta: event.metaKey,
});

/**
 * The picture: it draws the frame at the editor's progress while on screen,
 * reports presses in fractions of the picture and drags in screen pixels
 * over the box it is drawn in (so canvas zoom never matters), and keeps the
 * keys it uses from the canvas. The selected thing's outline is drawn above
 * every layer, so nothing nearer can hide it.
 */
export function SceneStage({
  frame,
  shape,
  editor,
  playing,
  gestures,
  panel,
  sized = false,
  handles = false,
  marks = false,
  onVisibleChange,
}: SceneStageProps) {
  const slot = useSlotSize();
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const press = useRef<Press | null>(null);
  const resizing = useRef<Resize | null>(null);
  /** The picture's element, which two-finger touch measures. */
  const pictureRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef(editor);
  useLayoutEffect(() => {
    editorRef.current = editor;
  });
  const hintId = useId();
  const visible = useOnScreen(canvas);
  const slotRef = slot.ref;
  const canvasRef = useCallback(
    (element: HTMLCanvasElement | null) => {
      setCanvas(element);
      pictureRef.current = element;
      slotRef(element);
    },
    [slotRef]
  );

  useEffect(() => {
    onVisibleChange?.(visible);
  }, [visible, onVisibleChange]);

  useLayoutEffect(() => {
    if (!(canvas && frame && visible)) {
      return;
    }
    const ratio = Math.min(
      PREVIEW_MAX_PIXEL_RATIO,
      window.devicePixelRatio || 1
    );
    const width = Math.max(1, Math.round(slot.size.width * ratio));
    const height = Math.max(1, Math.round(slot.size.height * ratio));
    if (canvas.width !== width) {
      canvas.width = width;
    }
    if (canvas.height !== height) {
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    if (!context) {
      setUnavailable(true);
      return;
    }
    setUnavailable(false);
    drawScene(context, {
      frame,
      progress: editor.progress,
      output: { width, height },
      background: null,
    });
  }, [canvas, frame, visible, slot.size, editor.progress]);

  // React's onWheel is passive and cannot keep the page from zooming or
  // scrolling, so full screen listens natively, on the whole stage so a wheel
  // over a handle counts too. The card never listens: a wheel over it zooms
  // and pans the canvas.
  useEffect(() => {
    const root = stageRef.current;
    if (gestures !== "full" || !canvas || !root) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      const screenBox = canvas.getBoundingClientRect();
      if (screenBox.width <= 0 || screenBox.height <= 0) {
        return;
      }
      event.preventDefault();
      editorRef.current.wheel(
        classifyWheel(event, screenBox.height),
        {
          x: (event.clientX - screenBox.left) / screenBox.width,
          y: (event.clientY - screenBox.top) / screenBox.height,
        },
        { width: screenBox.width, height: screenBox.height },
        modsOf(event)
      );
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [canvas, gestures]);

  // Caught on the whole stage, so a finger on a handle counts; measured on the picture.
  const touch = useSceneTouch({
    boxRef: pictureRef,
    onTwoFinger: (input: TwoFingerInput) => {
      if (input.phase === "start") {
        // The first finger's press or resize is part of this gesture now.
        press.current = null;
        resizing.current = null;
      }
      editor.twoFinger(input);
    },
  });

  const endPress = (event: React.PointerEvent<Element>, tap: boolean) => {
    const current = press.current;
    if (!current || event.pointerId !== current.pointerId) {
      return;
    }
    press.current = null;
    if (tap) {
      editor.release();
    } else {
      editor.endDrag();
    }
  };

  const { selected, progress, moment } = editor;
  const width = frame?.view.output.width ?? shape.width;
  const height = frame?.view.output.height ?? shape.height;
  const key = frame
    ? cameraKeyAt(frame.camera.start, frame.camera.end, progress)
    : null;
  const place = selected
    ? objectPlaceAt(selected.start, selected.end, progress)
    : null;
  const box =
    frame && key && selected && place
      ? objectBoxFrom({
          view: frame.view,
          visible: selected.visible,
          size: selected.size,
          place,
          key,
        })
      : null;
  const other =
    handles && selected && moment
      ? placeAt(selected, moment === "start" ? "end" : "start")
      : null;
  const ghost =
    frame && key && selected && other
      ? objectBoxFrom({
          view: frame.view,
          visible: selected.visible,
          size: selected.size,
          place: other,
          key,
        })
      : null;
  const handleSize = width / 40;

  const onHandleDown = (event: React.PointerEvent<SVGRectElement>) => {
    if (!(canvas && box && event.isPrimary) || event.button !== 0) {
      return;
    }
    event.stopPropagation();
    if (!editor.startResize()) {
      return;
    }
    const screenBox = canvas.getBoundingClientRect();
    const center = {
      x: screenBox.left + ((box.left + box.right) / 2) * screenBox.width,
      y: screenBox.top + ((box.top + box.bottom) / 2) * screenBox.height,
    };
    const from = Math.hypot(event.clientX - center.x, event.clientY - center.y);
    if (from <= 0) {
      editor.endDrag();
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    resizing.current = { pointerId: event.pointerId, center, from };
  };
  const onHandleMove = (event: React.PointerEvent<SVGRectElement>) => {
    const active = resizing.current;
    if (!active || event.pointerId !== active.pointerId) {
      return;
    }
    editor.resize(
      Math.hypot(
        event.clientX - active.center.x,
        event.clientY - active.center.y
      ) / active.from
    );
  };
  const onHandleEnd = (event: React.PointerEvent<SVGRectElement>) => {
    const active = resizing.current;
    if (!active || event.pointerId !== active.pointerId) {
      return;
    }
    resizing.current = null;
    editor.endDrag();
  };

  const rectOf = (of: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }) => ({
    x: of.left * width,
    y: of.top * height,
    width: (of.right - of.left) * width,
    height: (of.bottom - of.top) * height,
  });

  return (
    <div
      className={cn(
        "nodrag nokey nopan flex flex-col gap-2",
        sized && "min-h-0 flex-1"
      )}
      data-slot="parallax-scene-stage"
      ref={stageRef}
      {...(gestures === "full" ? touch : {})}
    >
      <StageFrame
        bare={frame !== null}
        panel={
          unavailable ? (
            <StageStatus
              detail="This browser cannot draw the preview."
              title="Preview unavailable"
              tone="warning"
            />
          ) : frame ? undefined : (
            panel
          )
        }
        size={shape}
        sized={sized}
      >
        {frame ? (
          <>
            <canvas
              aria-describedby={hintId}
              aria-label="Parallax Scene preview"
              className={cn(
                "absolute inset-0 size-full touch-none rounded-media outline-none focus-visible:outline-2 focus-visible:outline-ring",
                // Gaps are transparent in the preview; this hatching shows through them.
                "bg-[repeating-linear-gradient(135deg,var(--color-badge-danger-bg)_0_6px,transparent_6px_12px)]",
                moment
                  ? "cursor-grab active:cursor-grabbing"
                  : "cursor-pointer",
                unavailable && "invisible"
              )}
              onKeyDown={(event) => {
                // Browser zoom, history and the like are not the picture's.
                if (event.ctrlKey || event.metaKey || event.altKey) {
                  return;
                }
                const nudge = NUDGES[event.key];
                let consumed = true;
                if (nudge) {
                  editor.nudge(nudge, event.shiftKey);
                } else if (event.key === "+" || event.key === "=") {
                  editor.zoomStep(1);
                } else if (event.key === "-") {
                  editor.zoomStep(-1);
                } else if (event.key === " ") {
                  if (event.repeat) {
                    // A held Space must not toggle again and again.
                  } else if (playing) {
                    editor.pause();
                  } else {
                    editor.play();
                  }
                } else if (event.key === "Escape") {
                  // Nothing to let go: the Escape goes on and closes full screen.
                  consumed = editor.deselect();
                } else {
                  consumed = false;
                }
                if (consumed) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}
              onLostPointerCapture={(event) => endPress(event, false)}
              onPointerCancel={(event) => endPress(event, false)}
              onPointerDown={(event) => {
                const active = press.current;
                if (
                  active &&
                  event.pointerType === "touch" &&
                  event.pointerId !== active.pointerId
                ) {
                  // A second finger (on the card, where two fingers are not
                  // the editor's): the first one's drag ends, so a pinch
                  // never points the camera.
                  press.current = null;
                  editor.endDrag();
                  return;
                }
                if (
                  press.current ||
                  resizing.current ||
                  !event.isPrimary ||
                  event.button !== 0
                ) {
                  return;
                }
                const screenBox = event.currentTarget.getBoundingClientRect();
                if (screenBox.width <= 0 || screenBox.height <= 0) {
                  return;
                }
                editor.press(
                  {
                    x: (event.clientX - screenBox.left) / screenBox.width,
                    y: (event.clientY - screenBox.top) / screenBox.height,
                  },
                  modsOf(event)
                );
                event.currentTarget.setPointerCapture?.(event.pointerId);
                press.current = {
                  pointerId: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                  box: { width: screenBox.width, height: screenBox.height },
                };
              }}
              onPointerMove={(event) => {
                const active = press.current;
                if (!active || event.pointerId !== active.pointerId) {
                  return;
                }
                editor.drag(
                  { x: event.clientX - active.x, y: event.clientY - active.y },
                  active.box,
                  modsOf(event)
                );
              }}
              onPointerUp={(event) => endPress(event, true)}
              ref={canvasRef}
              role="img"
              tabIndex={0}
            />
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full"
              data-slot="parallax-scene-overlay"
              viewBox={`0 0 ${width} ${height}`}
            >
              {box && ghost ? (
                <>
                  <line
                    className="stroke-primary/70"
                    strokeDasharray="6 6"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                    x1={((box.left + box.right) / 2) * width}
                    x2={((ghost.left + ghost.right) / 2) * width}
                    y1={((box.top + box.bottom) / 2) * height}
                    y2={((ghost.top + ghost.bottom) / 2) * height}
                  />
                  <rect
                    className="fill-none stroke-primary/50"
                    data-slot="parallax-scene-ghost"
                    strokeDasharray="4 4"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    {...rectOf(ghost)}
                  />
                </>
              ) : null}
              {box ? (
                // Last in the overlay, so nothing drawn here covers it either.
                <g data-slot="parallax-scene-selection">
                  <rect
                    className="fill-none stroke-background"
                    strokeWidth={5}
                    vectorEffect="non-scaling-stroke"
                    {...rectOf(box)}
                  />
                  <rect
                    className="fill-none stroke-primary"
                    strokeWidth={3}
                    vectorEffect="non-scaling-stroke"
                    {...rectOf(box)}
                  />
                  {handles && moment
                    ? CORNERS.map((corner) => (
                        <rect
                          className={cn(
                            "pointer-events-auto touch-none fill-background stroke-primary",
                            corner.cursor
                          )}
                          data-slot="parallax-scene-handle"
                          height={handleSize}
                          key={corner.id}
                          onLostPointerCapture={onHandleEnd}
                          onPointerCancel={onHandleEnd}
                          onPointerDown={onHandleDown}
                          onPointerMove={onHandleMove}
                          onPointerUp={onHandleEnd}
                          strokeWidth={1.5}
                          vectorEffect="non-scaling-stroke"
                          width={handleSize}
                          x={box[corner.x] * width - handleSize / 2}
                          y={box[corner.y] * height - handleSize / 2}
                        />
                      ))
                    : null}
                </g>
              ) : null}
            </svg>
            {marks && moment ? (
              <span
                className="pointer-events-none absolute top-1 left-1 rounded-field bg-glass-bg/92 px-1.5 text-meta text-muted-foreground"
                data-slot="parallax-scene-moment"
              >
                {MOMENT_LABELS[moment]}
              </span>
            ) : null}
          </>
        ) : null}
      </StageFrame>
      {marks && frame ? (
        <progress
          aria-label="Playback position"
          className={cn(
            "block h-0.5 w-full appearance-none rounded-full border-none bg-glass-inset-bg",
            "[&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-glass-inset-bg",
            "[&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary",
            "[&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary"
          )}
          data-slot="parallax-scene-position"
          max={1}
          value={editor.position}
        />
      ) : null}
      <p className="text-meta text-muted-foreground" id={hintId}>
        {editor.hint}
      </p>
    </div>
  );
}
