import { cn } from "@/utils/cn";

const BAND = 10;

/** A palette as bands, shadow to highlight. Fills are data, so they travel
 *  as SVG attributes, never as inline style. */
export function CinematicStylePalette({
  colors,
  className,
}: {
  colors: readonly string[];
  className?: string;
}) {
  const width = BAND * Math.max(1, colors.length);
  return (
    <svg
      aria-hidden="true"
      className={cn("rounded-[3px]", className)}
      data-slot="cinematic-style-palette"
      preserveAspectRatio="none"
      viewBox={`0 0 ${width} ${BAND}`}
    >
      {colors.map((color, index) => (
        <rect
          fill={color}
          height={BAND}
          // biome-ignore lint/suspicious/noArrayIndexKey: a band is its position
          key={index}
          width={BAND}
          x={BAND * index}
          y={0}
        />
      ))}
    </svg>
  );
}
