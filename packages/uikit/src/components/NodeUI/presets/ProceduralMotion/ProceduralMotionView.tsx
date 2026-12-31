import { AnimatePresence } from "motion/react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import { createProceduralMotionRenderer } from "./createProceduralMotionRenderer";
import type { MotionAudioFeatures } from "./motionAudio";
import type {
  ProceduralMotionRenderer,
  ProceduralMotionScene,
} from "./ProceduralMotion.types";
import { getMotionFraming } from "./utils/getMotionFraming";
import { proceduralMotionFrameAt } from "./utils/proceduralMotionFrameAt";

export function ProceduralMotionView({
  scene,
  time,
  features,
  label = "Procedural preview",
  maxEdge,
  guide,
  sized = true,
  onReady,
}: {
  scene: ProceduralMotionScene;
  time: number;
  features?: MotionAudioFeatures;
  label?: string;
  maxEdge?: number;
  guide?: ReactNode;
  sized?: boolean;
  onReady?: (ready: boolean) => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const renderer = useRef<ProceduralMotionRenderer | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const callback = useRef(onReady);
  callback.current = onReady;
  const { wide, source } = getMotionFraming(scene);
  const edge = maxEdge ?? (wide ? 1024 : 768);
  const scale = edge / Math.max(source.width, source.height);
  const size = {
    width: Math.round(source.width * scale),
    height: Math.round(source.height * scale),
  };
  useEffect(() => {
    let canceled = false;
    let active: ProceduralMotionRenderer | null = null;
    setReady(false);
    setError(null);
    callback.current?.(false);
    createProceduralMotionRenderer(scene.generator)
      .then((created) => {
        if (canceled) {
          created.dispose();
          return;
        }
        active = created;
        renderer.current = created;
        created.canvas.className =
          "absolute inset-0 block h-full w-full rounded-media";
        created.canvas.setAttribute("role", "img");
        created.canvas.setAttribute("aria-label", label);
        mount.current?.replaceChildren(created.canvas);
        setReady(true);
      })
      .catch((reason) => {
        if (!canceled) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not start the generator."
          );
        }
      });
    return () => {
      canceled = true;
      active?.dispose();
      renderer.current = null;
      mount.current?.replaceChildren();
    };
  }, [scene.generator, label]);
  useLayoutEffect(() => {
    const active = renderer.current;
    if (!(ready && active)) {
      return;
    }
    const snapshot = proceduralMotionFrameAt(scene, time, features);
    let request: number | undefined;
    const paint = () => {
      try {
        if (active.drawPreview) {
          if (!active.drawPreview(snapshot, size)) {
            request = requestAnimationFrame(paint);
          }
        } else {
          active.draw(snapshot, size);
        }
        callback.current?.(true);
      } catch (reason) {
        setReady(false);
        callback.current?.(false);
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not draw the generator."
        );
      }
    };
    paint();
    return () => {
      if (request !== undefined) {
        cancelAnimationFrame(request);
      }
    };
  }, [scene, time, features, size.width, size.height, ready]);
  return (
    <StageFrame
      panel={
        ready || error ? undefined : (
          <output className="absolute inset-0 flex items-center justify-center p-4 text-meta text-muted-foreground">
            Starting generator…
          </output>
        )
      }
      size={size}
      sized={sized}
    >
      <div
        className="absolute inset-0"
        data-slot="procedural-motion-preview"
        ref={mount}
      />
      {ready && guide}
      <AnimatePresence initial={false}>
        {error && (
          <ExpandBlock key="error" reveal="whole">
            <p
              className="relative z-10 rounded-media bg-background p-4 text-meta"
              role="alert"
            >
              {error}
            </p>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </StageFrame>
  );
}
