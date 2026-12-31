import type { CanvasSink, WrappedCanvas } from "mediabunny";

type Size = { width: number; height: number };

export async function openSpeedVideo(
  src: string,
  signal: AbortSignal,
  fitSize?: (original: Size) => Size
) {
  signal.throwIfAborted();
  const { ALL_FORMATS, CanvasSink, Input, UrlSource } = await import(
    "mediabunny"
  );
  signal.throwIfAborted();
  const input = new Input({
    formats: ALL_FORMATS,
    source: new UrlSource(src, { getRetryDelay: () => null }),
  });
  function closeInput() {
    signal.removeEventListener("abort", closeInput);
    input.dispose();
  }
  signal.addEventListener("abort", closeInput, { once: true });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!(track && (await track.canDecode()))) {
      throw new Error("This video cannot be decoded in the preview.");
    }
    const [displayWidth, displayHeight, first, end] = await Promise.all([
      track.getDisplayWidth(),
      track.getDisplayHeight(),
      track.getFirstTimestamp(),
      track.computeDuration(),
    ]);
    signal.throwIfAborted();
    const start = Math.max(0, first);
    const duration = end - start;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("The video has no playable duration.");
    }
    const scale = Math.min(1, 700 / Math.max(displayWidth, displayHeight));
    const { width, height } = fitSize?.({
      width: displayWidth,
      height: displayHeight,
    }) ?? {
      width: Math.max(1, Math.round(displayWidth * scale)),
      height: Math.max(1, Math.round(displayHeight * scale)),
    };
    const sink = new CanvasSink(track, { width, height, fit: "contain" });
    let iterator: ReturnType<CanvasSink["canvases"]> | undefined;
    let frames: WrappedCanvas[] = [];

    return {
      width,
      height,
      duration,
      displayWidth,
      displayHeight,
      async frame(offset: number) {
        const time = Math.min(end - 0.000_001, start + Math.max(0, offset));
        const earliest = frames[0];
        const latest = frames.at(-1);
        if (
          !(earliest && latest) ||
          time < earliest.timestamp ||
          time > latest.timestamp + 0.5
        ) {
          await iterator?.return();
          const frame = await sink.getCanvas(time);
          frames = frame ? [frame] : [];
          iterator = frame
            ? sink.canvases(frame.timestamp + 0.000_001)
            : undefined;
        } else {
          while (iterator && (frames.at(-1)?.timestamp ?? time) <= time) {
            const result = await iterator.next();
            if (result.done) {
              iterator = undefined;
            } else {
              frames.push(result.value);
            }
          }
        }
        while (frames.length > 2 && frames[1].timestamp < time - 0.12) {
          frames.shift();
        }
        for (let i = frames.length - 1; i >= 0; i--) {
          if (frames[i].timestamp <= time) {
            return frames[i].canvas;
          }
        }
        return null;
      },
      dispose() {
        closeInput();
        iterator?.return().catch(() => undefined);
        frames = [];
      },
    };
  } catch (error) {
    closeInput();
    signal.throwIfAborted();
    throw error;
  }
}
