import { useEffect, useState } from "react";
import { extractAudioPeaks } from "@/components/AudioPlayer/extractAudioPeaks";

const cache = new Map<string, readonly number[]>();
/** Decode only the displayed source; keep compact peaks, never decoded sample buffers. */
export function useAudioWaveform(src: string) {
  const [state, setState] = useState<{
    src: string;
    peaks?: readonly number[];
    error?: boolean;
  }>({ src });
  useEffect(() => {
    const controller = new AbortController();
    const saved = cache.get(src);
    if (saved) {
      setState({ src, peaks: saved });
      return;
    }
    setState({ src });
    let context: AudioContext | undefined;
    async function load() {
      try {
        context = new AudioContext();
        const response = await fetch(src, { signal: controller.signal });
        if (!response.ok) {
          throw new Error("Audio unavailable");
        }
        const buffer = await context.decodeAudioData(
          await response.arrayBuffer()
        );
        const peaks = extractAudioPeaks(
          Array.from({ length: buffer.numberOfChannels }, (_, index) =>
            buffer.getChannelData(index)
          )
        );
        if (!controller.signal.aborted) {
          if (cache.size >= 32) {
            const first = cache.keys().next().value;
            if (first) {
              cache.delete(first);
            }
          }
          cache.set(src, peaks);
          setState({ src, peaks });
        }
      } catch {
        if (!controller.signal.aborted) {
          setState({ src, error: true });
        }
      } finally {
        await context?.close().catch(() => undefined);
      }
    }
    load().catch(() => undefined);
    return () => {
      controller.abort();
      context?.close().catch(() => undefined);
    };
  }, [src]);
  return state.src === src ? state : { src };
}
