import { useMemo } from "react";
import { extractAudioPeaks } from "@/components/AudioPlayer/extractAudioPeaks";
import { AudioWaveform } from "@/components/NodeUI/presets/MediaNode/AudioWaveform";
import type { TrimViewport } from "./TrimStoryTimeline";

export function TrimStoryWaveform({
  decoded,
  viewport,
}: {
  decoded: AudioBuffer | null;
  viewport: TrimViewport | null;
}) {
  const peaks = useMemo(() => {
    if (!decoded) {
      return [];
    }
    const from = viewport ? Math.round(viewport.from * decoded.sampleRate) : 0;
    const to = viewport
      ? Math.round(viewport.to * decoded.sampleRate)
      : decoded.length;
    const channels = Array.from(
      { length: decoded.numberOfChannels },
      (_, channel) => decoded.getChannelData(channel).subarray(from, to)
    );
    return extractAudioPeaks(channels, viewport ? 240 : 96);
  }, [decoded, viewport]);
  return peaks.length ? <AudioWaveform peaks={peaks} progress={0} /> : null;
}
