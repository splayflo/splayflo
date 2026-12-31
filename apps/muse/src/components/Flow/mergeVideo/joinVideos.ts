import {
  type JoinVideosFn,
  NOTHING_TO_JOIN_ERROR,
  selectJoinFrames,
} from "@splayflo/flow";
import {
  AudioBufferSource,
  BufferTarget,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  Quality,
  type VideoSample,
  VideoSampleSink,
  VideoSampleSource,
} from "mediabunny";
import { buildSourceClock } from "@/components/Flow/editVideo/buildSourceClock";
import { compositeEditSamples } from "@/components/Flow/editVideo/compositeEditSamples";
import { editAudioInRange } from "@/components/Flow/editVideo/editAudioInRange";
import { indexEditTracks } from "@/components/Flow/editVideo/indexEditTracks";
import { mixEditAudio } from "@/components/Flow/editVideo/mixEditAudio";
import { prepareEditAudio } from "@/components/Flow/editVideo/prepareEditAudio";
import { prepareEditSequenceAudio } from "@/components/Flow/editVideo/prepareEditSequenceAudio";
import {
  type EditAudio,
  readEditAudio,
} from "@/components/Flow/editVideo/readEditAudio";
import { resolveEditFrameRate } from "@/components/Flow/editVideo/resolveEditFrameRate";
import { resolveVideoTracks } from "@/components/Flow/editVideo/resolveVideoTracks";
import { joinBitrate } from "./joinBitrate";
import { openJoinTracks } from "./openJoinTracks";

/**
 * Joins whole MP4 videos into one H.264 MP4 through WebCodecs. Every frame
 * is decoded and encoded again, which is what lets a join leave frames out
 * at the seams. Edit Video also renders the source audio on that frame clock.
 */
export const joinVideos = async ({
  audio,
  arrangement,
  inputs,
  edits,
  seamless,
  loop,
  signal,
}: Parameters<JoinVideosFn>[0]): ReturnType<JoinVideosFn> => {
  const checked = await openJoinTracks(
    inputs,
    signal,
    edits ? "edit" : "merge"
  );
  if (!checked.ok) {
    return checked;
  }
  const { tracks } = checked;
  try {
    const fps =
      arrangement && edits
        ? resolveEditFrameRate(
            arrangement.layout,
            arrangement.edgeIds,
            tracks.map((track) => track.fps ?? checked.fps)
          )
        : checked.fps;
    const bitrate = joinBitrate(tracks.map((track) => track.bitrate));
    const quality =
      bitrate === null ? new Quality("high") : new Quality({ bitrate });
    const encodable = await canEncodeVideo("avc", {
      width: checked.width,
      height: checked.height,
      quality,
      frameRate: fps,
    }).catch(() => false);
    if (!encodable) {
      return { ok: false, error: "This browser cannot encode H.264 video" };
    }
    signal.throwIfAborted();

    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target: new BufferTarget(),
    });
    const source = new VideoSampleSource({ codec: "avc", quality });
    output.addVideoTrack(source, { frameRate: fps });
    let samples: AsyncIterable<VideoSample>;
    let mix: AudioBuffer | null = null;
    if (edits) {
      const indexed = await indexEditTracks(tracks, signal);
      const { frames, pictures } = buildSourceClock(
        indexed,
        edits,
        seamless,
        loop,
        fps,
        arrangement && {
          wires: arrangement.layout.wires,
          edgeIds: arrangement.edgeIds,
        }
      );
      const plan = resolveVideoTracks(
        pictures,
        arrangement?.edgeIds ?? indexed.map((_, i) => String(i)),
        edits,
        arrangement?.layout
      );
      if (plan.emptySource !== undefined) {
        return {
          ok: false,
          error: `Input ${plan.emptySource + 1} has no frames. Open the editor to review the clip or replace its source.`,
        };
      }
      if (!plan.length) {
        return {
          ok: false,
          error: "Add a video clip to the timeline before rendering.",
        };
      }
      const audible = new Set(plan.audible.map((item) => item.index));
      const audioTracks: { boundaries: number[]; audio: EditAudio | null }[] =
        [];
      for (const [i, indexedTrack] of indexed.entries()) {
        const audio = audible.has(i)
          ? await readEditAudio(tracks[i].track, signal)
          : null;
        audioTracks.push({ boundaries: indexedTrack.boundaries, audio });
      }
      const spans = prepareEditAudio(audioTracks, frames, edits, loop, fps);
      const sequence = audio
        ? await prepareEditSequenceAudio(
            editAudioInRange(audio.settings, plan.length, fps),
            audio.getBlob,
            signal
          )
        : undefined;
      mix = mixEditAudio(spans, edits, plan, fps, sequence);
      samples = compositeEditSamples(plan, indexed, checked, signal);
    } else {
      samples = selectJoinFrames<VideoSample>({
        inputs: tracks.map(
          ({ track }) =>
            () =>
              new VideoSampleSink(track).samples()
        ),
        seamless,
        loop,
        drop: (sample) => sample.close(),
      });
    }
    let audioSource: AudioBufferSource | undefined;
    if (mix) {
      // Integer PCM has no encoder priming or trailing padding. The MP4's
      // sound begins and ends on the same output samples as the preview.
      audioSource = new AudioBufferSource({ codec: "pcm-s16" });
      output.addAudioTrack(audioSource);
    }
    signal.throwIfAborted();
    await output.start();
    let written = 0;
    const writeVideo = async () => {
      for await (const sample of samples) {
        try {
          signal.throwIfAborted();
          sample.setTimestamp(written / fps);
          sample.setDuration(1 / fps);
          await source.add(sample);
        } finally {
          sample.close();
        }
        written += 1;
      }
      source.close();
    };
    try {
      await Promise.all([
        writeVideo(),
        mix && audioSource
          ? audioSource.add(mix).then(() => audioSource.close())
          : undefined,
      ]);
    } catch (error) {
      await output.cancel();
      throw error;
    }
    if (written === 0) {
      await output.cancel();
      return { ok: false, error: NOTHING_TO_JOIN_ERROR };
    }
    await output.finalize();
    const buffer = output.target.buffer;
    if (buffer === null) {
      return { ok: false, error: "The joined video was not written" };
    }
    return {
      ok: true,
      blob: new Blob([buffer], { type: "video/mp4" }),
      width: checked.width,
      height: checked.height,
      durationMs: Math.round((written / fps) * 1000),
    };
  } finally {
    checked.close();
  }
};
