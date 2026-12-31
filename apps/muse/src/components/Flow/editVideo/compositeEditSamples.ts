import type { VideoPlacement } from "@splayflo/flow";
import { VideoSample } from "mediabunny";
import { fitEditLayer } from "./fitEditLayer";
import type { EditTrack } from "./indexEditTracks";
import type { VideoPlan } from "./resolveVideoTracks";

/** Stream only visible runs. Full-size opaque shots go straight from their
 * decoder to the consumer. Reuse one surface for layers, letterboxing and gaps. */
export async function* compositeEditSamples(
  plan: VideoPlan,
  tracks: readonly EditTrack[],
  size: { width: number; height: number },
  signal: AbortSignal,
  start = 0,
  end = plan.length,
  preview?: { stills?: Map<string, VideoSample> }
): AsyncGenerator<VideoSample> {
  const { width, height } = size;
  const cache =
    preview?.stills && end === start + 1 ? preview.stills : undefined;
  let context:
    | OffscreenCanvasRenderingContext2D
    | CanvasRenderingContext2D
    | null = null;
  const events = new Map<
    number,
    { track: number; clip: VideoPlacement | null }[]
  >();
  const add = (frame: number, track: number, clip: VideoPlacement | null) => {
    const at = events.get(frame) ?? [];
    at.push({ track, clip });
    events.set(frame, at);
  };
  const last = Math.min(plan.length, end);
  for (const [index, lane] of plan.layout.tracks.entries()) {
    if (lane.hidden) {
      continue;
    }
    for (const clip of lane.clips) {
      if (clip.start >= last) {
        break;
      }
      if (clip.opacity === 0 || clip.start + clip.length <= start) {
        continue;
      }
      add(Math.max(start, clip.start), index, clip);
      add(Math.min(last, clip.start + clip.length), index, null);
    }
  }
  const cuts = [...new Set([start, ...events.keys(), last])].sort(
    (a, b) => a - b
  );
  const stack = new Map<number, VideoPlacement>();
  for (let i = 0; i < cuts.length - 1; i++) {
    signal.throwIfAborted();
    const first = cuts[i],
      stop = cuts[i + 1];
    for (const { track, clip } of events.get(first) ?? []) {
      if (clip) {
        stack.set(track, clip);
      } else {
        stack.delete(track);
      }
    }
    const layers: {
      stream: ReturnType<EditTrack["sink"]["samplesAtTimestamps"]>;
      clip: VideoPlacement;
      index: number;
      full: boolean;
      key?: string;
    }[] = [];
    for (const [, clip] of [...stack].sort(([a], [b]) => b - a)) {
      const index = plan.index.get(clip.edgeId);
      if (index === undefined) {
        throw new Error("A video input is no longer available");
      }
      const source = tracks[index];
      const pictures = plan.pictures[index];
      const sourceFrame = (frame: number) => {
        const offset = Math.min(
          pictures.length - 1,
          Math.floor(clip.offset + (frame - clip.start) * clip.speed)
        );
        return pictures[offset].frame;
      };
      function* timestamps() {
        for (let frame = first; frame < stop; frame++) {
          signal.throwIfAborted();
          yield source.timestamps[sourceFrame(frame)];
        }
      }
      const stream = source.sink.samplesAtTimestamps(timestamps());
      const full = clip.scale === 1 && clip.opacity === 1;
      layers.unshift({
        stream,
        clip,
        index,
        full,
        key: cache ? `${index}:${sourceFrame(first)}` : undefined,
      });
      if (
        full &&
        source.width &&
        source.height &&
        source.width * height === source.height * width
      ) {
        break;
      }
    }
    try {
      for (let frame = first; frame < stop; frame++) {
        signal.throwIfAborted();
        const samples: VideoSample[] = [];
        try {
          for (const layer of layers) {
            const cached = layer.key && cache?.get(layer.key);
            if (cached) {
              samples.push(cached.clone());
              continue;
            }
            const next = await layer.stream.next();
            if (next.done || !next.value) {
              throw new Error(
                `Input ${layer.index + 1} has an unreadable frame`
              );
            }
            samples.push(next.value);
            signal.throwIfAborted();
            if (cache && layer.key) {
              // Keep a small bound on decoder-backed frames during scrubbing.
              if (cache.size >= 4) {
                const oldest = cache.keys().next();
                if (!oldest.done) {
                  cache.get(oldest.value)?.close();
                  cache.delete(oldest.value);
                }
              }
              cache.set(layer.key, next.value.clone());
            }
          }
          if (
            layers.length === 1 &&
            layers[0].full &&
            ((samples[0].displayWidth === width &&
              samples[0].displayHeight === height) ||
              (preview &&
                samples[0].displayWidth * height ===
                  samples[0].displayHeight * width))
          ) {
            const direct = samples[0];
            samples.length = 0;
            yield direct;
            continue;
          }
          if (!context) {
            const canvas =
              typeof OffscreenCanvas === "undefined"
                ? document.createElement("canvas")
                : new OffscreenCanvas(width, height);
            canvas.width = width;
            canvas.height = height;
            context = canvas.getContext("2d");
            if (!context) {
              throw new Error("This browser cannot draw the video layers");
            }
          }
          context.globalAlpha = 1;
          context.fillStyle = "black";
          context.fillRect(0, 0, width, height);
          for (const [at, sample] of samples.entries()) {
            const clip = layers[at].clip;
            const rect = fitEditLayer(
              clip,
              size,
              sample.displayWidth,
              sample.displayHeight
            );
            context.globalAlpha = clip.opacity;
            sample.draw(context, rect.x, rect.y, rect.width, rect.height);
          }
          yield new VideoSample(context.canvas, { timestamp: 0 });
        } finally {
          for (const sample of samples) {
            sample.close();
          }
        }
      }
    } finally {
      for (const layer of layers) {
        await layer.stream.return?.();
      }
    }
  }
}
