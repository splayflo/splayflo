import type { VideoTimelineProps } from "@splayflo/flow";
import { useIsPresent } from "motion/react";
import * as React from "react";
import { applyTimelineEdit } from "./applyTimelineEdit";
import { buildSourceClock } from "./buildSourceClock";
import { buildTimelineModel } from "./buildTimelineModel";
import { EDIT_LABELS } from "./constants";
import { prepareEditAudio } from "./prepareEditAudio";
import { resolveVideoTracks } from "./resolveVideoTracks";
import { serializeTimelineEdit } from "./serializeTimelineEdit";
import type {
  ClipSelection,
  EditVideoSources,
  SelectedClip,
  TimelineEdit,
  TimelineLane,
  TimelineModel,
  TrackKind,
} from "./types";

export type EditorProps = VideoTimelineProps & {
  sources: EditVideoSources;
  allowAudioImports?: boolean;
};

export function useVideoEditor({
  sources,
  clips,
  audio,
  layout,
  onChange,
  readOnly,
  seamless,
  loop,
}: EditorProps) {
  const { fps } = sources;
  const present = useIsPresent();
  // The node also refreshes its props for unrelated output and history writes.
  // Keep the expensive source clocks keyed only by source edits.
  const wires = layout?.wires ?? clips.map((c) => c.edgeId);
  const sourceKey = React.useMemo(
    () => JSON.stringify([clips.map((c) => [c.edgeId, c.edit]), wires]),
    [clips, wires]
  );
  const [source, setSource] = React.useState({ key: sourceKey, clips, wires });
  if (source.key !== sourceKey) {
    setSource({ key: sourceKey, clips, wires });
  }
  const { pictures, edits, edges, sourceOrder, spans } = React.useMemo(() => {
    const settings = source.clips.map((c) => c.edit);
    const edgeIds = source.clips.map((c) => c.edgeId);
    const clock = buildSourceClock(
      sources.tracks,
      settings,
      seamless,
      loop,
      fps,
      { wires: source.wires, edgeIds }
    );
    return {
      pictures: clock.pictures,
      edits: settings,
      edges: edgeIds,
      sourceOrder: clock.indices.map((i) => edgeIds[i]),
      spans: prepareEditAudio(
        sources.tracks,
        clock.frames,
        settings,
        loop,
        fps
      ),
    };
  }, [source, sources, seamless, loop, fps]);
  const original = React.useMemo(
    () => resolveVideoTracks(pictures, edges, edits, layout),
    [pictures, edges, edits, layout]
  );
  const base = React.useMemo(
    () => buildTimelineModel(original, audio, fps),
    [original, audio, fps]
  );
  const [ripple, setRipple] = React.useState(true);
  const [selection, select] = React.useState<ClipSelection | null>(() => {
    const first = base.video.find((lane) => lane.clips.length)?.clips[0];
    return first ? { kind: "video", id: first.id } : null;
  });
  const [pending, setPending] = React.useState<{
    base: TimelineModel;
    kind: TrackKind;
    tracks: readonly TimelineLane[];
  } | null>(null);
  // Do not save an effective plan that omits an unavailable placement.
  const locked = readOnly || !present || original.emptySource !== undefined;
  const draft = !locked && pending?.base === base ? pending : null;
  if (pending && !draft) {
    setPending(null);
  }
  const model = React.useMemo(
    () => (draft ? { ...base, [draft.kind]: draft.tracks } : base),
    [draft, base]
  );
  const selected = React.useMemo((): SelectedClip | null => {
    if (!selection) {
      return null;
    }
    for (const [index, lane] of model[selection.kind].entries()) {
      const clip = lane.clips.find((item) => item.id === selection.id);
      if (clip) {
        return { ...selection, index, clip };
      }
    }
    return null;
  }, [model, selection]);
  const plan = React.useMemo(() => {
    if (draft?.kind !== "video") {
      return original;
    }
    const change = serializeTimelineEdit(
      "video",
      draft.tracks,
      "Preview",
      sourceOrder,
      audio,
      fps,
      original.limits
    );
    return change.kind === "arrangement" && change.layout
      ? resolveVideoTracks(pictures, edges, edits, change.layout)
      : original;
  }, [draft, original, edges, edits, pictures, audio, fps, sourceOrder]);
  const cancel = React.useCallback(() => setPending(null), []);
  const commit = React.useCallback(
    (kind: TrackKind, tracks: readonly TimelineLane[], label: string) => {
      cancel();
      if (
        locked ||
        tracks === base[kind] ||
        JSON.stringify(tracks) === JSON.stringify(base[kind])
      ) {
        return;
      }
      onChange(
        serializeTimelineEdit(
          kind,
          tracks,
          label,
          sourceOrder,
          audio,
          fps,
          original.limits
        )
      );
    },
    [cancel, locked, base, onChange, sourceOrder, audio, fps, original.limits]
  );
  const command = React.useCallback(
    (kind: TrackKind, edit: TimelineEdit, preview = false) => {
      if (locked) {
        return base[kind];
      }
      const tracks = applyTimelineEdit(base[kind], edit, ripple);
      if (preview) {
        setPending(tracks === base[kind] ? null : { base, kind, tracks });
        return tracks;
      }
      commit(kind, tracks, EDIT_LABELS[edit.type]);
      if (tracks === base[kind]) {
        return tracks;
      }
      if (edit.type === "insert") {
        select({ kind, id: edit.clip.id });
      }
      if (edit.type === "split") {
        select({ kind, id: edit.newId });
      }
      if (edit.type === "delete") {
        select(null);
      }
      return tracks;
    },
    [locked, base, ripple, commit]
  );
  return {
    edits,
    spans,
    base,
    original,
    plan,
    model,
    select,
    selection,
    selected,
    command,
    commit,
    cancel,
    drafting: Boolean(draft),
    locked,
    ripple,
    setRipple,
  };
}
