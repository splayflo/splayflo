import type { EditSequenceAudio, VideoEditChange } from "@splayflo/flow";
import type { VideoPlan } from "./resolveVideoTracks";
import type { TimelineLane, TrackKind } from "./types";

/** Write only the edited half of the timeline. Keep original sub-frame
 * recording times on clips whose geometry did not change. */
export function serializeTimelineEdit(
  kind: TrackKind,
  tracks: readonly TimelineLane[],
  label: string,
  wires: readonly string[],
  audio: EditSequenceAudio,
  fps: number,
  limits?: VideoPlan["limits"]
): VideoEditChange {
  if (kind === "video") {
    return {
      kind: "arrangement",
      label,
      layout: {
        version: 1,
        fps,
        wires,
        tracks: tracks.map((lane) => ({
          ...lane,
          clips: lane.clips.map((clip, i) => {
            if (!("edgeId" in clip)) {
              throw new Error("Audio cannot be placed on a video track");
            }
            const { available: _available, ...placement } = clip;
            const limit = limits?.get(clip.id);
            if (limit) {
              const { saved, effective } = limit;
              // Only explicit timing changes or placing another clip inside
              // the reserved interval can shorten the saved source range.
              if (
                clip.offset === effective.offset &&
                clip.length === effective.length &&
                clip.speed === effective.speed &&
                clip.tailTrim === effective.tailTrim
              ) {
                const next =
                  lane.clips[i + 1]?.start ?? Number.POSITIVE_INFINITY;
                const length = Math.min(saved.length, next - clip.start);
                return {
                  ...placement,
                  offset: saved.offset,
                  length,
                  tailTrim:
                    length === saved.length ? saved.tailTrim : undefined,
                };
              }
            }
            return placement;
          }),
        })),
      },
    };
  }
  const previous = new Map(audio.effects.map((cue) => [cue.id, cue]));
  return {
    kind: "audio",
    label,
    audio: {
      version: 1,
      soundtrack: null,
      tracks: tracks.map(({ id, muted }) => ({ id, muted })),
      effects: tracks.flatMap((lane, track) =>
        lane.clips.map((clip) => {
          if (!("media" in clip)) {
            throw new Error("Video cannot be placed on an audio track");
          }
          const prior = previous.get(clip.id);
          const durationSeconds =
            prior &&
            Math.max(1, Math.round(prior.durationSeconds * fps)) === clip.length
              ? prior.durationSeconds
              : clip.length / fps;
          return {
            id: clip.id,
            media: clip.media,
            track,
            volume: clip.volume,
            muted: clip.muted,
            startSeconds:
              prior && Math.round(prior.startSeconds * fps) === clip.start
                ? prior.startSeconds
                : clip.start / fps,
            sourceStartSeconds:
              prior && prior.sourceStartSeconds * fps === clip.offset
                ? prior.sourceStartSeconds
                : clip.offset / fps,
            durationSeconds,
            ...(clip.fadeInRamp && { fadeInRamp: clip.fadeInRamp }),
            ...(clip.fadeOutRamp && { fadeOutRamp: clip.fadeOutRamp }),
            fadeInSeconds: Math.min(
              durationSeconds,
              prior && prior.fadeInSeconds * fps === clip.fadeIn
                ? prior.fadeInSeconds
                : clip.fadeIn / fps
            ),
            fadeOutSeconds: Math.min(
              durationSeconds,
              prior && prior.fadeOutSeconds * fps === clip.fadeOut
                ? prior.fadeOutSeconds
                : clip.fadeOut / fps
            ),
          };
        })
      ),
    },
  };
}
