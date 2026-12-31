import type { EditSequenceAudio } from "@splayflo/flow";
import { resolveEditSoundCue } from "./resolveEditSoundCue";
import type { VideoPlan } from "./resolveVideoTracks";
import type { TimelineClip, TimelineModel } from "./types";

/** Present the old bed and overlapping effects as ordinary editable lanes.
 * Nothing is written back on open. Explicit lane ownership wins when it fits. */
export function buildTimelineModel(
  plan: VideoPlan,
  audio: EditSequenceAudio,
  fps: number
): TimelineModel {
  // Give legacy tracks a repeatable identity until their first saved edit.
  // An empty track can disappear from the middle while its neighbors stay put.
  const saved = new Set(
    [...plan.layout.tracks, ...(audio.tracks ?? [])].map((t) => t.id)
  );
  const originalId = (name: string) => {
    let id = name;
    while (saved.has(id)) {
      id += "-";
    }
    return id;
  };
  const video = plan.layout.tracks.map((lane, i) => ({
    ...lane,
    id: lane.id ?? originalId(`video-${i}`),
    clips: lane.clips.map((clip) => {
      const index = plan.index.get(clip.edgeId);
      return {
        ...clip,
        available: index === undefined ? 0 : plan.pictures[index].length,
      };
    }),
  }));
  const lane = (
    index: number,
    muted = false,
    id = originalId(`audio-${index}`)
  ): {
    id: string;
    muted: boolean;
    hidden: boolean;
    clips: TimelineClip[];
  } => ({
    id,
    muted,
    hidden: false,
    clips: [],
  });
  const tracks = audio.tracks?.map(({ id, muted }, i) =>
    lane(i, muted, id)
  ) ?? [lane(0)];
  if (audio.soundtrack) {
    let id = "soundtrack";
    while (audio.effects.some((cue) => cue.id === id)) {
      id += "-";
    }
    const { media, muted } = audio.soundtrack;
    const length = Math.max(1, Math.round((media.durationMs * fps) / 1000));
    tracks[0].clips.push({
      id,
      media,
      muted,
      start: 0,
      offset: 0,
      length,
      available: length,
      volume: 1,
      speed: 1,
      fadeIn: 0,
      fadeOut: 0,
    });
  }
  for (const cue of [...audio.effects].sort(
    (a, b) => a.startSeconds - b.startSeconds
  )) {
    const {
      startFrame: start,
      lengthFrames: length,
      media,
      sourceStartSeconds,
      fadeInSeconds,
      fadeOutSeconds,
    } = resolveEditSoundCue(cue, fps);
    const free = (track: (typeof tracks)[number]) => {
      const prior = track.clips.at(-1);
      return !prior || prior.start + prior.length <= start;
    };
    const requested = cue.track === undefined ? undefined : tracks[cue.track];
    const muted = requested?.muted ?? false;
    let target =
      requested && free(requested)
        ? requested
        : tracks.find((track) => track.muted === muted && free(track));
    if (!target) {
      target = lane(tracks.length, muted);
      tracks.push(target);
    }
    target.clips.push({
      id: cue.id,
      media,
      start,
      length,
      offset: sourceStartSeconds * fps,
      available: Math.max(1, Math.round((media.durationMs * fps) / 1000)),
      speed: 1,
      muted: cue.muted ?? false,
      volume: cue.volume ?? 1,
      fadeIn: fadeInSeconds * fps,
      fadeOut: fadeOutSeconds * fps,
      ...(cue.fadeInRamp && { fadeInRamp: cue.fadeInRamp }),
      ...(cue.fadeOutRamp && { fadeOutRamp: cue.fadeOutRamp }),
    });
  }
  return { video, audio: tracks };
}
