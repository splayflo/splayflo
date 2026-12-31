import type { EditSequenceAudio } from "@splayflo/flow";
import * as React from "react";
import { applyTimelineEdit } from "./applyTimelineEdit";
import { editAudioInRange } from "./editAudioInRange";
import { importEditRecording } from "./importEditRecording";
import { prepareEditSequenceAudio } from "./prepareEditSequenceAudio";
import type { PreparedEditSequenceAudio, TimelineClip } from "./types";
import type { EditorProps, useVideoEditor } from "./useVideoEditor";

const EMPTY_AUDIO: PreparedEditSequenceAudio = {
  soundtrack: null,
  effects: [],
};

export function useTimelineRecordings(
  { audio: saved, putBlob, getBlob, allowAudioImports, sources }: EditorProps,
  { locked, base, original, select, commit }: ReturnType<typeof useVideoEditor>
) {
  const audio = React.useMemo(
    () => editAudioInRange(saved, original.length, sources.fps),
    [saved, original.length, sources.fps]
  );
  const [buffers] = React.useState(() => new Map<string, AudioBuffer>());
  const [prepared, setPrepared] = React.useState<{
    audio: EditSequenceAudio;
    mix?: PreparedEditSequenceAudio;
    error?: string;
  } | null>(null);
  const [request, retry] = React.useState(0);
  const empty = !(audio.soundtrack || audio.effects.length);
  React.useEffect(() => {
    if (empty) {
      return;
    }
    const controller = new AbortController();
    prepareEditSequenceAudio(audio, getBlob, controller.signal, buffers)
      .then((mix) => {
        if (!controller.signal.aborted) {
          setPrepared({ audio, mix });
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setPrepared({
            audio,
            error:
              reason instanceof Error
                ? reason.message
                : "Could not read the recording",
          });
        }
      });
    return () => controller.abort();
  }, [audio, getBlob, buffers, request, empty]);
  const [importing, setImporting] = React.useState(false);
  const [error, setError] = React.useState("");
  const active = React.useRef<AbortController | null>(null);
  const cancelImport = React.useCallback(() => {
    active.current?.abort();
    active.current = null;
    setImporting(false);
  }, []);
  const allowed = !locked && allowAudioImports !== false;
  React.useLayoutEffect(() => {
    cancelImport();
    return () => {
      active.current?.abort();
    };
  }, [allowed, base, cancelImport]);
  const add = async (files: readonly File[], frame: number, lane?: number) => {
    if (!(allowed && files.length) || active.current) {
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setImporting(true);
    try {
      let tracks = base.audio;
      let last: TimelineClip | undefined;
      for (const file of files) {
        const media = await importEditRecording(
          file,
          putBlob,
          controller.signal,
          buffers
        );
        controller.signal.throwIfAborted();
        const available = Math.max(
          1,
          Math.round((media.durationMs * sources.fps) / 1000)
        );
        const length =
          original.length > frame
            ? Math.min(available, original.length - frame)
            : available;
        const fits = (index: number) =>
          tracks[index]?.clips.every(
            (c) => c.start >= frame + length || c.start + c.length <= frame
          );
        let target =
          lane !== undefined && fits(lane)
            ? lane
            : tracks.findIndex((track, i) => !track.muted && fits(i));
        if (target < 0) {
          target = tracks.length;
          tracks = applyTimelineEdit(
            tracks,
            { type: "addTrack", newId: crypto.randomUUID() },
            false
          );
        }
        last = {
          id: crypto.randomUUID(),
          media,
          available,
          start: frame,
          length,
          offset: 0,
          volume: 1,
          speed: 1,
          muted: false,
          fadeIn: 0,
          fadeOut: 0,
        };
        tracks = applyTimelineEdit(
          tracks,
          { type: "insert", index: target, clip: last },
          false
        );
      }
      if (last) {
        commit(
          "audio",
          tracks,
          files.length === 1 ? "Add audio clip" : "Add audio clips"
        );
        select({ kind: "audio", id: last.id });
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not import the recording"
        );
      }
    } finally {
      if (active.current === controller) {
        cancelImport();
      }
    }
  };
  const ready = prepared?.audio === audio ? prepared : null;
  return {
    add,
    allowed,
    importing,
    cancelImport,
    error,
    clearError: () => setError(""),
    failure: ready?.error,
    mix: empty ? EMPTY_AUDIO : ready?.mix,
    buffers,
    retry: () => {
      setPrepared(null);
      retry((n) => n + 1);
    },
  };
}
