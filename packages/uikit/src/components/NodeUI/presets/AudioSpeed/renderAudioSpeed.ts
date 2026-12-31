import { evenFitLongSide } from "@/components/NodeUI/presets/DepthPreviewNode/utils/evenFitLongSide";
import { createExportSurface } from "@/components/NodeUI/presets/ParallaxScene/export/createExportSurface";
import type { FrameSink } from "@/components/NodeUI/presets/ParallaxScene/export/types";
import { fitMotionSoundtrack } from "@/components/NodeUI/presets/ProceduralMotion/fitMotionSoundtrack";
import { audioSpeedFrameAt } from "./audioSpeedFrameAt";
import { openSpeedVideo } from "./openSpeedVideo";
import type {
  AudioSpeedOutputSettings,
  AudioSpeedRenderFile,
  AudioSpeedRenderInput,
} from "./types";

export async function renderAudioSpeed(
  input: AudioSpeedRenderInput,
  settings: AudioSpeedOutputSettings,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void
): Promise<AudioSpeedRenderFile> {
  signal.throwIfAborted();
  const { openSink } = await import(
    "@/components/NodeUI/presets/ParallaxScene/export/encodeMp4"
  );
  const { fps, resolution } = settings;
  const shortSide = resolution === "720p" ? 720 : 1080;
  const video = await openSpeedVideo(input.video, signal, (size) => {
    const aspect =
      Math.max(size.width, size.height) / Math.min(size.width, size.height);
    return evenFitLongSide(size, Math.min(aspect, 16 / 9) * shortSide);
  });
  let sink: FrameSink | undefined;
  try {
    signal.throwIfAborted();
    const audio = await fetch(input.audio, { signal });
    if (!audio.ok) {
      throw new Error("The soundtrack could not be opened.");
    }
    const context = new OfflineAudioContext(1, 1, 48_000);
    const decoded = await context.decodeAudioData(await audio.arrayBuffer());
    signal.throwIfAborted();
    const soundtrack = fitMotionSoundtrack(
      decoded,
      input.duration,
      input.start
    );
    const { width, height } = video;
    const surface = createExportSurface({ width, height }, "mp4");
    const count = Math.max(1, Math.ceil(input.duration * fps - 1e-7));
    sink = await openSink({
      surface,
      fps,
      frameCount: count,
      durationSeconds: input.duration,
      paletteFrames: [],
      soundtrack,
    });
    for (let index = 0; index < count; index++) {
      signal.throwIfAborted();
      const { position } = audioSpeedFrameAt(
        input.curve,
        input.duration,
        index / fps
      );
      const frame = await video.frame(position);
      signal.throwIfAborted();
      if (!frame) {
        throw new Error("A source video frame could not be decoded.");
      }
      surface.context.drawImage(frame, 0, 0);
      await sink.add(index);
      onProgress(index + 1, count);
      // Yield so the page can update progress and receive Stop.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    signal.throwIfAborted();
    const blob = await sink.finish();
    signal.throwIfAborted();
    return {
      blob,
      name: `audio-speed_${width}x${height}_${fps}fps.mp4`,
      width,
      height,
      fps,
      durationMs: Math.round(input.duration * 1000),
    };
  } catch (error) {
    await sink?.cancel().catch(() => undefined);
    throw error;
  } finally {
    video.dispose();
  }
}
