import { analyzeSpeedTrack } from "./analyzeSpeedTrack";
import { audioSpeedMixKey } from "./audioSpeedMixKey";
import { buildAudioSpeedCurve } from "./buildAudioSpeedCurve";
import { openSpeedVideo } from "./openSpeedVideo";
import { selectAudioWindow } from "./selectAudioWindow";
import type { AudioSpeedRenderInput, AudioSpeedSettings } from "./types";

/** Prepare the same full mix as the inline preview for a downstream run. */
export async function prepareAudioSpeedRender(
  audio: string,
  video: string,
  settings: AudioSpeedSettings,
  signal: AbortSignal
): Promise<AudioSpeedRenderInput> {
  const source = await openSpeedVideo(video, signal);
  const { duration } = source;
  source.dispose();
  const track = await analyzeSpeedTrack(audio, signal);
  const range = selectAudioWindow(
    track.duration,
    duration,
    settings.range.start
  );
  if (!range) {
    throw new Error(
      `Track is ${track.duration.toFixed(2)} s. Video needs ${duration.toFixed(2)} s.`
    );
  }
  return {
    audio,
    video,
    duration,
    start: range.start,
    mixKey: audioSpeedMixKey(settings),
    curve: buildAudioSpeedCurve(track, { ...settings, range }, duration),
  };
}
