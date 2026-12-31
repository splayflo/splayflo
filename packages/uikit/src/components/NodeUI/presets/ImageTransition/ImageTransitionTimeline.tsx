import { Slider } from "@/components/Slider";
import { cn } from "@/utils/cn";
import type {
  ImageTransitionSegment,
  ImageTransitionSource,
} from "./ImageTransition.types";

export function ImageTransitionTimeline({
  segments,
  sources,
  time,
  onSeek,
  onSelect,
}: {
  segments: readonly ImageTransitionSegment[];
  sources: readonly ImageTransitionSource[];
  time: number;
  onSeek: (time: number) => void;
  onSelect: (segment: ImageTransitionSegment) => void;
}) {
  const duration = segments.at(-1)?.end ?? 0;
  return (
    <div
      className="flex flex-col gap-3 border-border border-t pt-4"
      data-slot="image-transition-timeline"
    >
      <div className="flex items-center justify-between text-meta text-muted-foreground">
        <span>Sequence</span>
        <span className="tabular-nums">
          {time.toFixed(2)} / {duration.toFixed(2)} s
        </span>
      </div>
      <svg
        aria-label="Sequence images and transitions"
        className="h-14 w-full"
        preserveAspectRatio="none"
        viewBox="0 0 1000 56"
      >
        <title>Sequence images and transitions</title>
        {segments.map((segment) => {
          const image = sources.find((source) => source.id === segment.from);
          const x = (segment.start / duration) * 1000,
            width = ((segment.end - segment.start) / duration) * 1000;
          return (
            // biome-ignore lint/a11y/useSemanticElements: SVG segments need SVG geometry; keyboard interaction mirrors a button.
            <g
              aria-label={`${segment.kind === "image" ? (image?.name ?? "Image") : "Transition"}, ${segment.start.toFixed(1)} to ${segment.end.toFixed(1)} seconds`}
              key={`${segment.kind}-${segment.from}-${segment.to}`}
              onClick={() => {
                onSelect(segment);
                onSeek(segment.start);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(segment);
                  onSeek(segment.start);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <rect
                className={cn(
                  "stroke-background",
                  segment.kind === "image"
                    ? "fill-primary/35"
                    : "fill-muted-foreground/35"
                )}
                height={48}
                rx={4}
                strokeWidth={3}
                width={width}
                x={x}
                y={4}
              />
              {image && segment.kind === "image" && (
                <image
                  height={40}
                  href={image.src}
                  preserveAspectRatio="xMidYMid slice"
                  width={Math.max(0, Math.min(width - 8, 40))}
                  x={x + 4}
                  y={8}
                />
              )}
            </g>
          );
        })}
        {duration > 0 && (
          <path
            className="stroke-primary"
            d={`M ${(time / duration) * 1000} 0v 56`}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <Slider
        aria-label="Sequence time"
        disabled={duration === 0}
        max={Math.max(0.01, duration)}
        min={0}
        onValueChange={(values) => onSeek(values[0] ?? 0)}
        step={0.01}
        value={[time]}
      />
    </div>
  );
}
