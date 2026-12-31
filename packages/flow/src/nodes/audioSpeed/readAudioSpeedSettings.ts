import {
  type AudioSpeedSettings,
  DEFAULT_AUDIO_SPEED_OUTPUT,
  DEFAULT_AUDIO_SPEED_SETTINGS,
} from "@splayflo/uikit";
import { isRecord } from "@/utils/isRecord";

export function readAudioSpeedSettings(value: unknown): AudioSpeedSettings {
  const defaults = DEFAULT_AUDIO_SPEED_SETTINGS;
  if (!isRecord(value)) {
    return defaults;
  }
  const range = isRecord(value.range) ? value.range : {};
  const start =
    typeof range.start === "number" && Number.isFinite(range.start)
      ? Math.max(0, range.start)
      : defaults.range.start;
  const end =
    typeof range.end === "number" && Number.isFinite(range.end)
      ? Math.max(start, range.end)
      : Math.max(start, defaults.range.end);
  const bands: readonly unknown[] = Array.isArray(value.bands)
    ? value.bands
    : [];
  const reverseLimitMs =
    typeof value.reverseLimitMs === "number" &&
    Number.isFinite(value.reverseLimitMs)
      ? Math.max(0, Math.min(50, value.reverseLimitMs))
      : defaults.reverseLimitMs;
  const output = isRecord(value.output) ? value.output : {};
  const { fps, resolution } = output;
  return {
    range: { start, end },
    bands: defaults.bands.map((fallback) => {
      const band = bands.find(
        (candidate) => isRecord(candidate) && candidate.id === fallback.id
      );
      if (!isRecord(band)) {
        return fallback;
      }
      const { detector, direction, strength } = band;
      return {
        id: fallback.id,
        detector:
          detector === "level" ||
          detector === "attack" ||
          detector === "release" ||
          (detector === "pitchFall" && fallback.id === "sub")
            ? detector
            : fallback.detector,
        direction:
          direction === "push" || direction === "pull"
            ? direction
            : fallback.direction,
        strength:
          typeof strength === "number" && Number.isFinite(strength)
            ? Math.max(0, Math.min(10, strength))
            : fallback.strength,
      };
    }),
    reverseLimitMs,
    output: {
      fps:
        fps === 24 || fps === 25 || fps === 30 || fps === 60
          ? fps
          : DEFAULT_AUDIO_SPEED_OUTPUT.fps,
      resolution:
        resolution === "720p"
          ? resolution
          : DEFAULT_AUDIO_SPEED_OUTPUT.resolution,
    },
  };
}
