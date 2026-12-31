import * as React from "react";
import { getEditWaveformPeaks } from "./getEditWaveformPeaks";
import { EDIT_SAMPLE_RATE } from "./prepareEditAudio";
import type { EditVideoSources, TimelineArt } from "./types";
import type { useTimelineRecordings } from "./useTimelineRecordings";
import type { useVideoEditor } from "./useVideoEditor";

/** Decode a small evenly spaced contact sheet once per source. Moving,
 * zooming and splitting only repaint from these small surfaces and peaks. */
export function useTimelineArt(
  sources: EditVideoSources,
  { spans, edits, original }: ReturnType<typeof useVideoEditor>,
  { mix, buffers }: ReturnType<typeof useTimelineRecordings>
) {
  const { fps } = sources;
  const { pictures, index } = original;
  const [sheets, setSheets] = React.useState(
    new Map<number, HTMLCanvasElement[]>()
  );
  React.useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      for (const [at, track] of sources.tracks.entries()) {
        if (controller.signal.aborted) {
          return;
        }
        const frames: HTMLCanvasElement[] = [];
        const source = pictures[at];
        const count = Math.min(16, source.length);
        if (!count) {
          continue;
        }
        const times = Array.from(
          { length: count },
          (_, i) =>
            track.timestamps[
              source[Math.floor((i * source.length) / count)].frame
            ]
        );
        try {
          for await (const sample of track.sink.samplesAtTimestamps(times)) {
            if (!sample) {
              continue;
            }
            try {
              if (controller.signal.aborted) {
                return;
              }
              const canvas = document.createElement("canvas");
              const fit = Math.min(
                160 / sample.displayWidth,
                96 / sample.displayHeight
              );
              canvas.width = Math.max(1, Math.round(sample.displayWidth * fit));
              canvas.height = Math.max(
                1,
                Math.round(sample.displayHeight * fit)
              );
              const ctx = canvas.getContext("2d");
              if (!ctx) {
                break;
              }
              sample.draw(ctx, 0, 0, canvas.width, canvas.height);
              frames.push(canvas);
            } finally {
              sample.close();
            }
          }
        } catch {
          // Thumbnails are optional. Playback reports actual decode errors.
        }
        if (!controller.signal.aborted && frames.length) {
          setSheets((previous) => new Map(previous).set(at, frames));
        }
      }
    };
    load();
    return () => controller.abort();
  }, [sources, pictures]);
  const tracks = React.useMemo(
    () =>
      spans.map((span, i) =>
        span
          ? getEditWaveformPeaks(
              span.buffer,
              span.buffer.length,
              Math.round(
                ((edits[i]?.audioOffset ?? 0) * EDIT_SAMPLE_RATE) / fps
              ),
              Math.min(4096, span.count * 4)
            )
          : []
      ),
    [spans, edits, fps]
  );
  const cache = React.useRef(new WeakMap<AudioBuffer, readonly number[]>());
  const [recordings, setRecordings] = React.useState(
    new Map<string, TimelineArt>()
  );
  React.useEffect(() => {
    if (!(mix && buffers.size)) {
      return;
    }
    const next = new Map<string, TimelineArt>();
    for (const [id, buffer] of buffers) {
      const peaks =
        cache.current.get(buffer) ??
        getEditWaveformPeaks(
          buffer,
          buffer.length,
          0,
          Math.min(
            8192,
            Math.max(1, Math.ceil((buffer.length * 100) / buffer.sampleRate))
          )
        );
      cache.current.set(buffer, peaks);
      next.set(id, { frames: [], peaks });
    }
    setRecordings(next);
  }, [buffers, mix]);
  const video = React.useMemo(() => {
    const next = new Map<string, TimelineArt>();
    for (const [edge, at] of index) {
      next.set(edge, { frames: sheets.get(at) ?? [], peaks: tracks[at] });
    }
    return next;
  }, [index, sheets, tracks]);
  return { video, audio: recordings };
}
