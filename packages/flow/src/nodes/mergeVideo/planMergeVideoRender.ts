import { mergeVideoRenderKey } from "./mergeVideoRenderKey";
import { readClipEdit } from "./readClipEdit";
import { readEditArrangement } from "./readEditArrangement";
import { readEditSequenceAudio } from "./readEditSequenceAudio";
import type { MergeVideoInput, MergeVideoPlan, VideoMediaRef } from "./types";

/**
 * What Merge Video should render now, or why it cannot. Every wire takes
 * part, so an input's number in an error is its number on the card.
 */
export function planMergeVideoRender({
  inputs,
  edits,
  editAudio,
  editTimeline,
  seamless,
  loop,
}: {
  editAudio?: unknown;
  editTimeline?: unknown;
  edits?: Record<string, unknown>;
  inputs: readonly MergeVideoInput[];
  seamless: boolean;
  loop: boolean;
}): MergeVideoPlan {
  if (inputs.length === 0) {
    return { kind: "empty" };
  }
  const videos: VideoMediaRef[] = [];
  for (const input of inputs) {
    if (input.skipped === "loop") {
      return {
        kind: "blocked",
        error: `Input ${input.index} would loop back into this node`,
      };
    }
    if (input.skipped === "datatype") {
      return { kind: "blocked", error: `Input ${input.index} is not a video` };
    }
    if (input.clips) {
      // Edit Video stores edits by wire ID; only Merge Video accepts a
      // collection on one wire. Restored invalid editor wires stay visible.
      if (edits) {
        return {
          kind: "blocked",
          error: `Input ${input.index} needs an individual video`,
        };
      }
      if (input.clips.length === 0) {
        return { kind: "waiting", index: input.index };
      }
      videos.push(...input.clips);
      continue;
    }
    if (input.video === null) {
      return { kind: "waiting", index: input.index };
    }
    videos.push(input.video);
  }
  const ordered =
    edits && inputs.map((input) => readClipEdit(edits[input.edgeId]));
  const sequenceAudio = ordered && readEditSequenceAudio(editAudio);
  if (sequenceAudio && !sequenceAudio.ok) {
    return { kind: "blocked", error: sequenceAudio.error };
  }
  const audio = sequenceAudio?.audio;
  const layout =
    ordered && editTimeline != null
      ? readEditArrangement(editTimeline)
      : undefined;
  if (layout === null) {
    return { kind: "blocked", error: "Video track settings are invalid" };
  }
  const arrangement = layout && {
    layout,
    edgeIds: inputs.map((input) => input.edgeId),
  };
  return {
    ...(ordered && { edits: ordered }),
    ...(audio && { audio }),
    ...(arrangement && { arrangement }),
    kind: "ready",
    videos,
    renderKey: mergeVideoRenderKey({
      arrangement,
      edits: ordered,
      audio,
      seamless,
      loop,
      assetIds: videos.map((video) => video.assetId),
    }),
  };
}
