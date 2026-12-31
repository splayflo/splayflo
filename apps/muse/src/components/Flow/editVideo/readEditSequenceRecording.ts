import { EDIT_SAMPLE_RATE } from "./prepareEditAudio";

/** Web Audio decodes/resamples to its context's clock; keep the original tail. */
export async function readEditSequenceRecording(
  blob: Blob,
  signal: AbortSignal
): Promise<AudioBuffer> {
  signal.throwIfAborted();
  if (blob.size === 0) {
    throw new Error("The recording is empty");
  }
  const bytes = await blob.arrayBuffer();
  signal.throwIfAborted();
  const context = new AudioContext({ sampleRate: EDIT_SAMPLE_RATE });
  try {
    const buffer = await context.decodeAudioData(bytes);
    signal.throwIfAborted();
    if (buffer.length === 0 || buffer.numberOfChannels === 0) {
      throw new Error("The decoded recording is empty");
    }
    if (buffer.sampleRate !== EDIT_SAMPLE_RATE) {
      throw new Error("The recording could not be decoded at 48 kHz");
    }
    return buffer;
  } finally {
    await context.close();
    signal.throwIfAborted();
  }
}
