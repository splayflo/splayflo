import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import { instantIfReduced, MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { IMAGE_TRANSITION_PREVIEW_MAX } from "./constants";
import { createImageTransitionRenderer } from "./createImageTransitionRenderer";
import type {
  ImageTransitionRenderer,
  ImageTransitionScene,
  ImageTransitionSource,
} from "./ImageTransition.types";
import { loadImageTransitionSources } from "./loadImageTransitionSources";
import { imageTransitionFrameAt } from "./utils/imageTransitionFrameAt";

export function ImageTransitionView({
  sources,
  scene,
  time,
  onReadyChange,
  onSourceAspects,
  sized = true,
}: {
  sources: readonly ImageTransitionSource[];
  scene: ImageTransitionScene;
  time: number;
  onReadyChange?: (ready: boolean) => void;
  onSourceAspects?: (aspects: ReadonlyMap<string, number>) => void;
  sized?: boolean;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const reduced = useMotionReduced();
  const renderer = useRef<ImageTransitionRenderer | null>(null);
  const [size, setSize] = useState({ width: 508, height: 1024 });
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const readyCallback = useRef(onReadyChange);
  readyCallback.current = onReadyChange;
  const aspectsCallback = useRef(onSourceAspects);
  aspectsCallback.current = onSourceAspects;
  const first = scene.order[0];
  useEffect(() => {
    const controller = new AbortController();
    setState("loading");
    setError(null);
    readyCallback.current?.(false);
    if (sources.length === 0) {
      return () => controller.abort();
    }
    let active: ImageTransitionRenderer | null = null;
    loadImageTransitionSources(sources, controller.signal)
      .then((images) => {
        if (controller.signal.aborted) {
          return;
        }
        const picture =
          images.get(first ?? sources[0]?.id ?? "") ??
          images.values().next().value;
        if (!picture) {
          throw new Error("Add an image to preview the sequence.");
        }
        const scale = Math.min(
          1,
          IMAGE_TRANSITION_PREVIEW_MAX /
            Math.max(picture.naturalWidth, picture.naturalHeight)
        );
        const created = createImageTransitionRenderer(images);
        active = created;
        renderer.current = created;
        aspectsCallback.current?.(
          new Map(
            [...images].map(([id, image]) => [
              id,
              image.naturalWidth / image.naturalHeight,
            ])
          )
        );
        created.canvas.className =
          "absolute inset-0 block h-full w-full rounded-media";
        created.canvas.setAttribute("aria-label", "Image transition preview");
        created.canvas.setAttribute("role", "img");
        mount.current?.replaceChildren(created.canvas);
        setSize({
          width: Math.max(1, Math.round(picture.naturalWidth * scale)),
          height: Math.max(1, Math.round(picture.naturalHeight * scale)),
        });
        setState("ready");
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load the sequence."
          );
          setState("error");
          readyCallback.current?.(false);
        }
      });
    return () => {
      controller.abort();
      active?.dispose();
      renderer.current = null;
      mount.current?.replaceChildren();
    };
  }, [sources, first]);
  useLayoutEffect(() => {
    const frame = imageTransitionFrameAt(scene, time);
    if (renderer.current && frame && state === "ready") {
      try {
        renderer.current.draw(frame, size);
        readyCallback.current?.(true);
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "The image transition could not be drawn."
        );
        setState("error");
        readyCallback.current?.(false);
      }
    }
  }, [scene, time, size, state]);
  return (
    <StageFrame
      panel={
        state === "loading" ? (
          <output className="absolute inset-0 flex items-center justify-center p-6 text-center text-meta text-muted-foreground">
            {sources.length === 0
              ? "Add images to build a sequence."
              : (error ?? "Loading images…")}
          </output>
        ) : undefined
      }
      size={size}
      sized={sized}
    >
      <div
        className="absolute inset-0"
        data-slot="image-transition-preview"
        ref={mount}
      />
      <AnimatePresence initial={false}>
        {state === "error" && (
          <motion.output
            {...MOTION_PATTERNS.popover}
            animate={{
              ...MOTION_PATTERNS.popover.animate,
              transition: instantIfReduced(
                MOTION_PATTERNS.popover.animate.transition,
                reduced
              ),
            }}
            className="absolute inset-0 z-10 flex items-center justify-center rounded-media bg-background/95 p-6 text-center text-meta"
            exit={{
              ...MOTION_PATTERNS.popover.exit,
              transition: instantIfReduced(
                MOTION_PATTERNS.popover.exit.transition,
                reduced
              ),
            }}
            initial={reduced ? false : MOTION_PATTERNS.popover.initial}
            key="preview-error"
            role="alert"
          >
            {error ?? "The image transition could not be drawn."}
          </motion.output>
        )}
      </AnimatePresence>
    </StageFrame>
  );
}
