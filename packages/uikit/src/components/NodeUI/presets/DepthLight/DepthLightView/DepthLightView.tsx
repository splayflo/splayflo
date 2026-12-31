import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  createDepthLightRenderer,
  type DepthLightRenderer,
} from "@/components/NodeUI/presets/DepthLight/createDepthLightRenderer";
import type {
  DepthLightMoment,
  DepthLightPoint,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { lightingAt } from "@/components/NodeUI/presets/DepthLight/utils/lightingAt";
import type { DepthLightPair } from "@/components/NodeUI/presets/DepthLight/utils/loadDepthLightPair";
import type { PreparedDepthLight } from "@/components/NodeUI/presets/DepthLight/utils/prepareDepthLight";
import { clipProgressAt } from "@/components/NodeUI/presets/ParallaxScene/utils/clipProgressAt";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import type { StageSize } from "@/components/NodeUI/presets/StageFrame/types";
import { StageStatus } from "@/components/NodeUI/presets/StageStatus";
import type { StageStatusTone } from "@/components/NodeUI/presets/StageStatus/types";
import { cn } from "@/utils/cn";

type Handle = "light" | "aim";
const HANDLES: Handle[] = ["aim", "light"];

export type DepthLightViewProps = {
  /** Null while loading or failed. */
  pair: DepthLightPair | null;
  status: { text: string; detail?: string; tone: StageStatusTone } | null;
  prepared: PreparedDepthLight | null;
  /** The keyframe being shown, or null at an intermediate time. */
  moment: DepthLightMoment | null;
  /** Seconds on the clip's timeline. */
  time: number;
  playing: boolean;
  view: "original" | "depth" | "lit";
  pictureSrc: string | null;
  depthSrc: string | null;
  /** The picture's pixel size; only its ratio shapes the frame. Known before the pair has loaded. */
  size: StageSize | null;
  /** The card was resized, so the stage fills the slot instead of the cap. */
  sized: boolean;
  /** A reader tab, or still loading. */
  disabled: boolean;
  onHandleMove: (
    handle: Handle,
    point: DepthLightPoint,
    gesture: string
  ) => void;
  onGestureEnd: () => void;
  /** Why the stage cannot draw on this device (no WebGL 2 float targets, a lost context); null while it can. */
  onRendererError?: (message: string | null) => void;
  onRendererReadyChange?: (ready: boolean) => void;
};

const FALLBACK_SIZE = { width: 1, height: 1 } satisfies StageSize;
const GRAPHICS_LOST_TEXT = "The graphics context was lost. Restoring it…";

/**
 * The stage: the picture lit by the shown moment (or the clip while it plays),
 * with the light and its aim as handles on top. The picture, its depth map or
 * the lit frame show one at a time. The lit frame is drawn when something it
 * depends on changes, never on a loop except while playing.
 */
export function DepthLightView({
  pair,
  status,
  prepared,
  moment,
  time,
  playing,
  view,
  pictureSrc,
  depthSrc,
  size,
  sized,
  disabled,
  onHandleMove,
  onGestureEnd,
  onRendererError,
  onRendererReadyChange,
}: DepthLightViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const gestureCount = useRef(0);
  const [renderer, setRenderer] = useState<DepthLightRenderer | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Rises when a lost context comes back, so the renderer is made again.
  const [generation, setGeneration] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const [resized, setResized] = useState(0);
  const [dragging, setDragging] = useState<{
    handle: Handle;
    gesture: string;
  } | null>(null);

  const frameSize =
    size ??
    (pair
      ? { width: pair.image.naturalWidth, height: pair.image.naturalHeight }
      : FALLBACK_SIZE);
  const markerRadius = Math.min(frameSize.width, frameSize.height) * 0.022;

  useEffect(() => {
    const canvas = canvasRef.current;
    setDrawn(false);
    setError(null);
    onRendererError?.(null);
    if (!(canvas && pair)) {
      return;
    }
    try {
      const next = createDepthLightRenderer(canvas, pair.image, pair.raw);
      setRenderer(next);
      return () => {
        next.dispose();
        setRenderer(null);
      };
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      setError(message);
      onRendererError?.(message);
    }
  }, [pair, generation, onRendererError]);

  useEffect(() => {
    onRendererReadyChange?.(renderer !== null);
  }, [renderer, onRendererReadyChange]);

  // A browser may drop the context under memory pressure. Preventing the
  // loss lets it come back; the renderer is then made again.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const lose = (event: Event) => {
      event.preventDefault();
      setRenderer(null);
      setError(GRAPHICS_LOST_TEXT);
    };
    const restore = () => setGeneration((value) => value + 1);
    canvas.addEventListener("webglcontextlost", lose);
    canvas.addEventListener("webglcontextrestored", restore);
    return () => {
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
    };
  }, []);

  const field = prepared?.field;
  useEffect(() => {
    if (renderer && field) {
      renderer.setDepth(field);
    }
  }, [renderer, field]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => setResized((value) => value + 1));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const lit = view === "lit";
  useEffect(() => {
    if (!(renderer && prepared && lit)) {
      return;
    }
    renderer.draw(
      lightingAt(
        prepared.lighting,
        clipProgressAt(prepared.lighting.video, time),
        prepared.aimDepths
      )
    );
    setDrawn(true);
  }, [renderer, prepared, time, lit, resized]);

  const pointFrom = (event: React.PointerEvent): DepthLightPoint | null => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return null;
    }
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const endDrag = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) {
      return;
    }
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(null);
    onGestureEnd();
  };

  const statusShown = Boolean(status && !prepared);
  const key = moment ? prepared?.lighting[moment] : undefined;
  const showHandles = Boolean(key) && !disabled && !playing;

  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      <StageFrame
        panel={
          status && statusShown ? (
            <StageStatus
              detail={status.detail}
              title={status.text}
              tone={status.tone}
            />
          ) : undefined
        }
        size={frameSize}
        sized={sized}
      >
        <canvas
          aria-label="Depth light preview"
          className={cn(
            "absolute inset-0 size-full rounded-md",
            !(drawn && lit) && "invisible"
          )}
          ref={canvasRef}
        />
        {/* While a pair loads, the picture stands in for the lit frame; the
        Original and Depth views show their own image throughout. */}
        {pictureSrc &&
          !statusShown &&
          (view === "original" || (lit && !drawn)) && (
            <img
              alt={view === "original" ? "Original picture" : ""}
              className="absolute inset-0 size-full rounded-md object-contain"
              height={frameSize.height}
              src={pictureSrc}
              width={frameSize.width}
            />
          )}
        {depthSrc && !statusShown && view === "depth" && (
          // The map covers the same framing; Marigold rounds its size to
          // multiples of 16, so it is stretched onto the picture's frame.
          <img
            alt="Depth map"
            className="absolute inset-0 size-full rounded-md object-fill"
            height={frameSize.height}
            src={depthSrc}
            width={frameSize.width}
          />
        )}
        {prepared && (
          <svg
            className="absolute inset-0 size-full touch-none"
            data-dragging={dragging ? "" : undefined}
            data-slot="depth-light-overlay"
            onPointerCancel={endDrag}
            onPointerMove={(event) => {
              if (!dragging) {
                return;
              }
              const point = pointFrom(event);
              if (point) {
                onHandleMove(dragging.handle, point, dragging.gesture);
              }
            }}
            onPointerUp={endDrag}
            ref={overlayRef}
            viewBox={`0 0 ${frameSize.width} ${frameSize.height}`}
          >
            <title>Light and aim handles</title>
            {showHandles && key && (
              <>
                <line
                  className="stroke-white/70"
                  strokeDasharray="6 6"
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                  x1={key.light.x * frameSize.width}
                  x2={key.aim.x * frameSize.width}
                  y1={key.light.y * frameSize.height}
                  y2={key.aim.y * frameSize.height}
                />
                {HANDLES.map((handle) => (
                  <g
                    className="nodrag nopan"
                    data-draggable=""
                    data-handle={handle}
                    key={handle}
                    onPointerDown={(event) => {
                      overlayRef.current?.setPointerCapture(event.pointerId);
                      gestureCount.current += 1;
                      setDragging({
                        handle,
                        gesture: `light-handle-${gestureCount.current}`,
                      });
                    }}
                  >
                    <circle
                      className={
                        handle === "light"
                          ? "fill-amber-200 stroke-black/70"
                          : "fill-transparent stroke-white"
                      }
                      cx={key[handle].x * frameSize.width}
                      cy={key[handle].y * frameSize.height}
                      r={handle === "light" ? markerRadius : markerRadius * 1.3}
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                    />
                    {handle === "aim" && (
                      <circle
                        className="fill-white"
                        cx={key.aim.x * frameSize.width}
                        cy={key.aim.y * frameSize.height}
                        r={markerRadius * 0.25}
                      />
                    )}
                  </g>
                ))}
              </>
            )}
          </svg>
        )}
      </StageFrame>
      <AnimatePresence initial={false}>
        {error && (
          <ExpandBlock key="error">
            <p className="pt-2 text-destructive text-sm">{error}</p>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </div>
  );
}
