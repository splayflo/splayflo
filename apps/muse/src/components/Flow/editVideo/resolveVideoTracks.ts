import type { ClipEdit, EditArrangement, VideoPlacement } from "@splayflo/flow";
import type { EditPicture } from "./types";

export type VideoPlan = {
  layout: EditArrangement;
  // Position in the retimed source's frame index, not its position on the timeline.
  index: ReadonlyMap<string, number>;
  pictures: readonly (readonly EditPicture[])[];
  audible: readonly { index: number; clip: VideoPlacement }[];
  length: number;
  limited: boolean;
  limits: ReadonlyMap<
    string,
    { saved: VideoPlacement; effective: VideoPlacement }
  >;
  /** Index of an input still in use whose timing leaves no usable frames. */
  emptySource?: number;
};

/** A legacy sequence follows wire order until its first picture edit.
 * An explicit cut follows wire identity. New inputs append to V1. */
export function resolveVideoTracks(
  pictures: VideoPlan["pictures"],
  edgeIds: readonly string[],
  edits: readonly ClipEdit[],
  layout?: EditArrangement
): VideoPlan {
  const index = new Map(edgeIds.map((id, i) => [id, i]));
  const known = new Set(layout?.wires);
  const ids = new Set<string>();
  const limits = new Map<
    string,
    { saved: VideoPlacement; effective: VideoPlacement }
  >();
  let emptySource: number | undefined;
  const tracks = (
    layout?.tracks ?? [
      { id: "primary", hidden: false, muted: false, clips: [] },
    ]
  ).map((track) => ({
    ...track,
    clips: track.clips.flatMap((clip): VideoPlacement[] => {
      const at = index.get(clip.edgeId);
      if (at === undefined) {
        return [];
      }
      const count = pictures[at].length;
      if (!count) {
        emptySource ??= at;
        return [];
      }
      const offset = clip.offset < count ? clip.offset : count - 1;
      const length = Math.min(
        clip.length,
        Math.ceil((count - offset) / clip.speed)
      );
      ids.add(clip.id);
      const tailTrim = Math.max(
        length === clip.length ? (clip.tailTrim ?? 0) : 0,
        offset + length * clip.speed - count
      );
      if (
        offset === clip.offset &&
        length === clip.length &&
        tailTrim === (clip.tailTrim ?? 0)
      ) {
        return [clip];
      }
      const effective = {
        ...clip,
        offset,
        length,
        tailTrim: tailTrim || undefined,
      };
      limits.set(clip.id, { saved: clip, effective });
      return [effective];
    }),
  }));
  const main = tracks[0].clips;
  const end = (lane: readonly VideoPlacement[]) => {
    const last = lane.at(-1);
    return last ? last.start + last.length : 0;
  };
  for (const [at, edgeId] of edgeIds.entries()) {
    if (known.has(edgeId)) {
      continue;
    }
    if (!pictures[at].length) {
      emptySource ??= at;
      continue;
    }
    let id = `source-${edgeId}`;
    while (ids.has(id)) {
      id += "-";
    }
    ids.add(id);
    const last = main.at(-1);
    const reserved = last && limits.get(last.id)?.saved;
    main.push({
      id,
      edgeId,
      offset: 0,
      length: pictures[at].length,
      // New inputs must not occupy a temporarily shortened out point.
      start: reserved ? reserved.start + reserved.length : end(main),
      volume: 1,
      muted: edits[at]?.audioMuted ?? false,
      speed: 1,
      scale: 1,
      opacity: 1,
      x: 0.5,
      y: 0.5,
    });
  }
  const audible = tracks.flatMap((track) =>
    track.muted
      ? []
      : track.clips.flatMap((clip) => {
          const at = index.get(clip.edgeId);
          return at === undefined || clip.muted || !clip.volume
            ? []
            : [{ index: at, clip }];
        })
  );
  return {
    layout: {
      version: 1,
      ...(layout?.fps && { fps: layout.fps }),
      wires: [...edgeIds],
      tracks,
    },
    index,
    pictures,
    limited: limits.size > 0,
    limits,
    emptySource,
    audible,
    length: tracks.reduce(
      (length, track) => Math.max(length, end(track.clips)),
      0
    ),
  };
}
