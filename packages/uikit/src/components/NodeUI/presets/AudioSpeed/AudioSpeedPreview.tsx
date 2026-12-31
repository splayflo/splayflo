import { useEffect, useRef, useState } from "react";
import { openSpeedVideo } from "./openSpeedVideo";
import type { AudioSpeedMedia } from "./types";

type Source = Awaited<ReturnType<typeof openSpeedVideo>>;

export function AudioSpeedPreview({
  media,
  position,
  onDuration,
}: {
  media?: AudioSpeedMedia;
  position: number;
  onDuration: (duration: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const queued = useRef(0);
  const working = useRef(false);
  const [state, setState] = useState<{
    src?: string;
    source?: Source;
    error?: string;
  }>({});
  const src = media?.src;
  const source = state.src === src ? state.source : undefined;

  useEffect(() => {
    const controller = new AbortController();
    let opened: Source | undefined;
    onDuration(0);
    if (src) {
      openSpeedVideo(src, controller.signal)
        .then((next) => {
          if (controller.signal.aborted) {
            next.dispose();
            return;
          }
          opened = next;
          setState({ src, source: next });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setState({ src, error: "The video could not be decoded." });
          }
        });
    }
    return () => {
      controller.abort();
      opened?.dispose();
    };
  }, [src, onDuration]);

  useEffect(() => {
    if (!source) {
      return;
    }
    const target = canvas.current;
    const context = target?.getContext("2d", { alpha: false });
    let active = true;
    let shown = Number.NaN;
    let animation = 0;
    async function paint() {
      const next = queued.current;
      if (source && target && context && !working.current && shown !== next) {
        working.current = true;
        try {
          const frame = await source.frame(next);
          if (frame && active) {
            context.drawImage(frame, 0, 0, target.width, target.height);
            if (!Number.isFinite(shown)) {
              onDuration(source.duration);
            }
            shown = next;
          }
        } catch {
          if (active) {
            setState({ src, error: "The video could not be previewed." });
            onDuration(0);
          }
        } finally {
          working.current = false;
        }
      }
      if (active) {
        animation = requestAnimationFrame(paint);
      }
    }
    animation = requestAnimationFrame(paint);
    return () => {
      active = false;
      cancelAnimationFrame(animation);
    };
  }, [onDuration, source, src]);
  useEffect(() => {
    queued.current = position;
  }, [position]);

  return (
    <div
      className="flex min-w-0 items-center justify-center"
      data-slot="audio-speed-stage"
    >
      {source ? (
        <canvas
          aria-label="Retimed video preview"
          className="block h-auto max-h-[min(46svh,31rem)] max-w-full rounded-media object-contain"
          height={source.height}
          ref={canvas}
          role="img"
          width={source.width}
        />
      ) : (
        <output className="wrap-anywhere text-center text-muted-foreground text-xs">
          {(state.src === src && state.error) ||
            (src ? "Reading video…" : "Connect a video to preview.")}
        </output>
      )}
    </div>
  );
}
