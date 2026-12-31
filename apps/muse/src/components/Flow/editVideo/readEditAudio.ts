import {
  AudioBufferSink,
  type InputVideoTrack,
  type WrappedAudioBuffer,
} from "mediabunny";

export type EditAudio = { buffer: AudioBuffer; start: number };

/** Retain the track's presentation origin and any gaps between packets. */
export async function readEditAudio(
  video: InputVideoTrack,
  signal: AbortSignal
): Promise<EditAudio | null> {
  const track = await video.getPrimaryPairableAudioTrack();
  if (!track) {
    return null;
  }
  if (!(await track.canDecode())) {
    throw new Error("This browser cannot decode the clip audio");
  }
  const chunks: WrappedAudioBuffer[] = [];
  for await (const chunk of new AudioBufferSink(track).buffers()) {
    signal.throwIfAborted();
    chunks.push(chunk);
  }
  const first = chunks[0],
    last = chunks.at(-1);
  if (!(first && last)) {
    return null;
  }
  const rate = first.buffer.sampleRate;
  const buffer = new AudioBuffer({
    numberOfChannels: first.buffer.numberOfChannels,
    sampleRate: rate,
    length: Math.max(
      1,
      Math.round((last.timestamp - first.timestamp) * rate) + last.buffer.length
    ),
  });
  for (const chunk of chunks) {
    if (
      chunk.buffer.sampleRate !== rate ||
      chunk.buffer.numberOfChannels !== buffer.numberOfChannels
    ) {
      throw new Error("The clip changes audio format during playback");
    }
    const offset = Math.round((chunk.timestamp - first.timestamp) * rate);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      buffer.copyToChannel(chunk.buffer.getChannelData(ch), ch, offset);
    }
  }
  return { buffer, start: first.timestamp };
}
