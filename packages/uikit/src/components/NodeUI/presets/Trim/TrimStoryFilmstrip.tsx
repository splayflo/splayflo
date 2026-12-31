import { useEffect, useRef } from "react";
import { openSpeedVideo } from "@/components/NodeUI/presets/AudioSpeed/openSpeedVideo";

const TILE_COUNT = 10;
const TILE_WIDTH = 48;
const TILE_HEIGHT = 58;

export function TrimStoryFilmstrip({
  src,
  onDuration,
  onError,
}: {
  src: string;
  onDuration: (duration: number) => void;
  onError: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    async function draw(target: CanvasRenderingContext2D) {
      const source = await openSpeedVideo(src, signal, (size) => ({
        width: Math.round(size.width * (TILE_HEIGHT / size.height)),
        height: TILE_HEIGHT,
      }));
      try {
        onDuration(source.duration);
        for (let tile = 0; tile < TILE_COUNT; tile += 1) {
          const sample = await source.frame(
            (source.duration * (tile + 0.5)) / TILE_COUNT
          );
          if (signal.aborted) {
            return;
          }
          if (sample) {
            target.drawImage(
              sample,
              tile * TILE_WIDTH,
              0,
              TILE_WIDTH,
              TILE_HEIGHT
            );
          }
        }
      } finally {
        source.dispose();
      }
    }
    draw(context).catch(() => {
      if (!signal.aborted) {
        onError();
      }
    });
    return () => controller.abort();
  }, [src, onDuration, onError]);
  return (
    <canvas
      className="block size-full"
      height={TILE_HEIGHT}
      ref={canvas}
      width={TILE_WIDTH * TILE_COUNT}
    />
  );
}
