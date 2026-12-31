import type { DriftSpec } from "@splayflo/uikit";
import { useStoreApi } from "@xyflow/react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { driftSpriteCanvas } from "./driftSpriteCanvas";
import { loadDriftTextures } from "./loadDriftTextures";
import { paintDriftFrame } from "./paintDriftFrame";

/** Past 2 device px per CSS px, the grain is finer than anyone sees. */
const MAX_PIXEL_RATIO = 2;

/**
 * Drift's mist and flecks on one `<canvas>` behind the graph.
 *
 * The canvas repaints itself: it subscribes to React Flow's store and paints
 * once per animation frame in which the viewport moved, so a pan re-renders
 * no React and commits no DOM. The previous version drew three
 * `<pattern>`s of multi-megapixel PNGs, and every pan frame spent about 8 ms
 * committing them before anything was painted.
 *
 * Until the tiles are built (one task each, after mount) the canvas is
 * transparent and the stage colour shows, which is the mist's median.
 * With reduced motion the field is painted once, at rest, and never moves.
 */
export function DriftBackground({ spec }: { spec: DriftSpec }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const store = useStoreApi();
  const reducedMotion = useReducedMotion() ?? false;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!(canvas && context)) {
      return;
    }
    let disposed = false;
    let frame = 0;
    let sources: Parameters<typeof paintDriftFrame>[1] | null = null;

    const paint = () => {
      frame = 0;
      if (!sources) {
        return;
      }
      const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      const [x, y, zoom] = reducedMotion
        ? [0, 0, 1]
        : store.getState().transform;
      paintDriftFrame(context, sources, {
        x,
        y,
        zoom,
        width,
        height,
        pixelRatio: ratio,
      });
    };
    const schedule = () => {
      if (!(frame || disposed)) {
        frame = requestAnimationFrame(paint);
      }
    };

    loadDriftTextures(spec).then((textures) => {
      if (disposed || !textures) {
        return;
      }
      const mist = context.createPattern(textures.mist, "repeat");
      const detail = context.createPattern(textures.detail, "repeat");
      if (!(mist && detail)) {
        return;
      }
      sources = {
        spec,
        textures,
        patterns: { mist, detail },
        sprite: driftSpriteCanvas,
      };
      schedule();
    });

    const unsubscribe = reducedMotion
      ? () => undefined
      : store.subscribe((state, previous) => {
          if (state.transform !== previous.transform) {
            schedule();
          }
        });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    observer?.observe(canvas);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      unsubscribe();
      observer?.disconnect();
    };
  }, [spec, store, reducedMotion]);

  return (
    <canvas
      className="react-flow__container react-flow__background pointer-events-none bg-transparent"
      data-testid="rf__drift-background"
      ref={canvasRef}
    />
  );
}
