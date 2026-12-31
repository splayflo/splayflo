import { createDepthRenderer, type DepthRenderer } from "@splayflo/depth-scene";
import { useAnimationFrame, useSpring } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { DEPTH_STAGE_MAX_PX } from "@/components/NodeUI/presets/DepthPreviewNode/constants";
import type {
  DepthConvention,
  DepthImageSize,
  DepthLoopMotion,
  DepthPreviewInput,
  DepthPreviewSpeed,
  DepthPreviewStatus,
} from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";
import { advanceLoopProgress } from "@/components/NodeUI/presets/DepthPreviewNode/utils/advanceLoopProgress";
import { depthLoopPose } from "@/components/NodeUI/presets/DepthPreviewNode/utils/depthLoopPose";
import { validateDepthPair } from "@/components/NodeUI/presets/DepthPreviewNode/utils/validateDepthPair";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import { loadStageImage } from "@/components/NodeUI/presets/utils/loadStageImage";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";

type DepthStageProps = {
  original: DepthPreviewInput;
  depth: DepthPreviewInput;
  convention: DepthConvention;
  strength: number;
  speed: DepthPreviewSpeed;
  playing: boolean;
  motion: DepthLoopMotion;
  /** The original's size as the host knows it, until the image itself loads. */
  size: DepthImageSize;
  /** The card was resized, so the stage fills it instead of the cap. */
  sized: boolean;
  onStatus: (status: DepthPreviewStatus) => void;
};

export function DepthStage({
  original,
  depth,
  convention,
  strength,
  speed,
  playing,
  motion,
  size,
  sized,
  onStatus,
}: DepthStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<DepthRenderer | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** Progress around the loop, 0–1. */
  const clock = useRef(0);
  const drift = useRef({ x: 0, y: 0 });
  const wasPlaying = useRef(playing);
  const reducedMotion = useMotionReduced();
  const x = useSpring(0, { stiffness: 80, damping: 24 });
  const y = useSpring(0, { stiffness: 80, damping: 24 });
  const [ready, setReady] = useState(false);
  // The loaded pixels are the final word on shape; metadata only stands in.
  const [natural, setNatural] = useState<DepthImageSize | null>(null);
  const [restored, setRestored] = useState(0);
  const hintId = useId();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const controller = new AbortController();
    setReady(false);
    onStatus({ phase: "loading" });
    const initialize = async () => {
      try {
        validateDepthPair(original, depth);
        const [image, map] = await Promise.all([
          loadStageImage(original.src, controller.signal),
          loadStageImage(depth.src, controller.signal),
        ]);
        if (controller.signal.aborted) {
          return;
        }
        setNatural({ width: image.naturalWidth, height: image.naturalHeight });
        renderer.current = createDepthRenderer(canvas, image, map, convention);
        renderer.current.draw(0, 0, strength);
        setReady(true);
        onStatus({ phase: "ready" });
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        controller.abort();
        onStatus({
          phase: "error",
          message:
            error instanceof Error
              ? error.message
              : "Could not initialize the paired depth preview.",
        });
      }
    };
    const lost = (event: Event) => {
      event.preventDefault();
      setReady(false);
      onStatus({
        phase: "error",
        message: "Depth movement was interrupted. Showing the original image.",
      });
    };
    const restore = () => setRestored((value) => value + 1);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restore);
    initialize();
    return () => {
      controller.abort();
      renderer.current?.dispose();
      renderer.current = null;
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restore);
    };
  }, [
    original.src,
    original.pairId,
    depth.src,
    depth.pairId,
    convention,
    restored,
    onStatus,
  ]);

  useAnimationFrame((_time, delta) => {
    if (!ready || document.visibilityState === "hidden") {
      return;
    }
    if (wasPlaying.current && !playing) {
      drift.current = { x: x.get(), y: y.get() };
      x.jump(drift.current.x);
      y.jump(drift.current.y);
    }
    wasPlaying.current = playing;
    if (playing && !reducedMotion) {
      clock.current = advanceLoopProgress(clock.current, delta, speed);
      drift.current = depthLoopPose(motion, clock.current);
    }
    const target = pointer.current ?? drift.current;
    if (reducedMotion) {
      x.jump(target.x);
      y.jump(target.y);
    } else {
      x.set(target.x);
      y.set(target.y);
    }
    renderer.current?.draw(x.get(), y.get(), strength);
  });

  const frameSize =
    natural && natural.width > 0 && natural.height > 0 ? natural : size;

  return (
    <div
      className={cn(
        "nodrag nokey nopan flex flex-col",
        sized && "min-h-0 flex-1"
      )}
      data-slot="depth-stage"
    >
      <StageFrame
        bare
        maxHeight={DEPTH_STAGE_MAX_PX}
        size={frameSize}
        sized={sized}
      >
        <canvas
          aria-describedby={hintId}
          aria-label={`Depth preview of ${original.name}`}
          className={cn(
            "absolute inset-0 size-full focus-visible:outline-2 focus-visible:outline-ring",
            !ready && "hidden"
          )}
          height={480}
          onBlur={() => {
            pointer.current = null;
          }}
          onKeyDown={(event) => {
            const point = pointer.current ?? { x: 0, y: 0 };
            if (event.key === "ArrowLeft") {
              pointer.current = { ...point, x: Math.max(-1, point.x - 0.25) };
            } else if (event.key === "ArrowRight") {
              pointer.current = { ...point, x: Math.min(1, point.x + 0.25) };
            } else if (event.key === "ArrowUp") {
              pointer.current = { ...point, y: Math.max(-1, point.y - 0.25) };
            } else if (event.key === "ArrowDown") {
              pointer.current = { ...point, y: Math.min(1, point.y + 0.25) };
            } else if (event.key === "Home") {
              pointer.current = null;
            } else {
              return;
            }
            event.preventDefault();
          }}
          onPointerLeave={() => {
            pointer.current = null;
          }}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            pointer.current = {
              x: Math.min(
                1,
                Math.max(-1, ((event.clientX - rect.left) / rect.width) * 2 - 1)
              ),
              y: Math.min(
                1,
                Math.max(-1, ((event.clientY - rect.top) / rect.height) * 2 - 1)
              ),
            };
          }}
          ref={canvasRef}
          role="img"
          tabIndex={0}
          title="Move pointer or use arrow keys to explore. Home resets the view."
          width={640}
        />
        {!ready && (
          <img
            alt={original.name}
            className="absolute inset-0 size-full object-contain"
            height={original.height}
            src={original.src}
            width={original.width}
          />
        )}
      </StageFrame>
      <p className="sr-only" id={hintId}>
        {reducedMotion
          ? "Automatic drift is off for reduced motion. Move pointer or use arrow keys to explore."
          : "Move pointer or use arrow keys to explore. Home resets the view."}
      </p>
    </div>
  );
}
