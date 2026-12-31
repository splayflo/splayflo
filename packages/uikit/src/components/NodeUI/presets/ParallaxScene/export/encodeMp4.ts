import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  Quality,
} from "mediabunny";
import type { FrameSink, SinkOptions } from "./types";

/** H.264 in MP4 through WebCodecs, from the surface's canvas. */
export async function openSink({
  surface,
  fps,
  frameCount,
  durationSeconds,
  soundtrack,
}: SinkOptions): Promise<FrameSink> {
  const quality = new Quality("high");
  const encodable = await canEncodeVideo("avc", {
    width: surface.width,
    height: surface.height,
    quality,
    frameRate: fps,
  }).catch(() => false);
  if (!encodable) {
    throw new Error("This browser cannot encode H.264 video");
  }
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(surface.canvas, { codec: "avc", quality });
  const constantRate =
    durationSeconds === undefined ||
    Math.abs(durationSeconds * fps - frameCount) < 1e-7;
  // Mediabunny snaps timestamps and durations to the metadata frame rate.
  output.addVideoTrack(source, constantRate ? { frameRate: fps } : {});
  const audio = soundtrack
    ? new AudioBufferSource({ codec: "pcm-s16" })
    : undefined;
  if (audio) {
    output.addAudioTrack(audio);
  }
  try {
    await output.start();
    // The in-memory MP4 muxer interleaves by timestamp. PCM adds no priming
    // samples, so the first audible sample shares the first picture timestamp.
    if (audio && soundtrack) {
      await audio.add(soundtrack);
      audio.close();
    }
  } catch (error) {
    await output.cancel();
    throw error;
  }
  return {
    add: (index) => {
      const at = index / fps;
      const duration =
        constantRate || durationSeconds === undefined
          ? 1 / fps
          : Math.min(1 / fps, durationSeconds - at);
      return source.add(at, duration);
    },
    finish: async () => {
      source.close();
      await output.finalize();
      const buffer = output.target.buffer;
      if (buffer === null) {
        throw new Error("The video was not written");
      }
      return new Blob([buffer], { type: "video/mp4" });
    },
    cancel: () => output.cancel(),
  };
}
