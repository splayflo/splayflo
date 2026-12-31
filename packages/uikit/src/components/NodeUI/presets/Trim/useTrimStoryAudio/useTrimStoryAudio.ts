import { useEffect, useState } from "react";

export function useTrimStoryAudio(src: string, onError: () => void) {
  // This story holds one decoded source so the zoom can read its actual
  // samples instead of scaling the overview's peak array.
  const [decoded, setDecoded] = useState<AudioBuffer | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let context: AudioContext | undefined;
    async function decode() {
      try {
        const response = await fetch(src, { signal });
        if (!response.ok) {
          throw new Error("Audio source unavailable");
        }
        const bytes = await response.arrayBuffer();
        signal.throwIfAborted();
        context = new AudioContext();
        const buffer = await context.decodeAudioData(bytes);
        if (!signal.aborted) {
          setDecoded(buffer);
        }
      } catch {
        if (!signal.aborted) {
          onError();
        }
      } finally {
        await context?.close().catch(() => undefined);
      }
    }
    decode().catch(() => undefined);
    return () => controller.abort();
  }, [src, onError]);
  return decoded;
}
