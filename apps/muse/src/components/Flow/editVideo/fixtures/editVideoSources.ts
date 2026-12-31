import type { EditVideoSources } from "@/components/Flow/editVideo/types";

export function editVideoSources(
  counts: readonly number[],
  audio = false
): EditVideoSources {
  return {
    fps: 24,
    width: 320,
    height: 240,
    tracks: counts.map((count) => ({
      timestamps: Array.from({ length: count }, (_, frame) => frame / 24),
      boundaries: Array.from({ length: count + 1 }, (_, frame) => frame / 24),
      audio: audio
        ? {
            start: 0,
            buffer: new AudioBuffer({
              sampleRate: 48_000,
              numberOfChannels: 1,
              length: count * 2000,
            }),
          }
        : null,
      sink: {
        async *samplesAtTimestamps(times) {
          for await (const _time of times) {
            yield null;
          }
        },
      },
    })),
  };
}
