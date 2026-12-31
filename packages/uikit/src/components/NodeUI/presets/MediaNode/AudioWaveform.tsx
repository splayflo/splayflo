import { useId, useMemo } from "react";

export function AudioWaveform({
  peaks,
  progress,
}: {
  peaks: readonly number[];
  progress: number;
}) {
  const id = useId();
  const shape = useMemo(
    () =>
      peaks
        .map((value, index) => {
          const height = Math.max(1, value * 22);
          return `M${index + 0.5} ${24 - height}v${height * 2}`;
        })
        .join(" "),
    [peaks]
  );
  return (
    <svg
      aria-hidden="true"
      className="block size-full"
      data-slot="audio-waveform"
      preserveAspectRatio="none"
      viewBox={`0 0 ${peaks.length} 48`}
    >
      <title>Audio waveform</title>
      <defs>
        <clipPath id={id}>
          <rect height="48" width={progress * peaks.length} />
        </clipPath>
      </defs>
      <path
        className="stroke-muted-foreground/70"
        d={shape}
        strokeWidth={0.62}
      />
      <path
        className="stroke-primary"
        clipPath={`url(#${id})`}
        d={shape}
        strokeWidth={0.62}
      />
    </svg>
  );
}
