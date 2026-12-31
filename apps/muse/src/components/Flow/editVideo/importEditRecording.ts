import type { AudioMediaRef } from "@splayflo/flow";
import { readEditSequenceRecording } from "./readEditSequenceRecording";

/** Decode before storing, retaining original bytes and only successful buffers. */
export async function importEditRecording(
  file: File,
  putBlob: (blob: Blob) => Promise<string>,
  signal: AbortSignal,
  recordings?: Map<string, AudioBuffer>
): Promise<AudioMediaRef> {
  signal.throwIfAborted();
  if (
    !file.size ||
    (file.type &&
      !file.type.startsWith("audio/") &&
      file.type !== "application/octet-stream")
  ) {
    throw new Error("Choose a nonempty audio recording, such as WAV or MP3.");
  }
  const buffer = await readEditSequenceRecording(file, signal);
  signal.throwIfAborted();
  const durationMs = (buffer.length / buffer.sampleRate) * 1000;
  if (!(Number.isFinite(durationMs) && durationMs > 0)) {
    throw new Error("The recording has no usable audio duration.");
  }
  const assetId = await putBlob(file);
  signal.throwIfAborted();
  if (!assetId.trim()) {
    throw new Error("The recording could not be stored.");
  }
  recordings?.set(assetId, buffer);
  return {
    kind: "audio",
    assetId,
    mime: file.type || "application/octet-stream",
    size: file.size,
    name: file.name,
    durationMs,
  };
}
