import type { AudioMediaRef, EditSequenceAudio } from "@splayflo/flow";
import { readEditSequenceRecording } from "./readEditSequenceRecording";
import type { PreparedEditSequenceAudio } from "./types";

/** Decode each distinct audible asset once, retaining cue ownership and order. */
export async function prepareEditSequenceAudio(
  settings: EditSequenceAudio,
  getBlob: (assetId: string) => Promise<Blob | undefined>,
  signal: AbortSignal,
  recordings = new Map<string, AudioBuffer>()
): Promise<PreparedEditSequenceAudio> {
  signal.throwIfAborted();
  const read = async (media: AudioMediaRef): Promise<AudioBuffer> => {
    signal.throwIfAborted();
    const cached = recordings.get(media.assetId);
    if (cached) {
      return cached;
    }
    try {
      const blob = await getBlob(media.assetId);
      signal.throwIfAborted();
      if (!blob) {
        throw new Error("Recording is missing");
      }
      const buffer = await readEditSequenceRecording(blob, signal);
      signal.throwIfAborted();
      recordings.set(media.assetId, buffer);
      return buffer;
    } catch (error) {
      signal.throwIfAborted();
      const detail =
        error instanceof Error ? error.message : "Unreadable recording";
      throw new Error(`${media.name || media.assetId}: ${detail}`);
    }
  };
  const soundtrack =
    settings.soundtrack && !settings.soundtrack.muted
      ? await read(settings.soundtrack.media)
      : null;
  const effects: {
    cue: EditSequenceAudio["effects"][number];
    buffer: AudioBuffer;
  }[] = [];
  for (const cue of settings.effects) {
    if (
      cue.muted ||
      cue.volume === 0 ||
      settings.tracks?.[cue.track ?? 0]?.muted
    ) {
      continue;
    }
    effects.push({ cue, buffer: await read(cue.media) });
  }
  signal.throwIfAborted();
  return { soundtrack, effects };
}
